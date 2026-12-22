// Un carnet en mémoire, rempli avec les données d'exemple.
import { DatabaseSync } from 'node:sqlite';
import { Carnet } from '../src/carnet.mjs';
export const C = globalThis.CARNET, CLE = 'cle-de-test', PROF = { email: 'prof@exemple.fr', mdp: 'motdepasse-test' };
export function nouveau(fichier = ':memory:') {
  const base = new DatabaseSync(fichier), ensemble = fn => { base.exec('BEGIN IMMEDIATE'); try { const r = fn(); base.exec('COMMIT'); return r; } catch (e) { base.exec('ROLLBACK'); throw e; } };
  return { base, carnet: new Carnet({ sql: (t, ...v) => base.prepare(t).all(...v), ensemble, cle: CLE }) };
}
/** Un compte prof avec les classes et élèves inventés de la maquette. */
export async function semer(carnet) {
  const r = await carnet.traiter(new Request('http://localhost/api/compte', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...PROF, cle: CLE, etab: 'Lycée des Tilleuls' }) })); if (!r.ok) throw new Error(await r.text());
  const espace = carnet.sql('SELECT espace FROM profs')[0].espace, { acces, version, ...e } = C.completer(C.depart(globalThis.CATALOGUE)); carnet.modifier(espace, x => { Object.assign(x, e, { codes: {}, binomes: {} }); });
  return { espace, contexte: { lire: () => carnet.etat(espace), modifier: fn => carnet.modifier(espace, fn), depot: () => 'http://localhost/api/depot/x' } };
}
