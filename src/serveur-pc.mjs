// Lance le carnet sur ce PC : base SQLite dans le dossier de l'utilisateur, une copie par jour, 14 gardées.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { Carnet } from './carnet.mjs';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), PAGE = path.join(RACINE, 'app');
const DOSSIER = path.resolve(process.env.CARNET_DONNEES || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.local/share'), 'carnet-eps')), COPIES = path.join(DOSSIER, 'copies'), PORT = +(process.env.PORT || 4870), HOTE = process.env.HOTE || '127.0.0.1';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const ENTETES = Object.fromEntries(fs.readFileSync(path.join(PAGE, '_headers'), 'utf8').split('\n').filter(l => /^\s+\S/.test(l)).map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; }));
fs.mkdirSync(COPIES, { recursive: true });

const base = new DatabaseSync(path.join(DOSSIER, 'carnet.db')); base.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 3000');
const pretes = new Map(), sql = (t, ...v) => { let r = pretes.get(t); if (!r) pretes.set(t, r = base.prepare(t)); return r.all(...v); };
const ensemble = fn => { base.exec('BEGIN IMMEDIATE'); try { const r = fn(); base.exec('COMMIT'); return r; } catch (e) { base.exec('ROLLBACK'); throw e; } };
const fichierCle = path.join(DOSSIER, 'cle-installation.txt');
if (!process.env.CLE_INSTALLATION && !fs.existsSync(fichierCle)) fs.writeFileSync(fichierCle, randomBytes(9).toString('base64url'), { mode: 0o600 });
const carnet = new Carnet({ sql, ensemble, cle: process.env.CLE_INSTALLATION || fs.readFileSync(fichierCle, 'utf8').trim() });

/** La copie du jour est refaite chaque heure. Au démarrage, une copie du jour déjà là n'est pas remplacée. */
function copier(refaire) {
  const f = path.join(COPIES, `carnet-${new Date().toISOString().slice(0, 10)}.db`); if (!refaire && fs.existsSync(f)) return;
  const tmp = f + '.tmp'; fs.rmSync(tmp, { force: true }); base.prepare('VACUUM INTO ?').run(tmp); fs.renameSync(tmp, f);
  for (const x of fs.readdirSync(COPIES).filter(x => /^carnet-\d{4}-\d\d-\d\d\.db$/.test(x)).sort().slice(0, -14)) fs.rmSync(path.join(COPIES, x));
}
copier(); setInterval(() => { try { copier(true); carnet.menage(); } catch (e) { console.error(e); } }, 3_600_000).unref();

const serveur = http.createServer(async (q, r) => {
  try {
    const derriere = process.env.PROXY === '1', url = new URL(q.url, `${derriere && q.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${q.headers.host || 'localhost'}`), ip = derriere ? String(q.headers['x-forwarded-for'] || '').split(',').at(-1).trim() || 'proxy' : q.socket.remoteAddress;
    if (/^\/(api|perso|mcp)(\/|$)/.test(url.pathname)) {
      const corps = ['GET', 'HEAD'].includes(q.method) ? {} : { body: q, duplex: 'half' }, rep = await carnet.traiter(new Request(url, { method: q.method, headers: Object.entries(q.headers).filter(([k]) => !k.startsWith(':')).map(([k, v]) => [k, String(v)]), ...corps }), ip);
      r.writeHead(rep.status, Object.fromEntries(rep.headers)); if (!rep.body) return r.end();
      const l = rep.body.getReader(); r.on('close', () => l.cancel().catch(() => {}));
      for (;;) { const { done, value } = await l.read(); if (done) return r.end(); r.write(value); }
    }
    if (!['GET', 'HEAD'].includes(q.method)) return r.writeHead(405).end();
    const chemin = decodeURIComponent(url.pathname), f = path.join(PAGE, chemin === '/' ? 'index.html' : chemin), t = TYPES[path.extname(f)];
    if (!f.startsWith(PAGE + path.sep) || !t || !fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { ...ENTETES, 'content-type': t, 'cache-control': 'no-cache' }).end(fs.readFileSync(f));
  } catch (e) { if (e instanceof URIError || e.code === 'ERR_INVALID_URL') { r.writeHead(400).end(); return; } console.error(e); if (!r.headersSent) r.writeHead(500); r.end(); }
});
const ouvrir = port => { if (process.argv.includes('--ouvrir')) spawn('cmd', ['/c', 'start', '', `http://localhost:${port}/${carnet.aucunCompte() ? `#/creer/${carnet.cle}` : '#/classes'}`], { stdio: 'ignore' }); };
serveur.on('error', e => { if (e.code !== 'EADDRINUSE') throw e; console.log(`Déjà ouvert : http://localhost:${PORT}`); ouvrir(PORT); setTimeout(() => process.exit(), 1000); });
serveur.listen(PORT, HOTE, () => { const { port } = serveur.address(); console.log(`Carnet EPS : http://localhost:${port}`); if (carnet.aucunCompte()) console.log(`Clé pour créer le premier compte : ${process.env.CLE_INSTALLATION ? '(CLE_INSTALLATION)' : carnet.cle}`); ouvrir(port); });
