// Les données : un seul fichier JSON, partagé par le serveur et le MCP. Chaque écriture relit le fichier sous verrou.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAGE = path.join(RACINE, 'design', 'maquettes', '2026-12-21-application');
await import(new URL('../design/maquettes/2026-12-21-application/catalogue.js', import.meta.url));
await import(new URL('../design/maquettes/2026-12-21-application/coeur.js', import.meta.url));
export const C = globalThis.CARNET;

export const DOSSIER = path.resolve(process.env.CARNET_DONNEES || path.join(RACINE, 'data'));
export const FICHIER = path.join(DOSSIER, 'etat.json');
const VERROU = path.join(DOSSIER, 'etat.verrou');
const dormir = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function sousVerrou(fn) {
  fs.mkdirSync(DOSSIER, { recursive: true });
  for (let essai = 0; ; essai++) {
    try { fs.mkdirSync(VERROU); break; } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e;
      // Un verrou de plus de 10 s vient d'un programme arrêté en pleine écriture.
      try { if (Date.now() - fs.statSync(VERROU).mtimeMs > 10_000) fs.rmdirSync(VERROU); } catch { /* déjà rendu */ }
      if (essai > 400) throw new Error('Données occupées');
      dormir(15);
    }
  }
  try { return fn(); } finally { fs.rmdirSync(VERROU); }
}
function ecrire(e) {
  const tmp = FICHIER + '.' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(e));
  for (let i = 0; ; i++) try { fs.renameSync(tmp, FICHIER); return; } catch (x) { if (i > 40) throw x; dormir(15); }
}
export function lire() {
  if (!fs.existsSync(FICHIER)) sousVerrou(() => { if (!fs.existsSync(FICHIER)) ecrire(C.depart(globalThis.CATALOGUE)); });
  return C.completer(JSON.parse(fs.readFileSync(FICHIER, 'utf8')));
}
/** Relit, modifie, écrit. Si `fn` lève une erreur, rien n'est écrit. */
export function modifier(fn) {
  lire();
  return sousVerrou(() => {
    const e = C.completer(JSON.parse(fs.readFileSync(FICHIER, 'utf8'))), r = fn(e);
    e.version = (e.version || 0) + 1;
    ecrire(e);
    return { version: e.version, resultat: r };
  });
}
