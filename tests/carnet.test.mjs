import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
process.env.CARNET_DONNEES = fs.mkdtempSync(path.join(os.tmpdir(), 'carnet-'));
const { C, lire, modifier } = await import('../src/magasin.mjs');
const { appeler } = await import('../src/mcp.mjs');
const src = n => fileURLToPath(new URL(`../src/${n}`, import.meta.url));
const tour = (n, ex) => Object.fromEntries([...Array(n).keys()].flatMap(l => ex.map(e => [`${l}-${e}`, 'ok'])));
const s = id => lire().seances.find(x => x.id === id);
test.after(() => fs.rmSync(process.env.CARNET_DONNEES, { recursive: true, force: true }));

test('AMRAP : comme AP49, points + bonus × coefficient', () => {
  const r = C.pointsCircuit(s('s4'), { niveau: 1, cases: { ...tour(7, [0, 1, 2, 3]), '7-0': 'pos' } });
  assert.deepEqual([r.pts, r.bonus, r.total, r.norep], [28, 70, 84, 1]);
});
test('binôme : lié seulement quand les deux ont saisi le code de l\'autre', () => {
  const e = structuredClone(lire()), a = 'c1-1', b = 'c1-2';
  for (const x of [a, b, 'c1-3']) C.poser(e, ['codes', x], C.nouveauCode(e));
  assert.match(e.codes[a], /^[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(C.eleveDuCode(e, ` ${e.codes[b].toLowerCase()} `), b); assert.ok(!C.eleveDuCode(e, '')); assert.ok(!C.eleveDuCode(e, '0000'));
  C.poser(e, ['binomes', a], b); assert.equal(C.binomeDe(e, a), null); assert.equal(C.binomeDe(e, b), null);
  C.poser(e, ['binomes', b], 'c1-3'); assert.equal(C.binomeDe(e, a), null);
  C.poser(e, ['binomes', b], a); assert.equal(C.binomeDe(e, a), b); assert.equal(C.binomeDe(e, b), a);
  C.poser(e, ['binomes', a], a); assert.equal(C.binomeDe(e, a), null);
});
test('coach : validé par le binôme, pas par un prénom choisi à la main', () => {
  const e = structuredClone(lire()), k = 'c1-1/s4'; assert.equal(C.coachValide(e, e.carnets[k]), false);
  Object.assign(e.carnets[k], { coach: 'Basile', coachId: 'c1-2' }); assert.equal(C.coachValide(e, e.carnets[k]), true);
  assert.equal(C.seancesCoachees(e, 'c1-2', 'circuit'), 1); assert.equal(C.seancesCoachees(e, 'c1-2', 'classique'), 0);
  e.carnets[k].coach = 'Camille'; assert.equal(C.coachValide(e, e.carnets[k]), false); assert.equal(C.seancesCoachees(e, 'c1-2', 'circuit'), 0);
});
test('EMOM : bonus seulement avec 15/20 s de récup', () => {
  const c = { niveau: 2, cases: tour(2, [0, 1, 2]) };
  assert.equal(C.pointsCircuit(s('s6'), c).total, 6);
  c.cases['0-r'] = '15/20 s'; c.cases['1-r'] = '10/14 s';
  assert.equal(C.pointsCircuit(s('s6'), c).total, 16);
});
test('EMOM alterné : comme AP190', () => {
  const cases = {}; for (let l = 0; l < 10; l++) { cases[`${l}-${l % 3}`] = 'ok'; cases[`${l}-r`] = '15/20 s'; }
  assert.equal(C.pointsCircuit(s('s7'), { cases }).total, 10 + 30 + 30);
});
test('FOR TIME : 3 points la case, 10 le tour, sans coefficient', () => assert.equal(C.pointsCircuit(s('s8'), { niveau: 0, cases: tour(4, [0, 1, 2]) }).total, 4 * 19));
test('projets : 3 et 2 points la case', () => { assert.equal(C.pointsCircuit(s('s9'), { cases: tour(1, [0, 1, 2]) }).total, 19); assert.equal(C.pointsCircuit(s('s10'), { cases: tour(1, [0, 1, 2]) }).total, 16); });
test('paliers, charge max, permis', () => {
  assert.deepEqual([4, 5, 15, 30, 50].map(C.palier), [0, 1, 2, 3, 4]);
  assert.equal(C.chargeMax(40, 8), 49); assert.equal(C.chargeMax(80, 1), 80);
  assert.equal(C.permisValide({ crit: [1, 1, 0, null, 1] }), true); assert.equal(C.permisValide({ crit: [1, 0, 1, 1, 1] }), false);
});
test('barèmes : 32 et 36 points', () => {
  const e = lire(), plein = m => Object.fromEntries(C.EVALS[m].flatMap(b => b.lignes.map(l => [l[0], 4])));
  e.evals['c1-1'] = { classique: plein('classique'), circuit: plein('circuit') };
  assert.deepEqual(['classique', 'circuit'].map(m => [C.note(e, 'c1-1', m).total, C.note(e, 'c1-1', m).sur20]), [[32, 20], [36, 20]]);
});
test('les données de départ sont valides', () => { const e = lire(); for (const x of e.seances) assert.deepEqual(C.validerSeance(e, x).erreurs, [], x.titre); for (const d of e.designs) assert.deepEqual(C.validerDesign(d), [], d.nom); for (const x of e.exercices) assert.ok(x.nom && x.rea.length); });
test('chemins dangereux refusés', () => { for (const c of [['__proto__', 'x'], ['carnets', '__proto__', 'x'], ['version'], []]) assert.throws(() => C.poser(lire(), c, 1)); });
test('MCP : une séance créée est un brouillon, et tout est refusé si elle est fausse', () => {
  const r = appeler('create_session', { type: 'classique', titre: 'Test', theme: 'force', classes: ['c1'], ateliers: [{ exo: 'm5' }, { exo: 'm18' }, { exo: 'm24' }] });
  assert.equal(s(r.id).etat, 'brouillon'); assert.equal(s(r.id).ateliers[1].zone, 'Haut antérieur'); assert.equal(s(r.id).charge, 85);
  const n = lire().seances.length;
  assert.throws(() => appeler('create_session', { type: 'classique', titre: 'X', ateliers: [{ exo: 'c1' }, { exo: 'zz' }, { exo: 'm1' }] }), /exercice de circuit[\s\S]*inconnu/);
  assert.throws(() => appeler('update_session', { id: 's1', titre: 'X' }), /published/);
  assert.throws(() => appeler('delete_draft', { id: 's1' }), /Only AI/);
  assert.equal(lire().seances.length, n);
  appeler('delete_draft', { id: r.id }); assert.equal(s(r.id), undefined);
});
test('MCP : accès coupés et prénoms cachés', () => {
  const noms = lire().classes[0].eleves.map(x => x.prenom), t = JSON.stringify([appeler('get_class_results', { classId: 'c1' }), appeler('get_overview')]);
  assert.ok(t.includes('Élève 1')); for (const p of noms) assert.ok(!t.includes(`"${p}"`), p);
  modifier(e => { e.ia.seances = false; }); assert.throws(() => appeler('create_session', { type: 'circuit', titre: 'X', libre: true }), /turned off/); modifier(e => { e.ia.seances = true; });
});
test('MCP : un design illisible est refusé', () => {
  const d = { nom: 'Craie', couleurs: { principale: '#5B2A86', accent: '#FFC21A', fond: '#F4F1F7', surface: '#FFFFFF', texte: '#22182B' }, rayon: 4, largeur: 90, motif: 'uni' };
  assert.throws(() => appeler('create_design', { ...d, couleurs: { ...d.couleurs, texte: '#DDDDDD' } }), /contraste/);
  const r = appeler('create_design', d); appeler('apply_design', { designId: r.id, classId: 'c2' }); assert.equal(lire().classes[1].design, r.id);
});
test('MCP en vrai (stdio) et deux programmes qui écrivent en même temps', async () => {
  const avant = lire().seances.length;
  const lancer = () => new Promise((ok, non) => {
    const p = spawn(process.execPath, [src('mcp.mjs')]), n = 15; let t = '';
    p.stdout.on('data', d => { t += d; }); p.on('error', non); p.on('close', () => ok(t.trim().split('\n').map(JSON.parse)));
    p.stdin.write('{"jsonrpc":"2.0","id":0,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}\n{"jsonrpc":"2.0","method":"notifications/initialized"}\n{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n');
    for (let i = 0; i < n; i++) p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: i + 2, method: 'tools/call', params: { name: 'create_session', arguments: { type: 'circuit', titre: `T${i}`, libre: true } } }) + '\n');
    p.stdin.end();
  });
  const [a, b] = await Promise.all([lancer(), lancer()]);
  assert.equal(a[0].result.serverInfo.name, 'carnet-muscu'); assert.equal(a[1].result.tools.length, 13); assert.equal(a.length, 17); assert.ok(![...a, ...b].some(x => x.error || x.result.isError));
  assert.equal(lire().seances.length, avant + 30);
});
test('serveur : enregistre, prévient, refuse les autres sites', async () => {
  const p = spawn(process.execPath, [src('serveur.mjs')], { env: { ...process.env, PORT: '0' } });
  try {
    const url = await new Promise(ok => p.stdout.on('data', d => ok(String(d).match(/http:\S+/)[0])));
    const flux = (await fetch(url + '/api/flux')).body.getReader(); await flux.read();
    const post = (corps, h = {}) => fetch(url + '/api/poser', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(corps) });
    assert.equal((await post({ chemin: ['carnets', 'c1-1/s4', 'cases', '9-0'], valeur: 'ok' })).status, 200);
    assert.equal(lire().carnets['c1-1/s4'].cases['9-0'], 'ok'); await flux.read();
    appeler('create_session', { type: 'circuit', titre: 'Signal', libre: true });
    assert.match(Buffer.from((await flux.read()).value).toString(), /version/); await flux.cancel();
    assert.equal((await post({ chemin: ['version'], valeur: 1 })).status, 400);
    assert.equal((await post({}, { origin: 'http://ailleurs.example' })).status, 403);
    assert.equal((await fetch(url + '/..%2f..%2f..%2fpackage.json')).status, 404);
    assert.match(await (await fetch(url)).text(), /Carnet muscu/);
  } finally { p.kill(); }
});
