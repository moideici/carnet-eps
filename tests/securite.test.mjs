// Ce que chacun a le droit de voir et de faire. CIBLE=http://… lance les mêmes tests contre un serveur ouvert, neuf, avec la clé « cle-de-test ».
import test from 'node:test';
import assert from 'node:assert/strict';
import { C, CLE, nouveau } from './aide.mjs';
const CIBLE = process.env.CIBLE || 'http://localhost', local = process.env.CIBLE ? null : nouveau().carnet, SUFFIXE = Math.random().toString(36).slice(2, 7);
/** Un navigateur : garde ses témoins de connexion. */
function navigateur() {
  const t = {};
  const f = async (chemin, corps, plus = {}) => {
    const q = new Request(CIBLE + chemin, { method: corps === undefined ? 'GET' : 'POST', headers: { ...(corps === undefined ? {} : { 'content-type': 'application/json' }), cookie: Object.entries(t).map(x => x.join('=')).join('; '), ...plus.headers }, body: corps === undefined ? undefined : typeof corps === 'string' || corps instanceof Uint8Array ? corps : JSON.stringify(corps) });
    const r = await (local ? local.traiter(q, plus.ip || '1.1.1.1') : fetch(q)); for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); t[k] = v; f.dernier = c; }
    if (plus.brut) return r; const j = await r.json().catch(() => null); return { code: r.status, j };
  };
  f.temoins = t; return f;
}
const A = navigateur(), B = navigateur(), adele = navigateur(), basile = navigateur(), hors = navigateur(), mdp = 'un-long-secret', mail = n => `${n}-${SUFFIXE}@exemple.fr`;
let classe, seance, brouillon, E, secours;
const poser = (n, g, chemin, valeur, plus) => n(`/api/${g}/poser`, { chemin, valeur, ...plus });

