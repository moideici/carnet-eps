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
export const IMAGES = path.join(DOSSIER, 'images');
export const NOM_IMAGE = /^u-[a-z0-9]{1,16}\.(webp|jpg|png)$/;
/** Range une image à côté des données. Le type vient de son contenu, jamais de son nom. */
export function rangerImage(b) {
  const type = b.length < 12 ? '' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg' : b.toString('latin1', 0, 8) === '\x89PNG\r\n\x1a\n' ? 'png' : '';
  if (!type) throw new Error('Image refusée : webp, jpg ou png'); if (b.length > 4_000_000) throw new Error('Image refusée : 4 Mo au plus');
  const nom = `${C.id('u-')}.${type}`; fs.mkdirSync(IMAGES, { recursive: true }); fs.writeFileSync(path.join(IMAGES, nom), b, { flag: 'wx' }); return nom;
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
