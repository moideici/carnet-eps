// Sert la maquette sur ce PC et prévient les pages ouvertes à chaque changement, y compris ceux du MCP.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { C, PAGE, RACINE, DOSSIER, IMAGES, NOM_IMAGE, rangerImage, lire, modifier } from './magasin.mjs';

const PORT = +(process.env.PORT || 4870);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const pages = new Set();
let connue = lire().version;
const prevenir = (version, client) => { connue = version; for (const r of pages) r.write(`data: ${JSON.stringify({ version, client })}\n\n`); };

const serveur = http.createServer(async (q, r) => {
  const rendre = (code, corps, type = 'application/json') => { r.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); r.end(corps); };
  try {
    // Un autre site ouvert dans le navigateur ne doit ni lire ni écrire ici.
    const hotes = [`localhost:${serveur.address().port}`, `127.0.0.1:${serveur.address().port}`];
    if (!hotes.includes(q.headers.host) || (q.headers.origin && !hotes.includes(q.headers.origin.replace('http://', '')))) return rendre(403, '{}');
    const chemin = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (chemin === '/api/etat') return rendre(200, JSON.stringify(lire()));
    if (chemin === '/api/flux') {
      r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write(': ok\n\n');
      pages.add(r); q.on('close', () => pages.delete(r)); return;
    }
    if (chemin === '/api/poser' && q.method === 'POST') {
      if (!/^application\/json/.test(q.headers['content-type'] || '')) return rendre(415, '{}');
      let t = ''; for await (const m of q) { t += m; if (t.length > 1_000_000) return rendre(413, '{}'); }
      const { chemin: c, valeur } = JSON.parse(t);
      let m; try { m = modifier(e => { C.poser(e, c, valeur); }); } catch (e) { return rendre(e.message === 'Données occupées' ? 503 : 400, JSON.stringify({ erreur: e.message })); }
      if (c[0] === 'images' && c.length === 2 && valeur == null && NOM_IMAGE.test(c[1])) fs.rmSync(path.join(IMAGES, c[1]), { force: true });
      prevenir(m.version, q.headers['x-client']);
      return rendre(200, JSON.stringify({ version: m.version }));
    }
    if (chemin === '/api/image' && q.method === 'POST') {
      if (!/^application\/json/.test(q.headers['content-type'] || '')) return rendre(415, '{}');
      let t = ''; for await (const m of q) { t += m; if (t.length > 6_000_000) return rendre(413, '{}'); }
      let image; try { image = rangerImage(Buffer.from(String(JSON.parse(t).data), 'base64')); } catch (e) { return rendre(400, JSON.stringify({ erreur: e.message })); }
      prevenir(modifier(e => { C.poser(e, ['images', image], 1); }).version, q.headers['x-client']);
      return rendre(200, JSON.stringify({ image }));
    }
    if (chemin.startsWith('/perso/')) {
      const n = chemin.slice(7), f = path.join(IMAGES, n); if (!NOM_IMAGE.test(n) || !fs.existsSync(f)) return rendre(404, '', 'text/plain');
      return rendre(200, fs.readFileSync(f), { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' }[n.split('.')[1]]);
    }
    if (q.method !== 'GET') return rendre(405, '{}');
    const f = path.join(PAGE, chemin === '/' ? 'A.html' : chemin);
    if (!f.startsWith(PAGE + path.sep) || !TYPES[path.extname(f)] || !fs.existsSync(f)) return rendre(404, '', 'text/plain');
    let corps = fs.readFileSync(f);
    // pc-steward interdit toute connexion dans ses maquettes ; ici la page parle à ce serveur.
    if (f.endsWith('.html')) corps = String(corps).replace("connect-src 'none'", "connect-src 'self'").replace('<body>', `<body data-racine="${RACINE.replaceAll('\\', '/').replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">`);
    rendre(200, corps, TYPES[path.extname(f)]);
  } catch (e) { console.error(e); if (!r.headersSent) rendre(500, '{}'); }
});
let attente;
fs.watch(DOSSIER, () => { clearTimeout(attente); attente = setTimeout(() => { try { const v = lire().version; if (v !== connue) prevenir(v); } catch { /* fichier en cours d'écriture : un autre signal suit */ } }, 60); });
const ouvrir = port => { if (process.argv.includes('--ouvrir')) spawn('cmd', ['/c', 'start', '', `http://localhost:${port}`], { stdio: 'ignore' }); };
serveur.on('error', e => { if (e.code !== 'EADDRINUSE') throw e; console.log(`Déjà ouvert : http://localhost:${PORT}`); ouvrir(PORT); setTimeout(() => process.exit(), 1000); });
serveur.listen(PORT, '127.0.0.1', () => { console.log(`Carnet muscu : http://localhost:${serveur.address().port}`); ouvrir(serveur.address().port); });
