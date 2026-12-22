// Le serveur du carnet : comptes, droits, données. Le même code tourne sur un PC (serveur-pc.mjs) et chez Cloudflare (nuage.mjs).
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { repondre } from './mcp.mjs';
const C = globalThis.CARNET;

const JOUR = 86_400_000, LISTES = ['etablissements', 'classes', 'seances', 'exercices', 'designs'], BLOCS = [...LISTES, 'cours', 'ia', 'prof', 'journal'], TABLES = ['permis', 'carnets', 'evals', 'codes', 'binomes', 'sports', 'images'];
export const NOM_IMAGE = /^u-[a-z0-9]{1,16}\.(webp|jpg|png)$/;
const TYPE = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS espaces (id TEXT PRIMARY KEY, version INTEGER NOT NULL, cree INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS profs (id TEXT PRIMARY KEY, espace TEXT NOT NULL, email TEXT NOT NULL UNIQUE, mdp TEXT NOT NULL, secours TEXT NOT NULL, cree INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS sessions (jeton TEXT PRIMARY KEY, genre TEXT NOT NULL, sujet TEXT NOT NULL, espace TEXT NOT NULL, fin INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS sessions_sujet ON sessions (sujet)',
  'CREATE TABLE IF NOT EXISTS donnees (espace TEXT NOT NULL, racine TEXT NOT NULL, cle TEXT NOT NULL, valeur TEXT NOT NULL, PRIMARY KEY (espace, racine, cle)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, espace TEXT NOT NULL, classe TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS acces (eleve TEXT PRIMARY KEY, espace TEXT NOT NULL, pin TEXT NOT NULL, essais INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS cles (empreinte TEXT PRIMARY KEY, genre TEXT NOT NULL, id TEXT NOT NULL, espace TEXT NOT NULL, fin INTEGER NOT NULL, cree INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS images (espace TEXT NOT NULL, nom TEXT NOT NULL, octets BLOB NOT NULL, PRIMARY KEY (espace, nom))',
  'CREATE TABLE IF NOT EXISTS limites (cle TEXT PRIMARY KEY, n INTEGER NOT NULL, fin INTEGER NOT NULL)',
];
class Refus extends Error { constructor(code, message, plus) { super(message); this.code = code; this.plus = plus; } }
const refuser = (code, message, plus) => { throw new Refus(code, message, plus); };
const copie = v => JSON.parse(JSON.stringify(v));
const empreinte = t => createHash('sha256').update(String(t)).digest('hex');
const secret = (n = 24) => randomBytes(n).toString('base64url');
const LETTRES = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', lisible = n => [...randomBytes(n)].map((b, i) => (i && i % 5 === 0 ? '-' : '') + LETTRES[b % 32]).join('');
const hacher = (t, sel) => new Promise((ok, non) => scrypt(String(t).normalize('NFKC'), sel, 32, { N: 16384, r: 8, p: 5, maxmem: 64 * 1024 * 1024 }, (e, h) => e ? non(e) : ok(h)));
const garderSecret = async t => { const sel = secret(16); return `${sel}.${(await hacher(t, sel)).toString('base64url')}`; };
const FAUX = `${'B'.repeat(22)}.${'A'.repeat(43)}`;
/** Même durée que le compte existe ou non. */
const verifier = async (t, garde) => { const [sel, h] = (garde || FAUX).split('.'), a = await hacher(t, sel), b = Buffer.from(h, 'base64url'); return a.length === b.length && timingSafeEqual(a, b) && !!garde; };
const ENTETES = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
const rendre = (v, code = 200, plus = {}) => new Response(JSON.stringify(v), { status: code, headers: { 'content-type': 'application/json', ...ENTETES, ...plus } });

export class Carnet {
  /** sql(requête, ...valeurs) rend des lignes, sans attendre. ensemble(fn) écrit tout ou rien. */
  constructor({ sql, ensemble, cle }) {
    this.sql = sql; this.ensemble = ensemble; this.cle = cle; this.etats = new Map(); this.flux = new Set();
    for (const r of SCHEMA) sql(r);
  }
  aucunCompte() { return !this.sql('SELECT 1 FROM profs LIMIT 1').length; }
  menage() { const t = Date.now(); for (const x of ['sessions', 'cles', 'limites']) this.sql(`DELETE FROM ${x} WHERE fin < ?`, t); }

  /* ---------- données ---------- */
  etat(espace) {
    let e = this.etats.get(espace); if (e) return e;
    const v = this.sql('SELECT version FROM espaces WHERE id = ?', espace)[0]; if (!v) refuser(401, 'Espace absent');
    e = C.squelette(); e.version = v.version;
    for (const l of this.sql('SELECT racine, cle, valeur FROM donnees WHERE espace = ?', espace)) if (BLOCS.includes(l.racine)) e[l.racine] = JSON.parse(l.valeur); else e[l.racine][l.cle] = JSON.parse(l.valeur);
    for (const a of this.sql('SELECT eleve, essais FROM acces WHERE espace = ?', espace)) e.acces[a.eleve] = { essais: a.essais };
    this.etats.set(espace, e); return e;
  }
  ranger(espace, racine, cle, v) {
    if (v == null) return void this.sql('DELETE FROM donnees WHERE espace = ? AND racine = ? AND cle = ?', espace, racine, cle);
    const t = JSON.stringify(v); if (t.length > 1_800_000) refuser(413, 'Trop de données');
    this.sql('INSERT INTO donnees (espace, racine, cle, valeur) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET valeur = excluded.valeur', espace, racine, cle, t);
  }
  /** Les codes de classe sont uniques entre tous les espaces. Vrai si l'un d'eux a dû changer. */
  codesClasses(espace, classes) {
    let change = false; this.sql('DELETE FROM codes WHERE espace = ?', espace);
    for (const c of classes) {
      for (; !/^[A-Z0-9]{5}$/.test(c.code || '') || this.sql('SELECT 1 FROM codes WHERE code = ?', c.code).length;) { c.code = C.nouveauCodeClasse({ classes }); change = true; }
      this.sql('INSERT INTO codes (code, espace, classe) VALUES (?, ?, ?)', c.code, espace, c.id);
    }
    return change;
  }
  version(espace, e) { e.version++; this.sql('UPDATE espaces SET version = ? WHERE id = ?', e.version, espace); }
  /** Modifie un espace entier. Si `fn` lève une erreur, rien ne change. */
  modifier(espace, fn) {
    const avant = this.etat(espace), e = copie(avant); let r;
    try {
      this.ensemble(() => {
        r = fn(e); this.codesClasses(espace, e.classes);
        for (const k of BLOCS) if (JSON.stringify(e[k]) !== JSON.stringify(avant[k])) this.ranger(espace, k, '', e[k]);
        for (const k of TABLES) for (const c of new Set([...Object.keys(avant[k]), ...Object.keys(e[k])])) if (JSON.stringify(e[k][c]) !== JSON.stringify(avant[k][c])) this.ranger(espace, k, c, e[k][c]);
        this.version(espace, e);
      });
    } catch (x) { this.etats.delete(espace); throw x; }
    this.etats.set(espace, e); this.prevenir(espace, {}); return { version: e.version, resultat: r };
  }
  /** Une saisie : change une seule ligne de la base. */
  poser(s, chemin, valeur, client) {
    if (!Array.isArray(chemin) || chemin.length < 2 || chemin.length > 8 || chemin.some(k => typeof k !== 'string' && !(Number.isInteger(k) && k >= 0 && k < 500))) refuser(400, 'Chemin refusé');
    const e = this.etat(s.espace), [racine, cle] = chemin; let redire = false;
    if (racine !== 'acces' && !BLOCS.includes(racine) && !TABLES.includes(racine)) refuser(403, 'Refusé');
    if (racine === 'acces' && s.genre === 'prof' && chemin.length === 2 && valeur == null) return this.oublier(s.espace, cle, client);
    const bloc = BLOCS.includes(racine), essai = { [racine]: bloc ? copie(e[racine]) : e[racine][cle] === undefined ? {} : { [cle]: copie(e[racine][cle]) } };
    if (s.genre === 'prof') {
      if (racine === 'journal' || ['acces'].includes(racine) || (['codes', 'binomes', 'images'].includes(racine) && !(chemin.length === 2 && valeur == null))) refuser(403, 'Refusé');
    } else if (!this.droitEleve(e, s.sujet, chemin)) refuser(403, 'Refusé');
    // Le coach n'est jamais déclaré par le téléphone : c'est le serveur qui sait qui écrit.
    if (s.genre === 'eleve' && racine === 'carnets' && ['coach', 'coachId'].includes(chemin[2])) return e.version;
    try { C.poser(essai, chemin, valeur); } catch (x) { refuser(400, x.message); }
    const v = bloc ? essai[racine] : essai[racine][cle];
    if (bloc && (LISTES.includes(racine) ? !Array.isArray(v) || !v.every(x => x && typeof x === 'object' && typeof x.id === 'string') : typeof v !== 'object' || Array.isArray(v))) refuser(400, 'Données refusées');
    if (racine === 'classes' && !v.every(c => typeof c.nom === 'string' && Array.isArray(c.eleves) && c.eleves.every(x => typeof x.id === 'string' && typeof x.prenom === 'string'))) refuser(400, 'Données refusées');
    if (racine === 'carnets' && v != null) {
      const [eleve, sid] = cle.split('/'), seance = e.seances.find(x => x.id === sid); if (!seance || !C.classeDe(e, eleve)) refuser(404, 'Séance absente');
      if (s.genre === 'eleve') {
        const a = e.carnets[cle] || {}, moi = eleve === s.sujet; for (const k of ['coach', 'coachId']) { delete v[k]; if (a[k] != null) v[k] = a[k]; }
        if (!moi) Object.assign(v, { coach: C.classeDe(e, s.sujet).eleves.find(x => x.id === s.sujet).prenom, coachId: s.sujet });
      }
      if (!C.carnetCorrect(e, seance, v)) refuser(400, 'Saisie refusée');
    }
    if (racine === 'permis' && v != null && !C.permisCorrect(e, v)) refuser(400, 'Saisie refusée');
    if (racine === 'classes') {
      const la = new Set(v.flatMap(c => c.eleves.map(x => x.id))), partis = e.classes.flatMap(c => c.eleves.map(x => x.id)).filter(x => !la.has(x));
      if (partis.length) return this.retirer(s.espace, v, partis);
    }
    this.ensemble(() => {
      if (racine === 'classes') redire = this.codesClasses(s.espace, v);
      if (racine === 'images') this.sql('DELETE FROM images WHERE espace = ? AND nom = ?', s.espace, cle);
      this.ranger(s.espace, racine, bloc ? '' : cle, v); this.version(s.espace, e);
    });
    if (bloc) e[racine] = v; else if (v == null) delete e[racine][cle]; else e[racine][cle] = v;
    this.prevenir(s.espace, bloc || !['carnets', 'permis', 'evals'].includes(racine) ? {} : { chemin: [racine, cle], valeur: v ?? null }, redire ? '' : client);
    return e.version;
  }
  droitEleve(e, moi, [racine, cle]) {
    const classe = C.classeDe(e, moi), [qui, sid] = String(cle).split('/'); if (!classe || (qui !== moi && qui !== C.binomeDe(e, moi))) return false;
    return racine === 'permis' ? cle === qui : racine === 'carnets' && C.seancesDe(e, C.classeDe(e, qui).id).some(s => s.id === sid);
  }
  /** Un élève retiré ne laisse rien derrière lui, même comme coach dans le carnet d'un autre. */
  retirer(espace, classes, partis) {
    const p = new Set(partis), { version } = this.modifier(espace, e => {
      e.classes = classes;
      for (const x of partis) { for (const t of ['permis', 'evals', 'codes', 'binomes', 'acces']) delete e[t][x]; this.sql('DELETE FROM acces WHERE eleve = ? AND espace = ?', x, espace); this.sql('DELETE FROM sessions WHERE sujet = ? AND espace = ?', x, espace); }
      for (const [a, b] of Object.entries(e.binomes)) if (p.has(b)) delete e.binomes[a];
      for (const [k, c] of Object.entries(e.carnets)) if (p.has(k.split('/')[0])) delete e.carnets[k]; else if (p.has(c.coachId)) { delete c.coach; delete c.coachId; }
    });
    this.couper(f => p.has(f.sujet)); return version;
  }
  oublier(espace, eleve, client) {
    const e = this.etat(espace); if (!C.classeDe(e, eleve) && !e.acces[eleve]) return e.version;
    this.ensemble(() => { this.sql('DELETE FROM acces WHERE eleve = ? AND espace = ?', eleve, espace); this.sql("DELETE FROM sessions WHERE sujet = ? AND espace = ? AND genre = 'eleve'", eleve, espace); this.version(espace, e); });
    delete e.acces[eleve]; this.couper(f => f.genre === 'eleve' && f.sujet === eleve); this.prevenir(espace, {}, client, f => f.genre === 'prof'); return e.version;
  }
  /** Ce qu'un élève reçoit : sa classe, ses carnets et ceux de son binôme. Rien d'autre. */
  vueEleve(espace, moi) {
    const e = this.etat(espace), c = C.classeDe(e, moi); if (!c) refuser(401, 'Élève absent');
    if (!e.codes[moi]) { const code = C.nouveauCode(e); this.ranger(espace, 'codes', moi, code); e.codes[moi] = code; }
    const b = C.binomeDe(e, moi), a = k => { const q = k.split('/')[0]; return q === moi || q === b; }, garder = o => Object.fromEntries(Object.entries(o).filter(([k]) => a(k))), design = e.designs.find(d => d.id === c.design) || e.designs[0];
    return { ...C.squelette(), version: e.version, moi, etablissements: e.etablissements.filter(x => x.id === c.etab), classes: [{ ...c, code: '' }], seances: C.seancesDe(e, c.id).map(s => ({ ...s, classes: [c.id] })), exercices: e.exercices, permis: garder(e.permis), carnets: garder(e.carnets), evals: e.evals[moi] ? { [moi]: e.evals[moi] } : {}, cours: e.cours, designs: [design], sports: e.sports, images: e.images,
      codes: { [moi]: e.codes[moi] }, binomes: { ...(e.binomes[moi] ? { [moi]: e.binomes[moi] } : {}), ...(b ? { [b]: moi } : {}) }, acces: { [moi]: { essais: 0 } } };
  }
  vueProf(s) {
    const cles = this.sql("SELECT id, cree FROM cles WHERE espace = ? AND genre = 'ia' ORDER BY cree", s.espace);
    return { ...this.etat(s.espace), compte: { id: s.sujet, profs: this.sql('SELECT id, email FROM profs WHERE espace = ? ORDER BY cree', s.espace).map(p => ({ ...p })), cles: cles.map(c => ({ ...c })) } };
  }

  /* ---------- en direct ---------- */
  prevenir(espace, m, client, qui = () => true) {
    const e = this.etats.get(espace);
    for (const f of this.flux) if (f.espace === espace && qui(f)) {
      if (f.genre === 'eleve' && m.chemin) { const q = m.chemin[1].split('/')[0]; if (q !== f.sujet && (m.chemin[0] === 'evals' || !e || q !== C.binomeDe(e, f.sujet))) continue; }
      f.dire({ ...m, client });
    }
  }
  couper(qui) { for (const f of this.flux) if (qui(f)) { f.dire({ dehors: true }); f.fermer(); } }
  ouvrirFlux(s) {
    let f, coeur; const octets = new TextEncoder();
    const corps = new ReadableStream({
      start: c => {
        const envoyer = t => { try { if (c.desiredSize < -500) throw 0; c.enqueue(octets.encode(t)); } catch { f.fermer(); } };
        f = { ...s, dire: m => envoyer(`data: ${JSON.stringify(m)}\n\n`), fermer: () => { clearInterval(coeur); if (this.flux.delete(f)) try { c.close(); } catch { /* déjà fermé */ } } };
        this.flux.add(f); coeur = setInterval(() => envoyer(': \n\n'), 25_000); coeur.unref?.(); envoyer(': ok\n\n');
      },
      cancel: () => { clearInterval(coeur); this.flux.delete(f); },
    });
    return new Response(corps, { headers: { 'content-type': 'text/event-stream', ...ENTETES } });
  }

  /* ---------- identité ---------- */
  /** Compte un essai avant de vérifier : des essais envoyés ensemble comptent tous. */
  limiter(cle, max, minutes) {
    const t = Date.now(), l = this.sql('SELECT n, fin FROM limites WHERE cle = ?', cle)[0], n = l && l.fin > t ? l.n + 1 : 1, fin = n > 1 ? l.fin : t + minutes * 60_000;
    if (n > max) refuser(429, `Trop d'essais. Attends ${Math.ceil((fin - t) / 60_000)} min.`);
    this.sql('INSERT INTO limites (cle, n, fin) VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET n = excluded.n, fin = excluded.fin', cle, n, fin);
  }
  moinsUn(cle) { this.sql('UPDATE limites SET n = n - 1 WHERE cle = ? AND n > 0', cle); }
  ouvrirSession(q, genre, sujet, espace) {
    const jeton = secret(32), duree = genre === 'prof' ? 30 * JOUR : 200 * JOUR; this.menage();
    this.sql('INSERT INTO sessions (jeton, genre, sujet, espace, fin) VALUES (?, ?, ?, ?, ?)', empreinte(jeton), genre, sujet, espace, Date.now() + duree);
    return { 'set-cookie': this.temoin(q, genre, jeton, duree / 1000) };
  }
  temoin(q, genre, v, duree) { const sur = q.url.startsWith('https:'); return `${sur ? '__Host-' : ''}${genre}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${duree}${sur ? '; Secure' : ''}`; }
  session(q, genre) {
    const nom = `${q.url.startsWith('https:') ? '__Host-' : ''}${genre}=`, t = (q.headers.get('cookie') || '').split('; ').find(x => x.startsWith(nom))?.slice(nom.length); if (!t) return null;
    const jeton = empreinte(t), s = this.sql('SELECT genre, sujet, espace, fin FROM sessions WHERE jeton = ?', jeton)[0];
    return s && s.genre === genre && s.fin > Date.now() ? { ...s, jeton } : null;
  }
  identifiants({ email, mdp }) {
    const m = String(email || '').trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) || m.length > 200) refuser(400, 'E-mail à vérifier');
    if (typeof mdp !== 'string' || mdp.length < 10 || mdp.length > 200) refuser(400, 'Mot de passe : 10 signes au moins'); return m;
  }
  nouvelleCle(genre, espace, minutes, valeur = secret(24)) { const id = C.id('k'); this.sql('INSERT INTO cles (empreinte, genre, id, espace, fin, cree) VALUES (?, ?, ?, ?, ?, ?)', empreinte(valeur), genre, id, espace, Date.now() + minutes * 60_000, Date.now()); return valeur; }
  cleValide(genre, v) { return this.sql('SELECT id, espace FROM cles WHERE empreinte = ? AND genre = ? AND fin > ?', empreinte(v), genre, Date.now())[0]; }
  async creerCompte(q, ip, d) {
    this.limiter(`compte/${ip}`, 10, 60);
    const email = this.identifiants(d), donnee = String(d.cle || '').trim(), invite = this.cleValide('invitation', donnee.toUpperCase()), premiere = !!this.cle && timingSafeEqual(Buffer.from(empreinte(donnee)), Buffer.from(empreinte(this.cle)));
    if (!invite && !premiere) refuser(403, 'Clé inconnue');
    if (!invite && (typeof d.etab !== 'string' || !d.etab.trim() || d.etab.length > 80)) refuser(400, "Nom de l'établissement ?");
    const secours = lisible(20), mdp = await garderSecret(d.mdp), sec = await garderSecret(secours), id = C.id('p') + secret(6), espace = invite?.espace || C.id('esp') + secret(6), t = Date.now();
    this.ensemble(() => {
      if (this.sql('SELECT 1 FROM profs WHERE email = ?', email).length) refuser(409, 'Ce compte existe déjà');
      if (invite) { if (!this.sql('DELETE FROM cles WHERE empreinte = ? RETURNING id', empreinte(donnee.toUpperCase())).length) refuser(403, 'Clé déjà utilisée'); }
      else {
        const e = C.neuf(globalThis.CATALOGUE, d.etab.trim()); this.sql('INSERT INTO espaces (id, version, cree) VALUES (?, 1, ?)', espace, t);
        for (const k of BLOCS) this.ranger(espace, k, '', e[k]);
      }
      this.sql('INSERT INTO profs (id, espace, email, mdp, secours, cree) VALUES (?, ?, ?, ?, ?, ?)', id, espace, email, mdp, sec, t);
    });
    if (invite) this.prevenir(espace, {});
    return rendre({ secours }, 200, this.ouvrirSession(q, 'prof', id, espace));
  }
  async connexion(q, ip, d) {
    const email = String(d.email || '').trim().toLowerCase().slice(0, 200), a = `mdp/${empreinte(email)}`, b = `mdp/${ip}`; this.limiter(a, 10, 15); this.limiter(b, 60, 15);
    const p = this.sql('SELECT id, espace, mdp FROM profs WHERE email = ?', email)[0]; if (!await verifier(String(d.mdp || '').slice(0, 200), p?.mdp)) refuser(403, 'E-mail ou mot de passe faux');
    this.sql('DELETE FROM limites WHERE cle = ?', a); this.moinsUn(b); return rendre({}, 200, this.ouvrirSession(q, 'prof', p.id, p.espace));
  }
  async secourir(q, ip, d) {
    const email = this.identifiants(d); this.limiter(`secours/${empreinte(email)}`, 5, 60); this.limiter(`secours/${ip}`, 20, 60);
    const p = this.sql('SELECT id, espace, secours FROM profs WHERE email = ?', email)[0]; if (!await verifier(String(d.secours || '').trim().toUpperCase().slice(0, 60), p?.secours)) refuser(403, 'E-mail ou code de secours faux');
    const secours = lisible(20), mdp = await garderSecret(d.mdp), sec = await garderSecret(secours);
    // Le code de secours ne sert qu'une fois, même si deux demandes arrivent ensemble.
    if (!this.sql('UPDATE profs SET mdp = ?, secours = ? WHERE id = ? AND secours = ? RETURNING id', mdp, sec, p.id, p.secours).length) refuser(403, 'Code déjà utilisé');
    this.sql('DELETE FROM sessions WHERE sujet = ?', p.id); this.couper(f => f.sujet === p.id); return rendre({ secours }, 200, this.ouvrirSession(q, 'prof', p.id, p.espace));
  }
  classeDuCode(ip, code) {
    const cle = `classe/${ip}`; this.limiter(cle, 60, 10);
    const l = this.sql('SELECT espace, classe FROM codes WHERE code = ?', String(code || '').trim().toUpperCase())[0]; if (!l) refuser(404, 'Code inconnu');
    this.moinsUn(cle); const e = this.etat(l.espace), c = e.classes.find(x => x.id === l.classe); if (!c) refuser(404, 'Code inconnu'); return { espace: l.espace, e, c };
  }
  async entrer(q, ip, d) {
    const { espace, e, c } = this.classeDuCode(ip, d.code), x = c.eleves.find(y => y.id === d.eleve); if (!x) refuser(404, 'Élève absent');
    if (!/^\d{4}$/.test(d.pin || '')) refuser(400, 'Quatre chiffres');
    const a = this.sql('SELECT pin, essais FROM acces WHERE eleve = ? AND espace = ?', x.id, espace)[0];
    if (!a) {
      if (!d.nouveau) refuser(409, 'Choisis un code');
      const pin = await garderSecret(d.pin); if (!C.classeDe(this.etat(espace), x.id)) refuser(404, 'Élève absent');
      if (!this.sql('INSERT INTO acces (eleve, espace, pin, essais) VALUES (?, ?, ?, 0) ON CONFLICT DO NOTHING RETURNING eleve', x.id, espace, pin).length) refuser(409, 'Ce prénom a déjà un code');
      this.etat(espace).acces[x.id] = { essais: 0 }; this.prevenir(espace, {}, '', f => f.genre === 'prof'); return rendre({}, 200, this.ouvrirSession(q, 'eleve', x.id, espace));
    }
    if (d.nouveau) refuser(409, 'Ce prénom a déjà un code'); if (a.essais >= 5) refuser(423, 'Trop d\'essais. Vois ton prof.');
    const essais = this.sql('UPDATE acces SET essais = essais + 1 WHERE eleve = ? RETURNING essais', x.id)[0].essais; if (e.acces[x.id]) e.acces[x.id].essais = essais;
    if (essais > 5) refuser(423, 'Trop d\'essais. Vois ton prof.');
    if (!await verifier(d.pin, a.pin)) refuser(essais >= 5 ? 423 : 403, essais >= 5 ? 'Trop d\'essais. Vois ton prof.' : 'Code faux');
    // Le prof a pu remettre le code à zéro pendant la vérification.
    if (!this.sql('UPDATE acces SET essais = 0 WHERE eleve = ? AND pin = ? RETURNING eleve', x.id, a.pin).length) refuser(409, 'Choisis un code');
    const f = this.etat(espace); if (f.acces[x.id]) f.acces[x.id].essais = 0; return rendre({}, 200, this.ouvrirSession(q, 'eleve', x.id, espace));
  }
  lier(s, code) {
    this.limiter(`lier/${s.sujet}`, 30, 10); const e = this.etat(s.espace), b = C.eleveDuCode(e, code); if (!b) refuser(404, 'Code inconnu'); if (b === s.sujet) refuser(400, "C'est ton code");
    if (C.classeDe(e, b) !== C.classeDe(e, s.sujet)) refuser(400, 'Pas dans ta classe');
    this.ensemble(() => { this.ranger(s.espace, 'binomes', s.sujet, b); this.version(s.espace, e); }); e.binomes[s.sujet] = b; this.prevenir(s.espace, {}, '', f => f.genre === 'prof' || f.sujet === b || f.sujet === s.sujet);
  }
  delier(s) {
    const e = this.etat(s.espace), b = C.binomeDe(e, s.sujet), l = [s.sujet, ...(b ? [b] : [])];
    this.ensemble(() => { for (const x of l) this.ranger(s.espace, 'binomes', x, null); this.version(s.espace, e); }); for (const x of l) delete e.binomes[x]; this.prevenir(s.espace, {}, '', f => f.genre === 'prof' || l.includes(f.sujet));
  }

  /* ---------- images ---------- */
  /** Le type vient du contenu, jamais du nom. */
  rangerImage(espace, b) {
    const t = b.length < 12 ? '' : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg' : b.toString('latin1', 0, 8) === '\x89PNG\r\n\x1a\n' ? 'png' : '';
    if (!t) refuser(400, 'Image refusée : webp, jpg ou png'); if (b.length > 1_500_000) refuser(413, 'Image refusée : 1,5 Mo au plus');
    if (this.sql('SELECT COUNT(*) AS n FROM images WHERE espace = ?', espace)[0].n >= 500) refuser(413, '500 images au plus');
    const nom = `${C.id('u-')}${C.id('')}.${t}`; this.modifier(espace, e => { this.sql('INSERT INTO images (espace, nom, octets) VALUES (?, ?, ?)', espace, nom, new Uint8Array(b)); e.images[nom] = 1; }); return nom;
  }

  /* ---------- requêtes ---------- */
  async traiter(q, ip = 'local') {
    try { return await this.router(q, ip); } catch (x) {
      if (x instanceof Refus) return rendre({ erreur: x.message }, x.code);
      console.error(x); return rendre({ erreur: 'Erreur du serveur' }, 500);
    }
  }
  async corps(q, max) {
    if (+q.headers.get('content-length') > max) refuser(413, 'Trop lourd'); const l = []; let n = 0;
    if (q.body) for await (const m of q.body) { n += m.length; if (n > max) refuser(413, 'Trop lourd'); l.push(m); } return Buffer.concat(l);
  }
  async router(q, ip) {
    const url = new URL(q.url), p = url.pathname, post = q.method === 'POST', origine = q.headers.get('origin');
    if (p === '/mcp') return this.mcp(q, ip, url);
    if (p.startsWith('/api/depot/') && post) { const d = this.sql("DELETE FROM cles WHERE empreinte = ? AND genre = 'depot' AND fin > ? RETURNING espace", empreinte(p.slice(11)), Date.now())[0]; if (!d) refuser(403, 'Adresse expirée'); return rendre({ image: this.rangerImage(d.espace, await this.corps(q, 1_500_000)) }); }
    // Un autre site ouvert dans le navigateur ne doit rien pouvoir faire ici.
    if (origine && origine !== url.origin) refuser(403, 'Refusé');
    if (p.startsWith('/perso/')) {
      const n = p.slice(7), s = this.session(q, 'eleve'), t = this.session(q, 'prof'); if (!NOM_IMAGE.test(n)) refuser(404, 'Absente');
      const i = [s, t].filter(Boolean).map(x => this.sql('SELECT octets FROM images WHERE espace = ? AND nom = ?', x.espace, n)[0]).find(Boolean); if (!i) refuser(404, 'Absente');
      return new Response(new Uint8Array(i.octets), { headers: { ...ENTETES, 'content-type': TYPE[n.split('.')[1]], 'cache-control': 'private, max-age=31536000, immutable' } });
    }
    let d = {};
    if (post) { if (!/^application\/json/.test(q.headers.get('content-type') || '')) refuser(415, 'Refusé'); try { d = JSON.parse(await this.corps(q, 2_200_000)); } catch (x) { if (x instanceof Refus) throw x; refuser(400, 'Illisible'); } if (!d || typeof d !== 'object') refuser(400, 'Illisible'); }
    if (post) switch (p) {
      case '/api/compte': return this.creerCompte(q, ip, d);
      case '/api/connexion': return this.connexion(q, ip, d);
      case '/api/secours': return this.secourir(q, ip, d);
      case '/api/entrer/classe': { const { e, c } = this.classeDuCode(ip, d.code); return rendre({ classe: { id: c.id, nom: c.nom, design: c.design, code: c.code, eleves: c.eleves }, design: e.designs.find(x => x.id === c.design) || e.designs[0], acces: Object.fromEntries(c.eleves.filter(x => e.acces[x.id]).map(x => [x.id, { essais: e.acces[x.id].essais }])) }); }
      case '/api/entrer': return this.entrer(q, ip, d);
    }
    const m = p.match(/^\/api\/(prof|eleve)\/([a-z-]+)$/); if (!m) refuser(404, 'Absent');
    const [, genre, quoi] = m, s = this.session(q, genre); if (!s) refuser(401, 'Connecte-toi');
    if (genre === 'eleve' && !C.classeDe(this.etat(s.espace), s.sujet)) refuser(401, 'Connecte-toi');
    if (!post) { if (quoi === 'etat') return rendre(genre === 'prof' ? this.vueProf(s) : this.vueEleve(s.espace, s.sujet)); if (quoi === 'flux') return this.ouvrirFlux(s); if (quoi === 'export' && genre === 'prof') return this.exporter(s); refuser(404, 'Absent'); }
    if (quoi === 'poser') { if (d.qui && d.qui !== s.sujet) refuser(409, 'Autre compte'); return rendre({ version: this.poser(s, d.chemin, d.valeur, q.headers.get('x-client') || '') }); }
    if (quoi === 'sortir') { this.sql('DELETE FROM sessions WHERE jeton = ?', s.jeton); return rendre({}, 200, { 'set-cookie': this.temoin(q, genre, '', 0) }); }
    if (genre === 'eleve') { if (quoi === 'lier') this.lier(s, d.code); else if (quoi === 'delier') this.delier(s); else refuser(404, 'Absent'); return rendre({}); }
    if (quoi === 'image') return rendre({ image: this.rangerImage(s.espace, Buffer.from(String(d.data || ''), 'base64')) });
    if (quoi === 'invitation') { const v = lisible(20); this.nouvelleCle('invitation', s.espace, 7 * 1440, v); return rendre({ cle: v }); }
    if (quoi === 'cle-ia') { if (d.oter) { this.sql("DELETE FROM cles WHERE id = ? AND espace = ? AND genre = 'ia'", String(d.oter), s.espace); return rendre({}); } return rendre({ cle: this.nouvelleCle('ia', s.espace, 366 * 1440) }); }
    if (quoi === 'supprimer') return this.supprimer(q, s, d);
    refuser(404, 'Absent');
  }
  exporter(s) {
    const { acces, ...e } = this.etat(s.espace), images = Object.fromEntries(this.sql('SELECT nom, octets FROM images WHERE espace = ?', s.espace).map(i => [i.nom, Buffer.from(i.octets).toString('base64')]));
    return rendre({ date: new Date().toISOString(), ...e, fichiers: images }, 200, { 'content-disposition': 'attachment; filename="carnet-eps.json"' });
  }
  /** Le dernier prof d'un espace emporte tout ce qu'il contient. */
  async supprimer(q, s, { mdp }) {
    this.limiter(`suppr/${s.sujet}`, 5, 15); const p = this.sql('SELECT mdp FROM profs WHERE id = ?', s.sujet)[0]; if (!await verifier(String(mdp || '').slice(0, 200), p?.mdp)) refuser(403, 'Mot de passe faux');
    let seul; this.ensemble(() => {
      this.sql('DELETE FROM profs WHERE id = ?', s.sujet); this.sql('DELETE FROM sessions WHERE sujet = ?', s.sujet); seul = !this.sql('SELECT 1 FROM profs WHERE espace = ?', s.espace).length;
      if (seul) { for (const t of ['donnees', 'codes', 'acces', 'cles', 'images', 'sessions']) this.sql(`DELETE FROM ${t} WHERE espace = ?`, s.espace); this.sql('DELETE FROM espaces WHERE id = ?', s.espace); }
    });
    this.couper(f => f.sujet === s.sujet || (seul && f.espace === s.espace)); if (seul) this.etats.delete(s.espace); return rendre({}, 200, { 'set-cookie': this.temoin(q, 'prof', '', 0) });
  }
  async mcp(q, ip, url) {
    if (q.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
    const cle = (q.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), k = cle && this.cleValide('ia', cle);
    if (!k) { this.limiter(`mcp/${ip}`, 60, 10); return rendre({ error: 'Invalid key. The teacher creates one on the "IA" page.' }, 401, { 'www-authenticate': 'Bearer' }); }
    let m; try { m = JSON.parse(await this.corps(q, 1_000_000)); } catch (x) { if (x instanceof Refus) throw x; return rendre({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, 400); }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return rendre({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Send one message at a time' } }, 400);
    if (m.id === undefined) return new Response(null, { status: 202 });
    const contexte = { lire: () => this.etat(k.espace), modifier: fn => this.modifier(k.espace, fn), depot: () => `${url.origin}/api/depot/${this.nouvelleCle('depot', k.espace, 10)}` };
    try { return rendre({ jsonrpc: '2.0', id: m.id, result: repondre(m, contexte) }); } catch (x) { return rendre({ jsonrpc: '2.0', id: m.id, error: { code: Number.isInteger(x.code) ? x.code : -32603, message: x.message } }); }
  }
}
