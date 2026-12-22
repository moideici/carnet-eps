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
test('autres sports : saisie, résultats et avancement', () => {
  const l = (m, t) => C.lireMesure(m, t);
  assert.deepEqual([l('temps', '12,34'), l('temps', '1:05,2'), l('temps', '1:75'), l('temps', 'abc'), l('distance', '4,257'), l('distance', '-1'), l('nombre', '7'), l('nombre', '7,5'), l('nombre', '')], [12.3, 65.2, null, null, 4.26, null, 7, null, null]);
  assert.deepEqual([C.secondes(9.96), C.secondes(59.96), C.secondes(65.2), C.secondes(125)], ['10,0', '1:00,0', '1:05,2', '2:05,0']);
  const x = (mesure, essais) => ({ id: 'l1', nom: 'X', mesure, essais }), c = (...v) => ({ mesures: Object.fromEntries(v.map((y, i) => [`l1-${i}`, y])) });
  assert.equal(C.resultat(x('temps', 3), c(12.3, 11.9, 0)), '11,9 s'); assert.equal(C.resultat(x('distance', 2), c(4.2, 3.9)), '4,2 m'); assert.equal(C.resultat(x('nombre', 2), c(3, 4)), '7'); assert.equal(C.resultat(x('match', 4), c(1, 0, 1)), '2/3'); assert.equal(C.resultat(x('temps', 1), c(0)), 'Nul'); assert.equal(C.resultat(x('temps', 1), undefined), '');
  assert.equal(C.avancement({ type: 'sport', epreuves: [x('reussi', 4)] }, c(1, 0)), .5);
  for (const k of Object.keys(C.SPORTS)) assert.deepEqual(C.validerSeance(lire(), C.uneSeance('sport', k)).erreurs, [], k);
});
test('code classe : unique, et un ancien état est complété une seule fois', () => {
  const e = structuredClone(lire()); assert.equal(C.classeDuCode(e, ' lt4k7 ').id, 'c1'); assert.ok(!C.classeDuCode(e, '')); assert.match(C.nouveauCodeClasse(e), /^[A-HJ-NP-Z2-9]{5}$/);
  delete e.acces; e.classes = e.classes.filter(c => c.id !== 'c4'); e.seances = e.seances.filter(x => x.type !== 'sport');
  const n = e.seances.length; C.completer(C.completer(e)); assert.equal(e.seances.length, n + 4); assert.equal(e.classes.filter(c => c.id === 'c4').length, 1);
});
test('MCP : séance d\'un autre sport, sans code ni accès dans les réponses', () => {
  const r = appeler('create_session', { type: 'sport', sport: 'natation', titre: 'Crawl', classes: ['c4'] }); assert.equal(r.seance.epreuves.length, 2);
  const n = appeler('update_session', { id: r.id, epreuves: [{ nom: '50 m', mesure: 'temps', essais: 2 }] }); assert.equal(n.seance.epreuves[0].nom, '50 m');
  assert.throws(() => appeler('create_session', { type: 'sport', titre: 'X' }), /sport must be/); assert.throws(() => appeler('update_session', { id: r.id, theme: 'force' }), /does not apply/); assert.throws(() => appeler('update_session', { id: r.id, epreuves: [{ nom: '', mesure: 'poids', essais: 0 }] }), /nom[\s\S]*mesure[\s\S]*essais/);
  modifier(e => { e.acces['c4-1'] = { pin: '4826', cle: 'secrete', essais: 0 }; });
  const t = JSON.stringify([appeler('get_overview'), appeler('get_class_results', { classId: 'c4' })]); assert.match(t, /9,5 s/); assert.ok(!/4826|secrete|6A5HN/.test(t));
  appeler('delete_session', { id: r.id });
});
test('MCP : un sport nouveau, une classe, une séance publiée, de bout en bout', () => {
  const sp = appeler('create_sport', { nom: 'Tir à l\'arc', icone: 'lancer', epreuves: [{ nom: 'Flèches au centre', mesure: 'nombre', essais: 3 }] });
  assert.throws(() => appeler('create_sport', { nom: 'tir à l\'ARC', epreuves: [{ nom: 'X', mesure: 'nombre', essais: 1 }] }), /existe déjà/); assert.throws(() => appeler('create_sport', { nom: 'Y', icone: '<b>', epreuves: [] }), /icone[\s\S]*épreuves/);
  assert.throws(() => appeler('create_class', { nom: '5e C' }), /schoolId is needed/);
  const c = appeler('create_class', { nom: '5e C', schoolId: 'e2', students: ['Ava', 'Noé'] }); assert.equal(c.students[0].student, 'Élève 1'); assert.ok(!JSON.stringify(c).includes(lire().classes.at(-1).code)); assert.match(lire().classes.at(-1).code, /^[A-Z2-9]{5}$/);
  assert.throws(() => appeler('create_class', { nom: '5E c', schoolId: 'e2' }), /already exists/);
  const r = appeler('create_session', { type: 'sport', sport: sp.id, titre: 'Tir' }); assert.throws(() => appeler('publish_session', { id: r.id }), /no class/);
  appeler('update_session', { id: r.id, classes: [c.id] }); assert.equal(appeler('publish_session', { id: r.id }).etat, 'publiee'); assert.equal(C.seancesDe(lire(), c.id).length, 1);
  assert.throws(() => appeler('delete_sport', { id: sp.id }), /use this sport/); assert.throws(() => appeler('delete_sport', { id: 'course' }), /built-in/);
  modifier(e => { e.carnets[`${c.students[0].id}/${r.id}`] = { mesures: { x: 1 } }; });
  assert.throws(() => appeler('update_class', { id: c.id, removeStudents: [c.students[0].id] }), /already have data/); assert.throws(() => appeler('delete_class', { id: c.id }), /already have data/); assert.throws(() => appeler('delete_session', { id: r.id }), /already filled/);
  appeler('unpublish_session', { id: r.id }); assert.throws(() => appeler('update_session', { id: r.id, epreuves: [{ nom: 'Z', mesure: 'temps', essais: 1 }] }), /already filled/); appeler('update_session', { id: r.id, titre: 'Tir 2' });
  assert.equal(appeler('update_class', { id: c.id, removeStudents: [c.students[1].id], addStudents: ['Lou', 'Max'] }).students.length, 3);
  modifier(e => { delete e.carnets[`${c.students[0].id}/${r.id}`]; }); appeler('delete_class', { id: c.id }); assert.deepEqual(s(r.id).classes, []); appeler('delete_session', { id: r.id }); appeler('delete_sport', { id: sp.id });
  const et = appeler('create_school', { nom: 'Lycée Neuf' }); appeler('delete_school', { id: et.id }); assert.throws(() => appeler('delete_school', { id: 'e1' }), /still has classes/);
  modifier(e => { e.ia.classes = false; e.ia.publier = false; }); assert.throws(() => appeler('create_class', { nom: 'X', schoolId: 'e1' }), /turned off/); assert.throws(() => appeler('publish_session', { id: 's11' }), /turned off/); assert.throws(() => appeler('unpublish_session', { id: 's1' }), /turned off/); modifier(e => { e.ia.classes = true; e.ia.publier = true; });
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
  assert.throws(() => appeler('delete_session', { id: 's1' }), /already filled/);
  assert.equal(lire().seances.length, n);
  appeler('delete_session', { id: r.id }); assert.equal(s(r.id), undefined);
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
test('variantes : palettes lisibles, options vérifiées, tri des élèves', () => {
  const d = lire().designs[0]; for (const p of C.PALETTES) assert.deepEqual(C.validerDesign({ ...d, couleurs: p }), [], p.principale);
  for (const [k, [, l]] of Object.entries(C.OPTIONS)) { for (const v of Object.keys(l)) assert.deepEqual(C.validerDesign({ ...d, [k]: v }), []); assert.equal(C.choixDe({}, k), Object.keys(l)[0]); assert.equal(C.validerDesign({ ...d, [k]: 'zzz' }).length, 1); }
  assert.equal(C.validerDesign({ ...d, modules: { zzz: true } }).length, 1); assert.equal(C.moduleDe({ modules: { cours: false } }, 'cours'), false);
  const v = lire().seances.find(x => x.id === 's12'), t = (...m) => C.rang(v, { mesures: Object.fromEntries(m.map((y, i) => [`l1-${i}`, y])) }); assert.ok(t(9.1) > t(9.8, 9.5)); assert.ok(t(12) > t(0)); assert.equal(C.rang(v), null);
});
test('tous les sports à égalité : ordre alphabétique, exemples variés, records', () => {
  const e = lire(), l = Object.values(C.tousSports(e)).map(x => x.nom), sans = l.filter(n => n !== C.SPORTS.autre.nom); assert.deepEqual(sans, [...sans].sort((a, b) => a.localeCompare(b, 'fr'))); assert.ok(l.includes('Musculation'));
  for (const c of e.classes.filter(c => ['c1', 'c2', 'c3', 'c4'].includes(c.id))) assert.ok(new Set(C.seancesDe(e, c.id).map(C.sportDe)).size >= 4, c.nom);
  for (const s of e.seances.filter(s => s.etat === 'publiee')) assert.deepEqual(C.validerSeance(e, s).erreurs, [], s.id);
  const n = e.seances.length; C.completer(e); assert.equal(e.seances.length, n);
  const f = { classes: [], sports: {}, seances: ['a', 'b'].map(id => ({ id, type: 'sport', sport: 'saut', etat: 'publiee', classes: ['k'], epreuves: [{ id: 'l1', nom: 'Longueur', mesure: 'distance', essais: 2 }] })), carnets: { 'x/a': { mesures: { 'l1-0': 3.2 } }, 'x/b': { mesures: { 'l1-0': 0, 'l1-1': 3.6 } } } };
  assert.deepEqual(C.records(f, 'k', 'x', 'saut').map(r => r.texte), ['3,6 m']); assert.equal(C.records(f, 'k', 'y', 'saut')[0].texte, '');
});
test('MCP : images, variantes et écran du prof', () => {
  const f = path.join(process.env.CARNET_DONNEES, 'essai.txt'), png = path.join(process.env.CARNET_DONNEES, 'a.png'); fs.writeFileSync(f, '<svg onload=alert(1)>'.repeat(3)); fs.writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'));
  assert.throws(() => appeler('add_image', { path: f }), /webp, jpg ou png/); assert.throws(() => appeler('add_image', { path: f + 'x' }), /ENOENT/);
  const { image } = appeler('add_image', { path: png }); assert.match(image, /^u-[a-z0-9]+\.png$/);
  appeler('set_image', { target: 'exercise', id: 'c9', image }); assert.equal(lire().exercices.find(x => x.id === 'c9').img, image); appeler('set_image', { target: 'event', id: 's12', eventId: 'l1', image: 'm1' }); appeler('set_image', { target: 'design', id: 'nuit', image }); assert.equal(lire().designs.find(x => x.id === 'nuit').image, image);
  assert.throws(() => appeler('set_image', { target: 'session', id: 's12', image: '../x' }), /Unknown image/); appeler('set_image', { target: 'exercise', id: 'c9', image: '' }); assert.equal(lire().exercices.find(x => x.id === 'c9').img, '');
  appeler('update_design', { id: 'piste', accueil: 'parcours', modules: { cours: false } }); assert.throws(() => appeler('update_design', { id: 'piste', accueil: 'zzz' }), /accueil/); assert.equal(lire().designs.find(x => x.id === 'piste').accueil, 'parcours');
  assert.equal(appeler('update_interface', { eleves: 'tableau', designId: 'nuit' }).eleves, 'tableau'); assert.throws(() => appeler('update_interface', { tri: 'x' }), /tri must/); appeler('update_interface', { designId: '', eleves: 'tuiles' });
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
  assert.equal(a[0].result.serverInfo.name, 'carnet-muscu'); assert.equal(a[1].result.tools.length, 29); assert.equal(a.length, 17); assert.ok(![...a, ...b].some(x => x.error || x.result.isError));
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
    assert.equal((await fetch(url + '/api/image', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: Buffer.from('<svg>'.repeat(9)).toString('base64') }) })).status, 400); assert.equal((await fetch(url + '/perso/..%2fetat.json')).status, 404);
    assert.equal((await post({}, { origin: 'http://ailleurs.example' })).status, 403);
    assert.equal((await fetch(url + '/..%2f..%2f..%2fpackage.json')).status, 404);
    assert.match(await (await fetch(url)).text(), /Carnet EPS/);
  } finally { p.kill(); }
});