test('compte : clé obligatoire, mot de passe assez long, secours affiché une fois', async () => {
  assert.equal((await A('/api/compte', { email: mail('a'), mdp, cle: 'fausse', etab: 'X' })).code, 403); assert.equal((await A('/api/compte', { email: mail('a'), mdp: 'court', cle: CLE, etab: 'X' })).code, 400); assert.equal((await A('/api/compte', { email: mail('a'), mdp, cle: CLE })).code, 400);
  const r = await A('/api/compte', { email: mail('a'), mdp, cle: CLE, etab: 'Lycée A' }); assert.equal(r.code, 200); secours = r.j.secours; assert.match(secours, /^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/); assert.match(A.dernier, /HttpOnly; SameSite=Lax/);
  assert.equal((await B('/api/compte', { email: mail('b'), mdp, cle: CLE, etab: 'Lycée B' })).code, 200); assert.equal((await hors('/api/compte', { email: mail('A').toUpperCase(), mdp, cle: CLE, etab: 'X' })).code, 409);
  E = (await A('/api/prof/etat')).j; assert.equal(E.classes.length, 0); assert.equal(E.etablissements[0].nom, 'Lycée A'); assert.ok(E.seances.length > 10 && E.seances.every(s => s.etat === 'brouillon' && !s.classes.length)); assert.ok(!/"(mdp|secours|pin|jeton)"/.test(JSON.stringify(E)));
});
test('le prof prépare sa classe ; le code de classe reste unique entre espaces', async () => {
  const el = (l, p) => l.map((prenom, i) => ({ id: `${p}${SUFFIXE}${i}`, prenom }));
  assert.equal((await poser(A, 'prof', ['classes', 'ca'], { id: 'ca', etab: E.etablissements[0].id, nom: '2de 1', design: 'disques', code: 'AAAAA', eleves: el(['Adèle', 'Basile', 'Camille'], 'a') })).code, 200);
  assert.equal((await poser(B, 'prof', ['classes', 'cb'], { id: 'cb', etab: 'x', nom: '3e 1', design: 'disques', code: 'AAAAA', eleves: el(['Diego'], 'b') })).code, 200);
  E = (await A('/api/prof/etat')).j; classe = E.classes[0]; const b = (await B('/api/prof/etat')).j; assert.notEqual(b.classes[0].code, classe.code); assert.equal(b.classes.length, 1);
  seance = E.seances.find(s => s.type === 'sport' && s.epreuves[0].mesure === 'temps'); brouillon = E.seances.find(s => s.id !== seance.id && s.type === 'sport');
  for (const [k, v] of [['classes', ['ca']], ['etat', 'publiee']]) assert.equal((await poser(A, 'prof', ['seances', seance.id, k], v)).code, 200);
  const circuit = E.seances.find(s => s.type === 'circuit' && !s.libre); for (const [k, v] of [['classes', ['ca']], ['etat', 'publiee']]) await poser(A, 'prof', ['seances', circuit.id, k], v); E.circuit = circuit.id;
});
test('entrée : code secret choisi, vérifié par le serveur, bloqué après 5 erreurs', async () => {
  assert.equal((await adele('/api/entrer/classe', { code: 'ZZZZZ' })).code, 404); const r = await adele('/api/entrer/classe', { code: classe.code.toLowerCase() }); assert.equal(r.j.classe.eleves.length, 3); assert.ok(!/carnets|pin/.test(JSON.stringify(r.j)));
  const [a, b, c] = classe.eleves.map(x => x.id), e = (n, eleve, pin, nouveau) => n('/api/entrer', { code: classe.code, eleve, pin, nouveau });
  assert.equal((await e(adele, a, '4826')).code, 409); assert.equal((await e(adele, a, '48', true)).code, 400); assert.equal((await e(adele, a, '4826', true)).code, 200); assert.equal((await e(basile, b, '1111', true)).code, 200);
  assert.equal((await e(hors, a, '9999', true)).code, 409); await e(hors, c, '3333', true); const h = navigateur();
  const l = await Promise.all(range(12).map(i => e(h, c, String(1000 + i)))); assert.ok(l.every(x => [403, 423].includes(x.code))); assert.ok(l.filter(x => x.code === 403).length <= 5); assert.equal((await e(h, c, '3333')).code, 423);
  assert.equal((await A('/api/prof/etat')).j.acces[c].essais, 5); assert.equal((await hors('/api/eleve/etat')).code, 200);
  assert.equal((await poser(A, 'prof', ['acces', c], null)).code, 200); assert.equal((await hors('/api/eleve/etat')).code, 401); assert.equal((await e(h, c, '3333', true)).code, 200);
});
const range = n => [...Array(n).keys()];
test('un élève ne reçoit que ce qui le concerne', async () => {
  const [a, b] = classe.eleves.map(x => x.id); await poser(basile, 'eleve', ['carnets', `${b}/${seance.id}`, 'mesures', `${seance.epreuves[0].id}-0`], 9.5);
  const v = (await adele('/api/eleve/etat')).j, t = JSON.stringify(v); assert.equal(v.moi, a); assert.ok(!t.includes(`${b}/`)); assert.ok(!t.includes(classe.code)); assert.ok(v.seances.every(s => s.etat === 'publiee')); assert.deepEqual(Object.keys(v.codes), [a]); assert.ok(!v.compte && !v.journal.length); assert.equal(v.designs.length, 1);
  assert.equal((await adele('/api/prof/etat')).code, 401); assert.equal((await adele('/api/prof/export')).code, 401); assert.equal((await A('/api/eleve/etat')).code, 401); assert.equal((await navigateur()('/api/eleve/etat')).code, 401);
});
test('un élève n\'écrit que dans son carnet, et rien d\'inventé', async () => {
  const [a, b] = classe.eleves.map(x => x.id), k = `${a}/${seance.id}`, l = seance.epreuves[0].id, w = (c, v) => poser(adele, 'eleve', c, v).then(r => r.code);
  assert.equal(await w(['carnets', k, 'mesures', `${l}-0`], 8.9), 200);
  for (const [c, v] of [[['carnets', `${b}/${seance.id}`, 'ressenti'], 1], [['carnets', `${a}/${brouillon.id}`, 'ressenti'], 1], [['permis', b, 'm1'], { crit: [] }], [['evals', a, 'classique', 'x'], 4], [['classes', 'ca', 'nom'], 'X'], [['seances', seance.id, 'titre'], 'X'], [['acces', b], null], [['codes', a], 'AAAA'], [['binomes', a], b], [['ia', 'seances'], true], [['designs', 'disques', 'nom'], 'X'], [['images', 'u-a.png'], null]]) assert.equal(await w(c, v), 403, c.join('/'));
  for (const [c, v] of [[['carnets', k, 'mesures', `${l}-0`], '<img src=x>'], [['carnets', k, 'mesures', `${l}-99`], 1], [['carnets', k, 'mesures', `${l}-0`], -1], [['carnets', k, 'ressenti'], '<b>'], [['carnets', k, 'autre'], 1], [['carnets', k], { mesures: [] }], [['carnets', k], 'x'], [['permis', a, 'm1'], { crit: [], rm: '<b>' }], [['permis', a, 'zz'], { crit: [] }], [['carnets', `${a}/${E.circuit}`, 'cases', '0-0'], '<script>'], [['carnets', `${a}/${E.circuit}`, 'cases', '0-r'], '"><img'], [['carnets', k, '__proto__', 'x'], 1], [['carnets'], {}]]) assert.equal(await w(c, v), 400, JSON.stringify([c, v]));
  assert.equal(await w(['carnets', `${a}/${E.circuit}`, 'cases', '0-0'], 'ok'), 200); assert.equal(await w(['permis', a, 'm1'], { crit: [1, 0, null, 1, 1], rm: 42.5 }), 200);
  await w(['carnets', k, 'coach'], 'Basile'); await w(['carnets', k], { mesures: { [`${l}-0`]: 8.8 }, coach: 'Basile', coachId: b }); const c = (await A('/api/prof/etat')).j.carnets[k]; assert.deepEqual(c, { mesures: { [`${l}-0`]: 8.8 } });
  assert.equal((await poser(adele, 'eleve', ['carnets', k, 'ressenti'], 1, { qui: b })).code, 409);
});
test('binôme : les deux codes, puis chacun écrit chez l\'autre et devient coach', async () => {
  const [a, b] = classe.eleves.map(x => x.id), code = async n => Object.values((await n('/api/eleve/etat')).j.codes)[0], ca = await code(adele), cb = await code(basile), k = `${b}/${seance.id}`;
  assert.equal((await adele('/api/eleve/lier', { code: ca })).code, 400); assert.equal((await adele('/api/eleve/lier', { code: '0000' })).code, 404); assert.equal((await adele('/api/eleve/lier', { code: cb })).code, 200); assert.equal((await poser(adele, 'eleve', ['carnets', k, 'ressenti'], 2)).code, 403);
  await basile('/api/eleve/lier', { code: ca }); assert.equal((await poser(adele, 'eleve', ['carnets', k, 'ressenti'], 2)).code, 200); const v = (await adele('/api/eleve/etat')).j; assert.equal(v.carnets[k].coachId, a); assert.equal(v.carnets[k].coach, 'Adèle'); assert.ok(!v.codes[b]);
  await basile('/api/eleve/delier', {}); assert.equal((await poser(adele, 'eleve', ['carnets', k, 'ressenti'], 3)).code, 403); assert.ok(!(await adele('/api/eleve/etat')).j.carnets[k]);
});
test('un prof ne touche pas à l\'espace d\'un autre', async () => {
  const a = classe.eleves[0].id, k = `${a}/${seance.id}`; assert.ok(!JSON.stringify((await B('/api/prof/etat')).j).includes(a)); assert.equal((await poser(B, 'prof', ['carnets', k, 'ressenti'], 1)).code, 404); await poser(B, 'prof', ['acces', a], null); assert.equal((await adele('/api/eleve/etat')).code, 200);
  for (const [c, v] of [[['journal', 0], {}], [['compte', 'x'], 1], [['codes', a], 'AAAA']]) assert.equal((await poser(A, 'prof', c, v)).code, 403); assert.equal((await poser(A, 'prof', ['classes', 'ca', 'eleves'], 'x')).code, 400); assert.equal((await A('/api/prof/etat')).j.classes[0].eleves.length, 3);
});
test('autres sites, formats et chemins refusés', async () => {
  assert.equal((await A('/api/prof/poser', { chemin: ['prof', 'tri'], valeur: 'nom' }, { headers: { origin: 'https://ailleurs.example' } })).code, 403); assert.equal((await A('/api/prof/poser', '{}', { headers: { 'content-type': 'text/plain' } })).code, 415); assert.equal((await A('/api/prof/poser', '{')).code, 400); assert.equal((await A('/api/zzz')).code, 404); assert.equal((await A('/perso/..%2f..%2fetat')).code, 404);
});
test('images : visibles dans l\'espace seulement', async () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; assert.equal((await A('/api/prof/image', { data: Buffer.from('<svg>'.repeat(9)).toString('base64') })).code, 400);
  const { image } = (await A('/api/prof/image', { data: png })).j; for (const [n, code] of [[A, 200], [adele, 200], [B, 404], [navigateur(), 404]]) assert.equal((await n('/perso/' + image, undefined, { brut: true })).status, code);
  const r = await A('/perso/' + image, undefined, { brut: true }); assert.equal(r.headers.get('content-type'), 'image/png'); assert.equal(Buffer.from(await r.arrayBuffer()).toString('base64'), png);
});
test('en direct : chacun n\'entend que ce qui le concerne', async () => {
  const [a, b] = classe.eleves.map(x => x.id), l = seance.epreuves[0].id, r = (await adele('/api/eleve/flux', undefined, { brut: true })).body.getReader(), lire = async () => { let t = ''; while (!t.includes('data:')) t += Buffer.from((await r.read()).value).toString(); return t; };
  await poser(basile, 'eleve', ['carnets', `${b}/${seance.id}`, 'mesures', `${l}-1`], 9.1); await poser(A, 'prof', ['evals', a, 'classique', 'x'], 2); const t = await lire(); assert.ok(t.includes('evals') && !t.includes(b)); await r.cancel();
});
test('IA : clé personnelle, limitée à l\'espace, retirable', async () => {
  const m = (method, params, cle) => navigateur()('/mcp', { jsonrpc: '2.0', id: 1, method, params }, { headers: cle ? { authorization: `Bearer ${cle}` } : {} }); assert.equal((await m('tools/list')).code, 401);
  const { cle } = (await A('/api/prof/cle-ia', {})).j, outil = async (name, args = {}) => { const r = (await m('tools/call', { name, arguments: args }, cle)).j.result; assert.ok(!r.isError, r.content[0].text); return JSON.parse(r.content[0].text); };
  assert.equal((await m('tools/list', {}, cle)).j.result.tools.length, 29); const o = await outil('get_overview'); assert.ok(JSON.stringify(o).includes('2de 1') && !JSON.stringify(o).includes('3e 1')); assert.ok(!JSON.stringify(o).includes(classe.code));
  const s = await outil('create_session', { type: 'sport', sport: 'natation', titre: 'Crawl', classes: ['ca'] }); assert.ok((await A('/api/prof/etat')).j.seances.some(x => x.id === s.id));
  const { command } = await outil('add_image'), adresse = new URL(command.split(' ').at(-1)).pathname, png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), h = { headers: { 'content-type': 'application/octet-stream' } }, i = await navigateur()(adresse, new Uint8Array(png), h); assert.equal(i.code, 200); assert.equal((await navigateur()(adresse, new Uint8Array(png), h)).code, 403); await outil('set_image', { target: 'session', id: s.id, image: i.j.image });
  const k = (await A('/api/prof/etat')).j.compte.cles[0]; await B('/api/prof/cle-ia', { oter: k.id }); assert.equal((await m('ping', {}, cle)).code, 200); await A('/api/prof/cle-ia', { oter: k.id }); assert.equal((await m('ping', {}, cle)).code, 401);
});
test('collègue : une invitation sert une fois', async () => {
  const { cle } = (await A('/api/prof/invitation', {})).j, c = navigateur(); assert.equal((await c('/api/compte', { email: mail('c'), mdp, cle })).code, 200); assert.equal((await c('/api/prof/etat')).j.classes[0].id, 'ca'); assert.equal((await navigateur()('/api/compte', { email: mail('d'), mdp, cle })).code, 403);
  assert.equal((await c('/api/prof/supprimer', { mdp: 'faux' })).code, 403); assert.equal((await c('/api/prof/supprimer', { mdp })).code, 200); assert.equal((await c('/api/prof/etat')).code, 401); assert.equal((await A('/api/prof/etat')).j.classes.length, 1);
});
test('mot de passe oublié : le secours sert une fois et ferme les autres sessions', async () => {
  const n = navigateur(), r = await n('/api/secours', { email: mail('a'), secours: secours.toLowerCase(), mdp: 'encore-plus-long' }); assert.equal(r.code, 200); assert.notEqual(r.j.secours, secours); assert.equal((await A('/api/prof/etat')).code, 401); assert.equal((await n('/api/secours', { email: mail('a'), secours, mdp: 'encore-plus-long' })).code, 403);
  assert.equal((await A('/api/connexion', { email: mail('a'), mdp })).code, 403); assert.equal((await A('/api/connexion', { email: mail('a'), mdp: 'encore-plus-long' })).code, 200);
});
test('élève retiré : tout est effacé ; compte supprimé : l\'espace aussi', async () => {
  const [a] = classe.eleves.map(x => x.id); await poser(A, 'prof', ['classes', 'ca', 'eleves'], classe.eleves.slice(1)); assert.equal((await adele('/api/eleve/etat')).code, 401); const x = JSON.stringify((await A('/api/prof/export')).j); assert.ok(!x.includes(a)); assert.ok(x.includes('Basile'));
  await A('/api/prof/supprimer', { mdp: 'encore-plus-long' }); assert.equal((await basile('/api/eleve/etat')).code, 401); assert.equal((await hors('/api/entrer/classe', { code: classe.code })).code, 404); if (local) for (const t of ['donnees', 'images', 'acces']) assert.equal(local.sql(`SELECT COUNT(*) AS n FROM ${t} WHERE espace NOT IN (SELECT espace FROM profs)`)[0].n, 0, t);
});
test('mots de passe devinés : bloqué', async () => { const l = []; for (let i = 0; i < 12; i++) l.push((await hors('/api/connexion', { email: mail('b'), mdp: `essai-numero-${i}` })).code); assert.equal(l.filter(x => x === 403).length, 10); assert.equal(l.at(-1), 429); });
