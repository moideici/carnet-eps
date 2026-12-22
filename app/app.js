// Interface du carnet. Ouvert en fichier : données gardées dans le navigateur. Ouvert par le serveur : données partagées avec le MCP.
const C = CARNET;
const EN_LIGNE = location.protocol.startsWith('http');
const CLE = 'carnet-muscu-1', MOI = Math.random().toString(36).slice(2);
const $ = (s, d = document) => d.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const range = n => [...Array(n).keys()];
let E, U = { role: 'prof', etab: '', moi: '', filtre: 'classique', zone: '', q: '', onglet: 'carnets' };
let montre = {}, porte = {};
let chrono = { fin: 0, reste: 0, cle: '' };

/* ---------- données ---------- */
let sansMemoire = false;
const coffre = (() => { try { localStorage.setItem(CLE + '-essai', '1'); localStorage.removeItem(CLE + '-essai'); return localStorage; } catch { sansMemoire = true; const m = {}; return Object.defineProperties(m, { getItem: { value: k => m[k] ?? null }, setItem: { value: (k, v) => { m[k] = v; } }, removeItem: { value: k => { delete m[k]; } } }); } })();
const memoire = {
  lire: k => { try { return JSON.parse(coffre.getItem(k)); } catch { return null; } }, oter: k => coffre.removeItem(k),
  ecrire: (k, v) => { try { coffre.setItem(k, JSON.stringify(v)); return true; } catch { dire('Mémoire du navigateur pleine'); } },
};
/** L'élève connecté : propre à chaque onglet, et retrouvé à la prochaine ouverture. */
const session = {
  lire() { try { const t = JSON.parse(sessionStorage.getItem(CLE + '-moi')); if (t) return t; } catch { /* mémoire bloquée */ } return memoire.lire(CLE + '-moi'); },
  garder(moi, cle) { U.moi = moi; U.cle = cle; memoire.ecrire(CLE + '-moi', { moi, cle }); try { sessionStorage.setItem(CLE + '-moi', JSON.stringify({ moi, cle })); } catch { /* mémoire bloquée */ } },
};
/* Avec le serveur, chaque saisie attend dans le navigateur jusqu'à ce que le serveur l'ait reçue. Elle garde le nom de qui l'a faite. */
const FILE = CLE + '-envoi-';
const enAttente = () => Object.keys(coffre).filter(k => k.startsWith(FILE)).sort();
const genre = () => ['moi', 'ami', 'entrer'].includes(location.hash.split('/')[1]) ? 'eleve' : 'prof';
let numero = 0, recu = 0, envoi = null, horsLigne = false, relance, identite = null, charge = '', flux = null, fluxDe = '';
const bloques = new Set();
const envoyer = async () => {
  for (let k; (k = enAttente().find(x => !bloques.has(x)));) {
    const o = memoire.lire(k); let r = null;
    if (o) try { r = await fetch(`/api/${o.genre}/poser`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-client': o.client }, body: JSON.stringify({ chemin: o.chemin, valeur: o.valeur, qui: o.qui }) }); } catch { /* serveur absent */ }
    if (o && (!r || r.status >= 500 || r.status === 429)) { if (!horsLigne) { horsLigne = true; dire('Hors ligne : gardé ici'); } clearTimeout(relance); relance = setTimeout(vider, 2000); return; }
    // Quelqu'un d'autre est connecté : la saisie attend le retour de son auteur.
    if (o && [401, 409].includes(r.status)) { bloques.add(k); if (o.qui === identite) setTimeout(recharger); continue; }
    memoire.oter(k); if (o && !r.ok) { dire('Refusé'); setTimeout(recharger); }
  }
  if (horsLigne) { horsLigne = false; dire('Tout est envoyé'); }
};
/** Un seul onglet envoie à la fois, dans l'ordre des saisies. */
function vider() {
  return envoi ??= (navigator.locks ? navigator.locks.request(FILE, envoyer) : envoyer()).finally(() => { envoi = null; if (!horsLigne && enAttente().some(k => !bloques.has(k))) vider(); });
}
const api = async (chemin, corps) => {
  let r; try { r = await fetch('/api/' + chemin, { method: 'POST', headers: { 'content-type': 'application/json', 'x-client': MOI }, body: JSON.stringify(corps || {}) }); } catch { throw new Error('Hors ligne : réessaie'); }
  const v = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(v.erreur || 'Refusé'), { code: r.status }); return v;
};
async function charger() {
  for (;;) {
    const n = numero, m = recu, g = genre(); await vider(); const r = await fetch(`/api/${g}/etat`);
    if (r.status === 401) { if (g !== genre()) continue; E = C.squelette(); identite = null; charge = g; flux?.close(); fluxDe = ''; return; }
    if (!r.ok) throw new Error('Serveur absent');
    const e = await r.json(); if (n !== numero || m !== recu || g !== genre()) continue;
    identite = g === 'prof' ? e.compte.id : e.moi; if (g === 'eleve') U.moi = e.moi;
    for (const k of enAttente()) { const o = memoire.lire(k); if (o && o.qui === identite) try { C.poser(e, o.chemin, o.valeur); } catch { /* le serveur la refusera */ } }
    E = e; charge = g; ecouter(g); return;
  }
}
/** Les changements des autres arrivent en direct. */
function ecouter(g) {
  const id = `${g}/${identite}`; if (fluxDe === id && flux?.readyState !== 2) return;
  flux?.close(); fluxDe = id; const f = flux = new EventSource(`/api/${g}/flux`); let deja = false;
  f.onopen = () => { if (deja) { vider(); recharger(); } deja = true; };
  f.onerror = () => { if (f.readyState === 2) setTimeout(() => { if (f === flux) recharger(); }, 3000); };
  f.onmessage = x => {
    const m = JSON.parse(x.data); recu++; if (m.dehors) { f.close(); fluxDe = ''; return recharger(); } if (m.client === MOI) return;
    if (!m.chemin || enAttente().length) return recharger(); C.poser(E, m.chemin, m.valeur); if (!occupe()) dessiner();
  };
}
/** Après une connexion : tout relire, et renvoyer ce qui attendait. */
const entre = hash => { bloques.clear(); charge = ''; U.j = {}; porte = {}; try { navigator.storage?.persist?.().catch(() => {}); } catch { /* refusé par le navigateur */ } if (location.hash === hash) dessiner(); else location.hash = hash; };
const occupe = () => { const a = document.activeElement; return a?.isContentEditable || a?.matches('input:not([type=color]),textarea'); };
async function recharger() { try { await charger(); } catch { return; } if (!occupe()) dessiner(); }
function poser(chemin, valeur, redessiner = true) {
  if (U.role === 'ami') {
    const b = C.binomeDe(E, U.moi);
    if (!b) { dire('Binôme délié'); return dessiner(); }
    ecrire(chemin, valeur);
    const c = E.carnets[chemin[1]];
    if (chemin[0] === 'carnets' && chemin[1].startsWith(b + '/') && c && !(c.coachId === U.moi && C.coachValide(E, c))) { ecrire(['carnets', chemin[1], 'coach'], eleveDe(U.moi).prenom); ecrire(['carnets', chemin[1], 'coachId'], U.moi); dire('Coach validé'); }
  } else ecrire(chemin, valeur);
  if (redessiner) dessiner();
}
function ecrire(chemin, valeur) {
  C.poser(E, chemin, valeur);
  if (EN_LIGNE) { memoire.ecrire(`${FILE}${Date.now()}-${String(numero++).padStart(6, '0')}-${MOI}`, { chemin, valeur: valeur ?? null, client: MOI, qui: identite, genre: genre() }); vider(); }
  else memoire.ecrire(CLE, E);
}
const retenirU = () => { const { moi, cle, ...u } = U; memoire.ecrire(CLE + '-ui', { ...u, chrono, montre, hash: location.hash }); };
function dire(t) { const d = $('#dit'); d.textContent = t; d.classList.add('la'); clearTimeout(dire.t); dire.t = setTimeout(() => d.classList.remove('la'), 2200); }

/* ---------- briques ---------- */
const TR = {
  classes: '<path d="M4 20c0-3 2-5 5-5s5 2 5 5M9 11a3 3 0 100-6 3 3 0 000 6zM16 11a2.500 2.500 0 100-5M17 15c2 .4 3.500 2 3.500 5"/>', seances: '<path d="M6 5h12v16H6zM9 3h6v4H9zM9 12h6M9 16h6"/>', muscu: '<path d="M2 12h3M19 12h3M5 8v8M8 5v14M16 5v14M19 8v8M8 12h8"/>', sports: '<path d="M8 4h8v6a4 4 0 01-8 0zM8 6H4c0 3 1.500 5 4 5M16 6h4c0 3-1.500 5-4 5M12 14v5M8 20h8"/>', records: '<path d="M8 4h8v6a4 4 0 01-8 0zM8 6H4c0 3 1.500 5 4 5M16 6h4c0 3-1.500 5-4 5M12 14v5M8 20h8"/>',
  exos: '<path d="M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v5H4zM13 14h7v5h-7z"/>', cours: '<path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/>',
  ia: '<path d="M8 3v5M16 3v5M5 8h14v4a7 7 0 01-14 0zM12 19v3"/>', designs: '<path d="M4 20l1-4L16 5l3 3L8 19zM13 8l3 3"/>', plus: '<path d="M12 5v14M5 12h14"/>', retour: '<path d="M14 6l-6 6 6 6"/>', ok: '<path d="M5 12l5 5 9-10"/>',
  suppr: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', copie: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>', regler: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4"/>', c0: '<path d="M12 6a2 2 0 100-4 2 2 0 000 4zM12 8v7M8 10h8M12 15l-3 7M12 15l3 7"/>', c1: '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>', c2: '<path d="M8 21h8L14 4h-4zM12 16l6-10"/>', c3: '<path d="M3 9h11a3 3 0 10-3-3M3 14h15a3 3 0 11-3 3M3 19h6"/>', c4: '<path d="M12 3v18M8 7L3 17h5zM16 7l5 10h-5z"/>', permis: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4"/>', note: '<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>',
  image: '<path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 5M15.500 8.500h.01"/>', de: '<path d="M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01"/>',
  sortir: '<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>', cle: '<path d="M8 11a4 4 0 100 8 4 4 0 000-8zM11 12l9-9M16 7l3 3"/>',
  circuit: '<path d="M4 12a8 8 0 0114-5l2 2M20 4v5h-5M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5"/>',
  course: '<path d="M12 7a7 7 0 100 14 7 7 0 000-14zM12 14v-4M9 3h6M12 3v4M18 6l2 2"/>', demifond: '<path d="M8 5h8a7 7 0 010 14H8A7 7 0 018 5zM8 9.500h8a2.500 2.500 0 010 5H8a2.500 2.500 0 010-5z"/>',
  saut: '<path d="M3 15C5 4 14 4 17 13M13 11l4 3 3-5M3 20h18"/>', lancer: '<path d="M3 21L20 4M14 4h6v6M3 12a9 9 0 017-8"/>',
  natation: '<path d="M18 6.500a2 2 0 100 4 2 2 0 000-4zM4 13l6-7 5 6M2 16c2 0 2 1.500 5 1.500S9.500 16 12 16s2.500 1.500 5 1.500S20 16 22 16M2 21c2 0 2-1.500 5-1.500S9.500 21 12 21s2.500-1.500 5-1.500S20 21 22 21"/>',
  raquette: '<path d="M14.500 3a6 6 0 100 12 6 6 0 000-12zM10 13.500L4 20M12 5.500l6 6M10 8.500l5 5M17 5.500l-6 6M19 8.500l-5 5"/>', collectif: '<path d="M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3v18M6 5.500c3.500 4 3.500 9 0 13M18 5.500c-3.500 4-3.500 9 0 13"/>',
  escalade: '<path d="M2 20l8-13 4 6 2-3 6 10zM10 7V2l4 1.500L10 5"/>', gym: '<path d="M8 2v9M16 2v9M8 11a4 4 0 100 8 4 4 0 000-8zM16 11a4 4 0 100 8 4 4 0 000-8z"/>', autre: '<path d="M5 21V4h14l-3 4 3 4H5"/>',
  eleve: '<path d="M12 12a4 4 0 100-8 4 4 0 000 8zM5 21c0-4 3-6 7-6s7 2 7 6"/>', lire: '<path d="M8 5l11 7-11 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>', zero: '<path d="M4 12a8 8 0 108-8H8M8 1L5 4l3 3"/>', edit: '<path d="M4 20l1-4L16 5l3 3L8 19z"/>',
};
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${TR[n]}</svg>`;
/** Attributs d'une action : act('nom', a, b) */
const act = (n, ...a) => `data-a="${n}" data-v="${esc(JSON.stringify(a))}"`;
const seg = (nom, options, valeur, classe = '') => `<div class="seg ${classe}">${options.map(([v, t]) => `<button ${act(nom, v)} aria-pressed="${v === valeur}">${esc(t)}</button>`).join('')}</div>`;
const opts = (l, v, vide) => (vide != null ? `<option value="">${esc(vide)}</option>` : '') + l.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(a)}"${String(a) === String(v) ? ' selected' : ''}>${esc(b)}</option>`; }).join('');
const champ = (t, dans) => `<label class="champ">${esc(t)}${dans}</label>`;
/** Champ relié à un chemin de l'état. type : texte, nombre */
const saisie = (chemin, v, type = 'texte', plus = '') => `<input ${type === 'nombre' ? 'type="number" inputmode="numeric"' : ''} data-p="${esc(JSON.stringify(chemin))}" data-t="${type}" value="${esc(v)}" ${plus}>`;
const liste = (chemin, l, v, vide, type = 'texte') => `<select data-p="${esc(JSON.stringify(chemin))}" data-t="${type}">${opts(l, v, vide)}</select>`;
const inter = (chemin, v, t) => `<button class="inter" role="switch" aria-checked="${!!v}" ${act('poser', chemin, !v)}>${esc(t)}<i></i></button>`;
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const resteChrono = () => chrono.fin ? Math.max(0, Math.ceil((chrono.fin - Date.now()) / 1000)) : chrono.reste;
/** Image fournie (img/), ajoutée sur le serveur (perso/) ou gardée dans le navigateur. */
const srcImg = r => !r.startsWith('u-') ? `img/${r}.webp` : typeof E.images[r] === 'string' ? E.images[r] : `perso/${r}`;
const vig = x => x?.img ? `<img class="vig" src="${esc(srcImg(x.img))}" alt="" loading="lazy">` : `<span class="vig">${ic('muscu')}</span>`;
const coulTheme = t => `--c:var(--${t})`;
const exoDe = i => E.exercices.find(x => x.id === i);
const seanceDe = i => E.seances.find(s => s.id === i);
const eleveDe = i => C.classeDe(E, i)?.eleves.find(x => x.id === i);
const nomExo = x => exoDe(x?.exo)?.nom || x?.nom || '';
const titre = s => s.titre || 'Sans titre';
const min = s => s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ''}`;
/** Une barre : `faits` disques posés sur `n`, du centre vers l'extérieur. */
function barre(faits, n, style = '') {
  const v = U.role === 'prof' && !vueDesign ? 'barre' : C.choixDe(designEleve(U.moi), 'progression'), pc = Math.round(faits / Math.max(1, n) * 100);
  if (v !== 'haltere') return `<div class="barre p-${v}" style="${style};--n:${pc}%" role="img" aria-label="${faits} sur ${n}">${v === 'points' ? range(n).map(i => `<i class="${i < faits ? 'on' : ''}"></i>`).join('') : v === 'anneau' ? `<b class="num">${pc}<small>%</small></b>` : ''}</div>`;
  n = Math.max(2, n); const g = Math.ceil(n / 2), d = n - g, h = i => 40 - i * Math.min(4, 24 / Math.max(g, 1));
  const disque = (rang, i) => `<i class="${rang < faits ? 'on' : ''}" style="height:${h(i)}px"></i>`;
  return `<div class="barre" style="${style}" role="img" aria-label="${faits} sur ${n}">${range(g).map(i => disque(i * 2, i)).reverse().join('')}<u></u>${range(d).map(i => disque(i * 2 + 1, i)).join('')}</div>`;
}
const disques = (s, c) => { const n = s.type === 'sport' ? s.epreuves.reduce((t, x) => t + x.essais, 0) : s.type === 'classique' ? (c?.series || s.series) * 3 : (s.niveaux[c?.niveau ?? 0] || s.niveaux[0]).tours; return [Math.round(C.avancement(s, c) * n), n]; };
/** La couleur du thème n'apparaît que dans la séance : dans les listes, tous les sports ont la même. */
const coulSeance = (s, c) => s.type === 'classique' ? coulTheme(c?.theme || s.theme) : '--c:var(--p)';
/** Design essayé dans l'éditeur, le temps de dessiner l'aperçu. */
let vueDesign = null, atelier = null;
const designEleve = id => vueDesign || designDe(C.classeDe(E, id));
const module = (id, k) => C.moduleDe(designEleve(id), k);
const classesDesign = d => `motif-${d.motif}${sombre(d)}${d.image ? ' a-image' : ''}${C.moduleDe(d, 'images') ? '' : ' sans-images'} ${Object.keys(C.OPTIONS).map(k => `v-${k}-${C.choixDe(d, k)}`).join(' ')}`;
const designDe = classe => E.designs.find(d => d.id === classe?.design) || E.designs[0];
const styleDesign = d => { const k = d.couleurs; return `--p:${k.principale};--c:${k.principale};--sp:${C.surCouleur(k.principale)};--f:${k.fond};--s:${k.surface};--t:${k.texte};--a:${k.accent};--r:${d.rayon}px;--l:${d.largeur}%;--doux:color-mix(in srgb,var(--t) 68%,var(--s));--trait:color-mix(in srgb,var(--t) 16%,var(--s));--creux:color-mix(in srgb,var(--t) 6%,var(--s));--teinte:color-mix(in srgb,var(--p) 12%,var(--s))${d.image ? `;--cov:url("${srcImg(d.image)}")` : ''}`; };
const sombre = d => C.contraste(d.couleurs.surface, '#FFFFFF') > 4.5 ? ' nuit' : '';
const apercu = d => `<div class="ap ${classesDesign(d)}" style="${esc(styleDesign(d))}"><div class="h gros">${esc(d.nom)}</div><div class="c">${barre(5, 8)}<div class="pan"><span class="v ok" style="width:44px">${ic('ok')}</span><b>Série 3</b><span class="b plein pousse">72 kg</span></div></div></div>`;

/* ---------- morceaux ---------- */
const jeu = cle => (U.j ??= {})[cle] ??= {};
const pas = (chemin, v, mi, ma, st, t, u = '') => { const f = n => Math.min(ma, Math.max(mi, Math.round(n * 100) / 100)), k = esc(JSON.stringify(chemin)); return `<div class="pas"><span>${t}</span><div><button data-k="${k}-" aria-label="${t}, moins" ${act('poser', chemin, f(v - st))}>−</button><b class="num">${String(v).replace('.', ',')}<small>${u}</small></b><button data-k="${k}+" aria-label="${t}, plus" ${act('poser', chemin, f(v + st))}>+</button></div></div>`; };
const image = (x, c = '') => `<span class="im ${c}">${x?.img ? `<img src="${esc(srcImg(x.img))}" alt="" loading="lazy">` : ic('muscu')}</span>`;
/** Couleur et nom courts d'une séance. */
const iconeDe = k => k === 'muscu' ? k : C.sportsDe(E)[k]?.icone || (Object.hasOwn(C.SPORTS, k) ? k : 'autre');
const picto = s => `<span class="picto">${ic(iconeDe(C.sportDe(s)))}</span>`;
const couverture = s => `<div class="couv">${image(s)}</div>`;
const nomSport = k => C.tousSports(E)[k]?.nom || 'Sport';
/** Les sports d'une classe : ceux qui ont une séance publiée. */
const sportsClasse = classe => Object.keys(C.tousSports(E)).filter(k => C.seancesDe(E, classe.id).some(s => C.sportDe(s) === k));
const aMuscu = classe => sportsClasse(classe).includes('muscu');
const sportChoisi = c => { const l = sportsClasse(c); return l.includes(U.sportC) ? U.sportC : l[0]; };
const rangSports = (l, k, f) => l.length ? `<div class="rsports defile">${l.map(x => `<button aria-pressed="${x === k}" ${f(x)}>${ic(iconeDe(x))}<b>${esc(nomSport(x))}</b></button>`).join('')}</div>` : '';
const tuileSport = (k, href, texte, part) => `<a class="tsport" href="${href}">${ic(iconeDe(k))}<b>${esc(nomSport(k))}</b><span class="num">${texte}</span>${part == null ? '' : `<i style="--v:${part}%"></i>`}</a>`;
/** Résultat court d'un élève, montré dans les listes. */
const court = (s, c) => !c ? '' : s.type === 'sport' ? C.resultat(s.epreuves[0], c) : s.type === 'circuit' ? C.pointsCircuit(s, c).total + ' pts' : '';
const famille = s => s.type === 'sport' ? esc(s.epreuves[0]?.nom || 'Épreuve') + (s.epreuves.length > 1 ? ` + ${s.epreuves.length - 1}` : '') : s.type === 'classique' ? C.THEMES[s.theme].nom : C.FORMATS[s.format].nom;
const exosDe = s => s.type === 'sport' ? [] : (s.type === 'classique' ? s.ateliers : s.niveaux[0].exos).map(a => exoDe(a.exo)).filter(Boolean);
const reglage = (s, c) => { const theme = c.theme || s.theme; return { ...C.THEMES[theme].defaut, ...(theme === s.theme ? { series: s.series, reps: s.reps, charge: s.charge, repos: s.repos } : {}), ...Object.fromEntries(['series', 'reps', 'charge', 'repos'].filter(k => c[k] != null).map(k => [k, c[k]])), theme }; };
const serieFaite = (a, k) => (a?.series?.[k] || []).filter(x => x != null).length === 5;
const TONS = ['#F5988F', '#FFB877', '#FFDB70', '#A9DDB0', '#7FD0A0'];
const ton = (i, n) => TONS[n === 5 ? i : [0, 1, 2, 4][i]];
const question = (t, mots, f, couleurs = true) => `<div class="question"><h2>${t}</h2>${mots.map((m, i) => `<button ${couleurs ? `style="--k:${ton(i, mots.length)}"` : ''} ${f(i)}>${m}</button>`).join('')}</div>`;
const fait = (s, c) => { const [a, n] = disques(s, c); return a >= n; };

/* ---------- pages prof ---------- */
const NAV = [['classes', 'Classes'], ['sports', 'Sports'], ['designs', 'Designs'], ['ia', 'IA']];
function coque(page, dedans) {
  const attente = E.seances.filter(s => s.auteur === 'ia' && s.etat === 'brouillon').length;
  return `<header class="haut"><select aria-label="Établissement" data-u="etab">${opts([...E.etablissements.map(x => [x.id, x.nom]), ['+', '+ Établissement']], U.etab)}</select>
  <nav>${NAV.map(([k, t]) => `<a href="#/${k}" class="${page === k ? 'ici' : ''}">${ic(k)}<span>${t}</span>${k === 'ia' && attente ? `<b>${attente}</b>` : ''}</a>`).join('')}</nav>
  ${EN_LIGNE ? `<a aria-label="Compte" class="versEleve compte ${page === 'compte' ? 'ici' : ''}" href="#/compte">${ic('cle')}<span>Compte</span></a>` : ''}<a class="versEleve" href="#/entrer">${ic('eleve')}<span>Vue élève</span></a></header><main>${dedans}</main>`;
}
const tete = (t, droite = '', retour = '') => `<div class="tete">${retour ? `<a class="retour" href="${retour}" aria-label="Retour">${ic('retour')}</a>` : ''}<h1>${t}</h1>${droite}</div>`;
const vide = t => `<div class="vide">${t}</div>`;

/** Les élèves dans l'ordre choisi par le prof. */
const ranges = (l, s) => {
  const t = C.choixProf(E, 'tri'), k = e => E.carnets[`${e.id}/${s.id}`], r = e => C.rang(s, k(e)) ?? -Infinity;
  return t === 'nom' ? [...l].sort((a, b) => a.prenom.localeCompare(b.prenom, 'fr')) : t === 'retard' ? [...l].sort((a, b) => C.avancement(s, k(a)) - C.avancement(s, k(b))) : t === 'resultat' ? [...l].sort((a, b) => (r(b) > r(a)) - (r(b) < r(a)) || !!k(b) - !!k(a)) : l;
};
/** Un vrai écran d'élève, dessiné avec le design essayé. */
function ecranEleve(d, quoi) {
  const c = E.classes.find(c => c.design === d.id && c.eleves.length && C.seancesDe(E, c.id).length) || E.classes.find(c => c.eleves.length && C.seancesDe(E, c.id).length), avantU = { moi: U.moi, role: U.role };
  if (!c) return apercu(d);
  const l = C.seancesDe(E, c.id), k = (e, s) => E.carnets[`${e.id}/${s.id}`];
  try {
    vueDesign = d; U.role = 'eleve'; U.moi = c.eleves[0].id; let dedans = moi('');
    if (quoi === 'sport') { const n = x => l.filter(s => C.sportDe(s) === x), un = sportsClasse(c).sort((a, b) => Math.min(3, n(b).length) - Math.min(3, n(a).length))[0]; dedans = moi('sport', un); }
    if (quoi === 'seance') { const s = l.find(s => s.type === 'sport' && !fait(s, k(c.eleves[0], s))) || l.find(s => !fait(s, k(c.eleves[0], s))) || l[0]; dedans = moi('carnet', s.id); }
    if (quoi === 'resultat') { const autres = l.filter(s => s.type === 'sport' && c.eleves.some(e => k(e, s))), p = (autres.length ? autres : l).flatMap(s => c.eleves.map(e => [e, s])).sort((a, b) => C.avancement(b[1], k(...b)) - C.avancement(a[1], k(...a)))[0]; if (k(...p)) dedans = telephone('', recap(p[0].id, p[1], k(...p)), titre(p[1]), '#/moi'); }
    return `<div class="ecran ${classesDesign(d)}" style="${esc(styleDesign(d))}" inert>${dedans}</div>`;
  } finally { vueDesign = null; Object.assign(U, avantU); }
}
const partsMuscu = ici => seg('aller', [['#/sport/muscu', 'Séances'], ['#/exos', 'Exercices'], ['#/cours', 'Cours']], ici);
const P = {
  design(id) {
    if (atelier?.id !== id) { const d = E.designs.find(x => x.id === id); atelier = JSON.parse(JSON.stringify(d || { ...E.designs[0], id, nom: 'Nouveau', auteur: 'prof' })); }
    const d = atelier, o = U.reglage || 'couleurs', er = C.validerDesign(d)[0] || '';
    const choix = k => `<div class="option"><h3>${C.OPTIONS[k][0]}</h3><div class="choix">${Object.entries(C.OPTIONS[k][1]).map(([v, t]) => `<button class="${k === 'police' ? 'v-police-' + v : ''}" aria-pressed="${C.choixDe(d, k) === v}" ${act('regler', k, v)}>${t}</button>`).join('')}</div></div>`;
    const glisse = (k, t, a, b) => `<label class="option"><h3>${t}</h3><input type="range" data-atelier="${k}" min="${a}" max="${b}" value="${d[k]}"></label>`;
    const corps = o === 'couleurs' ? `<div class="palettes">${C.PALETTES.map((p, i) => `<button aria-label="Palette ${i + 1}" aria-pressed="${Object.keys(p).every(k => p[k].toLowerCase() === d.couleurs[k].toLowerCase())}" ${act('regler', 'couleurs', p)} style="background:${p.fond}"><i style="background:${p.principale}"></i><i style="background:${p.surface}"></i><i style="background:${p.texte}"></i><i style="background:${p.accent}"></i></button>`).join('')}</div>
        <div class="coul">${[['principale', 'Principale'], ['accent', 'Accent'], ['fond', 'Fond'], ['surface', 'Surface'], ['texte', 'Texte']].map(([k, t]) => `<label>${t}<input type="color" data-atelier="couleurs.${k}" value="${d.couleurs[k]}"></label>`).join('')}</div>
        <div class="option"><h3>Motif</h3><div class="motifs">${C.MOTIFS.map(m => `<button class="ap motif-${m}" aria-label="Motif ${m}" aria-pressed="${d.motif === m}" ${act('regler', 'motif', m)}><span class="h"></span></button>`).join('')}</div></div><button class="b" ${act('image', ['design'])}>${ic('image')}Image d'en-tête</button>`
      : o === 'texte' ? choix('police') + choix('casse') + choix('taille') + (C.choixDe(d, 'police') === 'archivo' ? glisse('largeur', 'Largeur des titres', 75, 125) : '')
      : o === 'pages' ? ['accueil', 'menu', 'entete', 'progression', 'series', 'densite'].map(choix).join('') : o === 'formes' ? glisse('rayon', 'Arrondi', 0, 24) + choix('cartes') + choix('boutons')
      : [['Tous les sports', k => !C.MODULES_MUSCU.includes(k)], ['Musculation', k => C.MODULES_MUSCU.includes(k)]].map(([t, f]) => `<div class="option"><h3>${t}</h3><div>${Object.entries(C.MODULES).filter(([k]) => f(k)).map(([k, n]) => `<button class="inter" role="switch" aria-checked="${C.moduleDe(d, k)}" ${act('module', k)}>${n}<i></i></button>`).join('')}</div></div>`).join('');
    return coque('designs', `<div class="tete"><a class="retour" href="#/designs" aria-label="Retour">${ic('retour')}</a><input class="titre gros" aria-label="Nom" maxlength="40" data-atelier="nom" value="${esc(d.nom)}"><button class="b" ${act('hasard')}>${ic('de')}Au hasard</button>${E.designs.some(x => x.id === id) && E.designs.length > 1 ? `<button class="b rond danger" aria-label="Supprimer le design" ${act('oterDesign', id)}>${ic('suppr')}</button>` : ''}<button class="b plein" data-garder ${er ? 'disabled' : ''} ${act('garder')}>Enregistrer</button></div>
      <div class="atelierd"><div>${seg('reglage', [['couleurs', 'Couleurs'], ['texte', 'Texte'], ['pages', 'Pages'], ['formes', 'Formes'], ['contenu', 'Contenu']], o)}<p class="avis" data-er>${esc(er)}</p><div class="options">${corps}</div></div>
      <div class="cote">${seg('voirEcran', [['accueil', 'Accueil'], ['sport', 'Sport'], ['seance', 'Séance'], ['resultat', 'Résultat']], U.ecran || 'accueil', 'large')}<div data-ecran>${ecranEleve(d, U.ecran)}</div></div></div>`);
  },
  classes() {
    const et = E.etablissements.find(x => x.id === U.etab), l = E.classes.filter(c => c.etab === U.etab);
    return coque('classes', tete(esc(et.nom), `${seg('ecran', Object.entries(C.PROF.classes).map(([k, t]) => [`classes:${k}`, t]), `classes:${C.choixProf(E, 'classes')}`)}<button class="b rond" aria-label="Modifier l'établissement" ${act('etab', et.id)}>${ic('edit')}</button><button class="b plein" ${act('classe')}>${ic('plus')}Classe</button>`) + (l.length ? `<div class="classes ${C.choixProf(E, 'classes')}">${l.map(c => {
      const d = designDe(c);
      return `<a class="classe" href="#/classe/${c.id}" style="background:${d.couleurs.principale};color:${C.surCouleur(d.couleurs.principale)}"><b class="gros">${esc(c.nom)}</b><span>${c.eleves.length} élèves</span><div class="ics">${sportsClasse(c).map(k => `<span title="${esc(nomSport(k))}">${ic(iconeDe(k))}</span>`).join('')}</div></a>`;
    }).join('')}</div>` : vide('Aucune classe')));
  },
  classe(id) {
    const c = E.classes.find(x => x.id === id); if (!c) return P.classes();
    if (!c.code) ecrire(['classes', id, 'code'], C.nouveauCodeClasse(E));
    const sport = sportChoisi(c), ss = C.seancesDe(E, id).filter(s => C.sportDe(s) === sport), parts = sport === 'muscu' ? [['carnets', 'Séances'], ['permis', 'Permis'], ['notes', 'Notes']] : [['carnets', 'Séances'], ['records', 'Records']], o = parts.some(p => p[0] === U.onglet) ? U.onglet : 'carnets', k = (e, s) => E.carnets[`${e.id}/${s.id}`];
    const tuile = (e, vers, v, plein, txt, coul) => `<a class="el ${plein ? 'plein' : ''}" href="${vers}" style="--v:${v}%;${coul}"><b>${esc(e.prenom)}</b><span class="num">${txt}</span></a>`;
    let t = '';
    if (!c.eleves.length) t = vide('Aucun élève');
    else if (o === 'carnets') {
      const s = ss.find(x => x.id === U.seance) || ss.find(x => c.eleves.some(e => !fait(x, k(e, x)))) || ss[0];
      t = !s ? vide('Aucune séance') : `<div class="ruban">${ss.map(x => `<button aria-pressed="${x === s}" style="--c:var(--p)" ${act('voirSeance', x.id)}><small>${famille(x)}</small><b>${esc(titre(x))}</b></button>`).join('')}</div>
      <div class="bilan" style="--c:var(--p)"><b class="gros num">${c.eleves.filter(e => fait(s, k(e, s))).length}<small>/${c.eleves.length}</small></b><span>ont fini</span><div class="vues"><select class="nu" aria-label="Trier" data-p="[&quot;prof&quot;,&quot;tri&quot;]" data-t="texte">${opts(Object.entries(C.PROF.tri), C.choixProf(E, 'tri'))}</select>${seg('ecran', Object.entries(C.PROF.eleves).map(([x, t]) => [`eleves:${x}`, t]), `eleves:${C.choixProf(E, 'eleves')}`)}</div></div>
      ${C.choixProf(E, 'eleves') === 'tableau' ? `<div class="tablo defile"><table><thead><tr><th></th>${ss.map(x => `<th class="${x === s ? 'ici' : ''}" style="--c:var(--p)">${esc(titre(x))}</th>`).join('')}</tr></thead><tbody>${ranges(c.eleves, s).map(e => `<tr><th><a href="#/eleve/${e.id}">${esc(e.prenom)}</a></th>${ss.map(x => { const y = k(e, x), v = Math.round(C.avancement(x, y) * 100); return `<td style="--c:var(--p);--v:${v}%" class="num ${v >= 100 ? 'plein' : ''}"><a href="#/carnet/${e.id}/${x.id}" aria-label="${esc(e.prenom)}, ${esc(titre(x))}">${court(x, y) || (v ? v + ' %' : '·')}</a></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>` : ''}<div class="eleves ${C.choixProf(E, 'eleves')}">${C.choixProf(E, 'eleves') === 'tableau' ? '' : ranges(c.eleves, s).map(e => { const x = k(e, s), v = Math.round(C.avancement(s, x) * 100); return tuile(e, `#/carnet/${e.id}/${s.id}`, v, v >= 100, court(s, x) ? court(s, x) : v >= 100 ? ic('ok') : v ? v + ' %' : '', '--c:var(--p)'); }).join('')}</div>`;
    } else if (o === 'records') { const l = c.eleves.map(e => [e, C.records(E, id, e.id, sport)]); t = `<div class="tablo defile"><table><thead><tr><th></th>${l[0][1].map(r => `<th>${esc(r.nom)}</th>`).join('')}</tr></thead><tbody>${l.map(([e, r]) => `<tr><th><a href="#/eleve/${e.id}/records">${esc(e.prenom)}</a></th>${r.map(x => `<td class="num" style="--v:0%"><span>${x.texte || '·'}</span></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    } else if (o === 'permis') t = `<div class="eleves">${c.eleves.map(e => { const l = Object.values(E.permis[e.id] || {}), n = l.filter(C.permisValide).length; return tuile(e, `#/eleve/${e.id}/permis`, l.length ? n / l.length * 100 : 0, l.length && n === l.length, l.length ? `${n}/${l.length}` : '', '--c:var(--ok)'); }).join('')}</div>`;
    else t = `<div class="eleves">${c.eleves.map(e => { const l = ['classique', 'circuit'].map(m => C.note(E, e.id, m)), n = l.reduce((a, b) => a + b.remplies, 0), tot = l[0].lignes + l[1].lignes; return tuile(e, `#/eleve/${e.id}/note`, n / tot * 100, n === tot, l.filter(x => x.remplies === x.lignes).map(x => x.sur20 + '/20').join(' · ') || (n ? 'en cours' : ''), '--c:var(--p)'); }).join('')}</div>`;
    return coque('classes', tete(esc(c.nom), `<button class="b codeclasse num" aria-label="Code classe" ${act('codeClasse', id)}>${ic('cle')}${c.code}</button><button class="b plein" ${act('nouvelle', id)}>${ic('plus')}Séance</button><button class="b rond" aria-label="Ajouter des élèves" ${act('eleves', id)}>${ic('eleve')}</button><button class="b rond" aria-label="Modifier la classe" ${act('classe', id)}>${ic('edit')}</button>`, '#/classes') + (c.eleves.length && sport ? `${rangSports(sportsClasse(c), sport, x => act('sportClasse', x))}<div class="ligne">${seg('onglet', parts, o)}</div>` : '') + t);
  },
  eleve(id, onglet = 'seances', exo) {
    const x = eleveDe(id), c = C.classeDe(E, id); if (!x) return P.classes();
    const vu = ['permis', 'note'].includes(onglet) && aMuscu(c) ? 'muscu' : sportChoisi(c), parts = vu === 'muscu' ? [['', 'Séances'], ['/permis', 'Permis'], ['/note', 'Notes']] : [['', 'Séances'], ['/records', 'Records']]; if (!parts.some(p => p[0] === '/' + onglet)) onglet = 'seances';
    if (exo && exoDe(exo) && onglet === 'permis') return coque('classes', tete(esc(x.prenom), '', `#/eleve/${id}/permis`) + `<div class="col">${unPermis(id, exo)}</div>`);
    return coque('classes', tete(esc(x.prenom), `${E.acces[id] ? `<button class="b" ${act('oublier', id)}>${ic('cle')}Code oublié</button>` : ''}<button class="b rond danger" aria-label="Retirer l'élève" ${act('retirer', c.id, id)}>${ic('suppr')}</button>`, `#/classe/${c.id}`) + (vu ? `${rangSports(sportsClasse(c), vu, k => act('sportEleve', id, k))}<div class="ligne">${seg('aller', parts.map(([k, t]) => [`#/eleve/${id}${k}`, t]), `#/eleve/${id}${onglet === 'seances' ? '' : '/' + onglet}`)}</div>` : '') + (onglet === 'permis' ? permis(id, `#/eleve/${id}/permis/`) : `<div class="col">${onglet === 'note' ? evaluation(id, true) : onglet === 'records' ? mesRecords(id, vu) : seancesEleve(id, `#/carnet/${id}/`, vu)}</div>`));
  },
  carnet(id, sid) {
    const x = eleveDe(id), s = seanceDe(sid); if (!x || !s) return P.classes();
    const cle = `${id}/${sid}`, c = E.carnets[cle], saisir = !c || jeu(cle).saisie;
    return coque('classes', tete(esc(x.prenom), c ? `<button class="b" ${act('jeu', cle, { saisie: !saisir })}>${ic(saisir ? 'ok' : 'edit')}${saisir ? 'Résumé' : 'Remplir'}</button>` : '', `#/classe/${C.classeDe(E, id).id}`) + `<div class="col">${saisir ? joueur(id, s) : recap(id, s, c)}</div>`);
  },
  sports() { return coque('sports', tete('Sports', `<button class="b plein" ${act('unSport')}>${ic('plus')}Sport</button>`) + `<div class="tsports">${Object.keys(C.tousSports(E)).map(k => { const n = E.seances.filter(s => C.sportDe(s) === k).length; return tuileSport(k, `#/sport/${k}`, n ? `${n} séance${n > 1 ? 's' : ''}` : ''); }).join('')}</div>`); },
  seances() { return P.sports(); },
  sport(k) {
    if (!Object.hasOwn(C.tousSports(E), k)) return P.sports();
    const l = E.seances.filter(s => C.sportDe(s) === k).sort((a, b) => (a.etat === 'publiee') - (b.etat === 'publiee'));
    return coque('sports', tete(esc(nomSport(k)), `${k === 'muscu' ? partsMuscu('#/sport/muscu') : ''}${E.sports[k] ? `<button class="b rond danger" aria-label="Retirer le sport" ${act('oterSport', k)}>${ic('suppr')}</button>` : ''}<button class="b plein" ${act('creerDans', k)}>${ic('plus')}Séance</button>`, '#/sports') + (l.length ? `<div class="cartes">${l.map(s => { const x = exosDe(s).slice(0, 3); return `<a class="seance" href="#/seance/${s.id}" style="--c:var(--p)"><div class="mos">${s.img ? couverture(s) : s.type === 'sport' ? picto(s) : x.length ? x.map(y => image(y)).join('') : `<span class="libre">${ic('eleve')}Au choix</span>`}</div><div class="bas"><small>${famille(s)}${s.etat === 'brouillon' ? ` · Brouillon${s.auteur === 'ia' ? ' IA' : ''}` : ''}</small><b class="gros">${esc(titre(s))}</b></div></a>`; }).join('')}</div>` : vide('Aucune séance')));
  },
  seance(id) {
    const s = seanceDe(id); if (!s) return P.sports();
    const v = C.validerSeance(E, s), p = (...k) => ['seances', id, ...k];
    const haut = `<div class="tete"><a class="retour" href="#/sport/${C.sportDe(s)}" aria-label="Retour">${ic('retour')}</a><input class="titre gros" aria-label="Titre" placeholder="Titre" maxlength="80" data-p="${esc(JSON.stringify(p('titre')))}" data-t="texte" value="${esc(s.titre)}"><button class="b rond" aria-label="Image de la séance" ${act('image', ['seances', id])}>${ic('image')}</button><button class="b rond" aria-label="Dupliquer" ${act('dupliquer', id)}>${ic('copie')}</button><button class="b rond danger" aria-label="Supprimer la séance" ${act('supprimer', id)}>${ic('suppr')}</button><button class="b ${s.etat === 'publiee' ? '' : 'plein'}" ${act('publier', id)}>${s.etat === 'publiee' ? 'Dépublier' : 'Publier'}</button></div>
      <div class="rang ligne"><div class="choix">${E.classes.map(c => `<button aria-pressed="${s.classes.includes(c.id)}" ${act('affecter', id, c.id)}>${esc(c.nom)}</button>`).join('')}</div>${s.type === 'sport' ? '' : `<input class="nu but" aria-label="Objectif" placeholder="Objectif" data-p="${esc(JSON.stringify(p('objectif')))}" data-t="texte" value="${esc(s.objectif)}">`}</div>`;
    let corps;
    if (s.type === 'sport') corps = `<div class="epreuves">${s.epreuves.map((x, i) => `<section class="niveau">${x.img ? `<button aria-label="Changer l'image" ${act('image', ['seances', id, 'epreuves', x.id])}>${image(x)}</button>` : ''}<div class="rang"><input class="titre gros" aria-label="Épreuve ${i + 1}" placeholder="Épreuve" maxlength="40" data-p="${esc(JSON.stringify(p('epreuves', x.id, 'nom')))}" data-t="texte" value="${esc(x.nom)}"><button class="b rond" aria-label="Image de l'épreuve ${i + 1}" ${act('image', ['seances', id, 'epreuves', x.id])}>${ic('image')}</button>${s.epreuves.length > 1 ? `<button class="b rond danger" aria-label="Retirer ${esc(x.nom)}" ${act('retirerEpreuve', id, x.id)}>${ic('suppr')}</button>` : ''}</div><div class="choix clair">${Object.entries(C.MESURES).map(([k, m]) => `<button aria-pressed="${x.mesure === k}" ${act('changerMesure', id, x.id, k)}>${m.nom}</button>`).join('')}</div>${pas(p('epreuves', x.id, 'essais'), x.essais, 1, 12, 1, x.mesure === 'match' ? 'Matchs' : 'Essais')}</section>`).join('')}${s.epreuves.length < 8 ? `<button class="tuile trou" ${act('epreuve', id)}>${ic('plus')}<b>Épreuve</b></button>` : ''}</div>`;
    else if (s.type === 'classique') corps = `<div class="themes">${Object.entries(C.THEMES).map(([k, t]) => `<button aria-pressed="${k === s.theme}" style="${coulTheme(k)}" ${act('theme', k)}><b class="gros">${t.nom}</b></button>`).join('')}</div>
      <div class="pasx" style="${coulTheme(s.theme)}">${pas(p('series'), s.series, 1, 8, 1, 'Séries')}${pas(p('reps'), s.reps, 1, 50, 1, 'Répétitions')}${pas(p('charge'), s.charge, 10, 100, 5, 'Charge', '%')}${pas(p('repos'), s.repos, 0, 600, 15, 'Repos', 's')}</div>${v.avis.map(a => `<p class="avis">${esc(a)}</p>`).join('')}
      <div class="rang ligne"><h2>Ateliers</h2><span class="pousse" style="width:250px">${inter(p('libre'), s.libre, "L'élève choisit")}</span></div>${s.libre ? '' : `<div class="trois">${s.ateliers.map((a, i) => { const x = exoDe(a.exo); return `<button class="atelier" ${act('choisir', ['S', id, i])}>${x ? image(x) + `<b class="gros">${esc(x.nom)}</b><span class="doux">${esc(a.zone)}</span>` : `<span class="im trou">${ic('plus')}</span><b class="gros">Atelier ${i + 1}</b>`}</button>`; }).join('')}</div>`}`;
    else corps = `<div class="rang ligne">${seg('format', Object.entries(C.FORMATS).map(([k, f]) => [k, f.nom]), s.format)}<input class="nu but" aria-label="Paramètre qui change" placeholder="Ce qui change entre niveaux" data-p="${esc(JSON.stringify(p('parametre')))}" data-t="texte" value="${esc(s.parametre)}"></div>
      <div class="pasx" style="--c:var(--p)">${pas(p('duree'), s.duree, 1, 60, 1, 'Durée', 'min')}<div>${inter(p('libre'), s.libre, "L'élève choisit ses exercices")}${inter(p('repsLibres'), s.repsLibres, "L'élève choisit ses répétitions")}</div></div>
      <div class="trois">${s.niveaux.map((n, i) => `<section class="niveau"><input class="titre gros" aria-label="Nom du niveau ${i + 1}" data-p="${esc(JSON.stringify(p('niveaux', i, 'nom')))}" data-t="texte" value="${esc(n.nom)}"><div class="deuxpas">${pas(p('niveaux', i, 'tours'), n.tours, 1, 20, 1, C.FORMATS[s.format].ligne === 'Min' ? 'Minutes' : 'Tours')}${pas(p('niveaux', i, 'coef'), n.coef, .1, 2, .1, 'Coef.')}</div>${s.libre ? '' : n.exos.map((x, j) => `<div class="lexo"><input class="num" aria-label="Répétitions" placeholder="?" maxlength="12" data-p="${esc(JSON.stringify(p('niveaux', i, 'exos', j, 'reps')))}" data-t="texte" value="${esc(x.reps)}"><button ${act('choisir', ['C', id, i, j])}>${image(exoDe(x.exo), 'mini')}<b>${esc(nomExo(x)) || 'Exercice'}</b></button></div>`).join('')}</section>`).join('')}</div>
      <div class="rang ligne"><button class="b" ${act('nbExos', id, 1)}>${ic('plus')}Exercice</button><button class="b" ${act('nbExos', id, -1)}>− Exercice</button>${s.niveaux.length < 3 ? `<button class="b" ${act('nbNiv', id, 1)}>${ic('plus')}Niveau</button>` : ''}${s.niveaux.length > 1 ? `<button class="b" ${act('nbNiv', id, -1)}>− Niveau</button>` : ''}</div>`;
    return coque('sports', haut + corps);
  },
  exos() { return coque('sports', tete('Musculation', `${partsMuscu('#/exos')}${seg('filtre', [['classique', 'Machines'], ['circuit', 'Circuits']], U.filtre)}<button class="b plein" ${act('exo')}>${ic('plus')}Exercice</button>`, '#/sports') + bibliotheque()); },
  cours() { return coque('sports', tete('Musculation', partsMuscu('#/cours'), '#/sports') + cours(true)); },
  /** Entrée du prof : une seule chose à remplir à la fois. */
  connexion() {
    const m = U.porte || 'entrer', mdp = t => champ(t, `<input name="mdp" type="password" minlength="10" maxlength="200" required autocomplete="${m === 'entrer' ? 'current-password' : 'new-password'}">`), mail = champ('E-mail', '<input name="email" type="email" required maxlength="200" autocomplete="username">');
    return `<div class="tel entree"><header class="casque"><h1>Carnet EPS</h1></header><div class="corps"><form class="pile" data-entree="${m}">${m === 'creer' ? (U.cle ? `<input name="cle" type="hidden" value="${esc(U.cle)}">` : champ('Clé reçue', '<input name="cle" required maxlength="60" autocomplete="off">')) + (/^\w{5}-/.test(U.cle || '') ? '' : champ('Établissement', `<input name="etab" maxlength="80" ${U.cle ? 'required' : 'placeholder="Vide si un collègue t\'invite"'}>`)) : ''}${mail}${m === 'secours' ? champ('Code de secours', '<input name="secours" required maxlength="60" autocomplete="off">') : ''}${mdp(m === 'secours' ? 'Nouveau mot de passe' : 'Mot de passe')}<p class="avis" role="alert" data-er></p><button class="b plein gr">${{ entrer: 'Entrer', creer: 'Créer mon compte', secours: 'Changer' }[m]}</button></form>
      <div class="pile autres">${m === 'entrer' ? `<button class="b sans" ${act('porte', 'secours')}>Mot de passe oublié</button><button class="b sans" ${act('porte', 'creer')}>Créer un compte</button>` : `<button class="b sans" ${act('porte', 'entrer')}>J'ai déjà un compte</button>`}<a class="b sans" href="#/entrer">Je suis élève</a></div></div></div>`;
  },
  compte() {
    if (!E.compte) return P.classes();
    return coque('compte', tete('Compte', `<button class="b" ${act('sortirProf')}>${ic('sortir')}Sortir</button>`) + `<div class="col"><div class="liste">${E.compte.profs.map(p => `<div class="lig"><b>${esc(p.email)}</b><span>${p.id === E.compte.id ? 'Toi' : ''}</span></div>`).join('')}</div><div class="pile"><button class="b plein" ${act('inviter')}>${ic('plus')}Inviter un collègue</button><a class="b" href="/api/prof/export" download="carnet-eps.json">Tout télécharger</a><button class="b danger" ${act('supprimerCompte')}>Supprimer mon compte</button></div></div>`);
  },
  designs() {
    return coque('designs', tete('Designs', `<button class="b plein" ${act('design')}>${ic('plus')}Design</button>`) + `<div class="cartes">${E.designs.map(d => `<div class="undesign"><button aria-label="Modifier ${esc(d.nom)}" ${act('design', d.id)}>${apercu(d)}</button><div class="choix">${E.classes.map(c => `<button aria-pressed="${c.design === d.id}" ${act('poser', ['classes', c.id, 'design'], d.id)}>${esc(c.nom)}</button>`).join('')}<button aria-pressed="${E.prof.design === d.id}" ${act('poser', ['prof', 'design'], E.prof.design === d.id ? null : d.id)}>${ic('eleve')}Mon écran</button></div></div>`).join('')}</div>`);
  },
  ia() {
    const b = E.seances.filter(s => s.auteur === 'ia' && s.etat === 'brouillon'), cles = E.compte?.cles || [];
    return coque('ia', tete('IA', `<span class="etat ${cles.length ? 'on' : ''}">${cles.length ? 'Reliée' : 'Pas reliée'}</span>`) + `<div class="deux"><div>${b.length ? b.map(s => { const x = exosDe(s).slice(0, 3); return `<div class="arelire" style="--c:var(--p)"><div class="mos">${s.img ? couverture(s) : s.type === 'sport' ? picto(s) : x.length ? x.map(y => image(y)).join('') : `<span class="libre">${ic('eleve')}Au choix</span>`}</div><div class="rang"><div><small>${esc(nomSport(C.sportDe(s)))} · ${famille(s)}</small><b class="gros">${esc(titre(s))}</b></div><span class="rang pousse"><a class="b" href="#/seance/${s.id}">Ouvrir</a><button class="b plein" ${act('publier', s.id)}>Publier</button></span></div></div>`; }).join('') : vide('Rien à relire')}
    ${E.journal.length ? `<ul class="journal">${E.journal.slice(-12).reverse().map(j => `<li><span class="num doux">${new Date(j.date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>${esc(j.texte)}</li>`).join('')}</ul>` : ''}</div>
    <div class="bloc"><h2>Elle peut</h2>${inter(['ia', 'seances'], E.ia.seances, 'Séances et sports')}${inter(['ia', 'publier'], E.ia.publier, 'Publier')}${inter(['ia', 'classes'], E.ia.classes, 'Classes')}${inter(['ia', 'design'], E.ia.design, 'Designs')}${inter(['ia', 'eleves'], E.ia.eleves, 'Voir les prénoms')}${cles.map(k => `<div class="rang"><span>Clé du ${new Date(k.cree).toLocaleDateString('fr-FR')}</span><button class="b rond danger pousse" aria-label="Retirer la clé" ${act('oterCle', k.id)}>${ic('suppr')}</button></div>`).join('')}${EN_LIGNE ? `<button class="b" ${act('cleIA')}>${ic('plus')}Relier une IA</button>` : ''}</div></div>`);
  },
};

/* ---------- carnet de l'élève : une chose à la fois ---------- */
function joueur(id, s) {
  const cle = `${id}/${s.id}`, c = E.carnets[cle] || {};
  return `<div class="jeu" style="${coulSeance(s, c)}">${s.type === 'sport' ? jeuSport(id, s, c, cle) : s.type === 'classique' ? jeuMachines(id, s, c, cle) : jeuCircuit(id, s, c, cle)}</div>`;
}
const repos = cle => `<div class="repos"><span class="rond-chrono" data-anneau="${chrono.total}"><b class="gros num" data-chrono="${cle}">${mmss(resteChrono())}</b><span>Repos</span></span><button class="b gr" ${act('zero')}>Passer</button></div>`;
function jeuMachines(id, s, c, cle) {
  const j = jeu(cle), d = reglage(s, c), p = (...k) => ['carnets', cle, ...k];
  if (s.libre && (j.vue === 'theme' || (!c.theme && !c.ateliers))) return `<div class="themes haut3">${Object.entries(C.THEMES).map(([k, t]) => { const r = k === s.theme ? s : t.defaut; return `<button style="${coulTheme(k)}" class="fort" ${act('themeEleve', cle, k)}><b class="gros">${t.nom}</b><span class="num">${r.series} × ${r.reps}</span><span class="num">${r.charge} %</span></button>`; }).join('')}</div>`;
  if (j.vue === 'reglages') return `<div class="pasx un">${pas(p('series'), d.series, 1, 8, 1, 'Séries')}${pas(p('reps'), d.reps, 1, 50, 1, 'Répétitions')}${pas(p('charge'), d.charge, 10, 100, 5, 'Charge', '%')}${pas(p('repos'), d.repos, 0, 600, 15, 'Repos', 's')}</div><button class="b" ${act('jeu', cle, { vue: 'theme' })}>Changer de thème</button><button class="b fort gr" ${act('jeu', cle, { vue: '' })}>C'est bon</button>`;
  if (chrono.cle === cle && chrono.fin) return repos(cle);
  const ats = range(3).map(i => ({ ...(s.libre ? {} : s.ateliers[i]), ...(c.ateliers?.[i] || {}) }));
  const Q = module(id, 'ressentis') ? ['psy', 'mus', 'car', 'modif'] : [], etape = a => !a.exo ? 'choix' : range(d.series).some(k => !serieFaite(a, k)) ? 'serie' : Q.find(k => a[k] == null) || 'fini';
  let i = j.at ?? ats.findIndex(a => etape(a) !== 'fini');
  if (i < 0) return recap(id, s, c);
  const a = ats[i], x = exoDe(a.exo), e = etape(a), fini = k => serieFaite(a, k), k = j.k ?? range(d.series).find(n => !fini(n)), rm = E.permis[id]?.[a.exo]?.rm;
  const tete3 = `<div class="etapes">${ats.map((y, n) => `<button aria-label="Atelier ${n + 1}" aria-pressed="${n === i}" class="${etape(y) === 'fini' ? 'ok' : ''}" ${act('jeu', cle, { at: n, k: null, corr: null })}>${etape(y) === 'fini' ? ic('ok') : n + 1}</button>`).join('')}${s.libre ? `<button class="reg" aria-label="Réglages" ${act('jeu', cle, { vue: 'reglages' })}>${ic('regler')}</button>` : ''}</div>`;
  if (!x) return `${tete3}<button class="grandtrou" ${act('choisir', ['E', cle, i])}>${ic('plus')}<b class="gros">Choisis ton exercice</b></button>`;
  const series = `<div class="series">${range(d.series).map(n => { const r = a.series?.[n] || []; return `<button aria-label="Série ${n + 1}" aria-pressed="${n === k}" class="${fini(n) ? r.includes(0) ? 'mi' : 'ok' : ''}" ${act('jeu', cle, { at: j.at ?? null, k: n, corr: fini(n) ? [...r] : null })}>${n + 1}</button>`; }).join('')}</div>`;
  if (j.corr) return `${tete3}<h2 class="centre">Série ${k + 1}</h2><div class="corr">${C.CRITERES.map((n, m) => `<button aria-pressed="${!!j.corr[m]}" ${act('jeu', cle, { corr: j.corr.map((v, q) => q === m ? +!v : v) })}>${ic('c' + m)}<span><b>${n}</b><small>${esc(x.criteres[m])}</small></span><i>${j.corr[m] ? ic('ok') : '✕'}</i></button>`).join('')}</div><button class="b fort gr" ${act('serie', cle, i, k, null)}>Valider</button>`;
  if (Q.includes(e) && j.k == null) {
    const mots = e === 'modif' ? C.MODIFS : C.RESSENTIS.classique[e][1];
    return `${tete3}${question(e === 'modif' ? 'À changer ?' : { psy: 'Dans la tête ?', mus: 'Les muscles ?', car: 'Le cœur ?' }[e], mots, m => act('poserA', cle, i, e, m), e !== 'modif')}`;
  }
  const carte = `<button class="scene" ${act('fiche', x.id)}>${image(x)}<b class="gros">${esc(x.nom)}</b></button>${rm ? `<div class="charge num"><b class="gros">${C.chargeDeTravail(rm, d.charge)}<small>kg</small></b><i>×</i><b class="gros">${d.reps}</b></div>` : `<div class="charge num"><button class="b" ${act('max', id, x.id)}>Ma charge max</button><i>×</i><b class="gros">${d.reps}</b></div>`}${series}`;
  if (e === 'fini') return `${tete3}${carte}<button class="b fort gr" ${act('jeu', cle, { at: null, k: null })}>Suite</button>`;
  return `${tete3}${carte}<button class="b fort gr" ${act('serie', cle, i, k, [1, 1, 1, 1, 1])}>${ic('ok')}Série ${k + 1} réussie</button><button class="b" ${act('jeu', cle, { corr: [1, 1, 1, 1, 1], k })}>À corriger</button>${s.libre && !a.series ? `<button class="b sans" ${act('choisir', ['E', cle, i])}>Changer d'exercice</button>` : ''}`;
}
/** Autres sports : une seule mesure à l'écran. */
function jeuSport(id, s, c, cle) {
  const j = jeu(cle), tous = s.epreuves.flatMap(x => C.essaisDe(x, c).map((v, i) => [x, i, v]));
  const [x, i, v] = tous.find(t => j.pos && t[0].id === j.pos[0] && t[1] === j.pos[1]) || tous.find(t => t[2] == null) || [];
  if (!x) return c.ressenti == null && module(id, 'ressentis') ? question("C'était comment ?", C.RESSENTI_SPORT, m => act('poser', ['carnets', cle, 'ressenti'], m)) : recap(id, s, c);
  const m = x.mesure, mots = C.MESURES[m].mots, l = C.essaisDe(x, c), tourne = montre.cle === `${cle}/${x.id}-${i}`, val = j.v ?? (v == null || mots ? null : m === 'temps' ? C.secondes(v) : String(v).replace('.', ','));
  const valider = `<button class="b fort gr" data-valider ${act('mesurer', cle, x.id, i)}>${ic('ok')}Valider</button>`, nul = `<button class="b" ${act('mesurer', cle, x.id, i, 0)}>Nul</button>`;
  const champ = (mode, unite, vide) => `<label class="saisir"><input class="gros num" data-mes aria-label="${esc(x.nom)}" inputmode="${mode}" autocomplete="off" maxlength="8" placeholder="${vide}" value="${esc(val ?? '')}"><b>${unite}</b></label>`;
  return `${s.epreuves.length > 1 ? `<div class="etapes">${s.epreuves.map((y, n) => { const ok = C.essaisDe(y, c).every(w => w != null); return `<button aria-label="${esc(y.nom)}" aria-pressed="${y === x}" class="${ok ? 'ok' : ''}" ${act('jeu', cle, { pos: [y.id, Math.max(0, C.essaisDe(y, c).indexOf(null))], v: null })}>${ok ? ic('ok') : n + 1}</button>`; }).join('')}</div>` : ''}
  ${x.img ? `<div class="scene">${image(x)}</div>` : ''}<h2 class="epreuve gros">${esc(x.nom)}</h2>${x.essais > 1 ? `<div class="series">${l.map((w, n) => `<button aria-label="Essai ${n + 1}" aria-pressed="${n === i}" class="${w == null ? '' : mots && !w ? 'mi' : 'ok'}" ${act('jeu', cle, { pos: [x.id, n], v: null })}>${n + 1}</button>`).join('')}</div>` : ''}
  ${mots ? `<div class="ouinon"><button class="oui" ${act('mesurer', cle, x.id, i, 1)}>${ic('ok')}${mots[0]}</button><button class="nonn" ${act('mesurer', cle, x.id, i, 0)}><span>✕</span>${mots[1]}</button></div>`
    : m === 'temps' ? tourne ? `<button class="depart tourne" ${act('stop', cle)}><b class="gros num" data-montre>0,0</b><span>Stop</span></button>` : val != null ? `${champ('text', '', '0,0')}${valider}<button class="b" ${act('partir', cle, x.id, i)}>Refaire</button>` : `<button class="depart" ${act('partir', cle, x.id, i)}><b class="gros">Départ</b></button><div class="deuxb"><button class="b" ${act('jeu', cle, { v: '' })}>Écrire</button>${nul}</div>`
    : m === 'distance' ? `${champ('decimal', 'm', '0,00')}${valider}${nul}` : `<div class="compteur"><button aria-label="Moins" ${act('compter', cle, x.id, i, -1)}>−</button>${champ('numeric', '', '0')}<button aria-label="Plus" ${act('compter', cle, x.id, i, 1)}>+</button></div>${valider}`}`;
}
/** Un tour est complet quand toutes ses cases le sont. */
const casesDe = (s, niv, l) => { const f = C.FORMATS[s.format], n = niv.exos.length; return [...range(n).filter(e => !f.alterne || l % n === e).map(String), ...(f.recup ? ['r'] : [])]; };
function jeuCircuit(id, s, c, cle) {
  const j = jeu(cle), f = C.FORMATS[s.format], p = (...k) => ['carnets', cle, ...k];
  if (s.niveaux.length > 1 && (c.niveau == null || j.vue === 'niveau')) return `<div class="themes haut3">${s.niveaux.map((n, i) => `<button class="fort" style="--c:var(--${['endurance', 'volume', 'force'][i]})" ${act('niveau', cle, i)}><b class="gros">${esc(n.nom)}</b><span class="num">${n.exos.map(x => `${esc(x.reps)} ${esc(nomExo(x))}`).join('<br>')}</span></button>`).join('')}</div>`;
  const niv = s.niveaux[c.niveau ?? 0] || s.niveaux[0], n = niv.exos.length, exo = q => ({ ...niv.exos[q], ...(c.exos?.[q] || {}) });
  const manque = (s.libre || s.repsLibres) && range(n).some(q => !exo(q).reps || !nomExo(exo(q)));
  if (manque || j.vue === 'compose') return `<div class="compose">${range(n).map(q => `<div class="lexo"><input class="num" aria-label="Répétitions" placeholder="Rép." maxlength="12" data-p="${esc(JSON.stringify(p('exos', q, 'reps')))}" data-t="texte" value="${esc(exo(q).reps)}"><button ${s.libre ? act('choisir', ['X', cle, q]) : 'disabled'}>${nomExo(exo(q)) ? image(exoDe(exo(q).exo), 'mini') : `<span class="im mini trou">${ic('plus')}</span>`}<b>${esc(nomExo(exo(q))) || 'Exercice ' + (q + 1)}</b></button>${s.libre ? `<select class="nu" aria-label="Effet recherché" data-p="${esc(JSON.stringify(p('exos', q, 'effet')))}" data-t="texte">${opts(['mus', 'res', 'car'].flatMap(k => C.RESSENTIS.circuit[k][1].map(m => `${C.RESSENTIS.circuit[k][0]} : ${m}`)), exo(q).effet, 'Effet recherché')}</select>` : ''}</div>`).join('')}</div><button class="b fort gr" ${manque ? 'disabled' : ''} ${act('jeu', cle, { vue: '' })}>C'est parti</button>`;
  const plein = l => casesDe(s, niv, l).every(k => c.cases?.[`${l}-${k}`]), B = module(id, 'ressentis') ? ['psy', 'res', 'mus', 'car'] : [], reste = B.find(k => c.bilan?.[k] == null), tout = range(niv.tours).every(plein);
  if (!j.reprise && (j.fin || tout || c.fini || (B.length && !reste))) return reste ? question({ psy: 'Dans la tête ?', res: 'Le souffle ?', mus: 'Les muscles ?', car: 'Le cœur ?' }[reste], C.RESSENTIS.circuit[reste][1], m => act('poser', p('bilan', reste), m)) : `${recap(id, s, c)}<button class="b" ${act('jeu', cle, { reprise: true })}>Reprendre</button>`;
  const l = Math.min(niv.tours - 1, j.l ?? Math.max(0, range(niv.tours).findIndex(q => !plein(q)))), r = C.pointsCircuit(s, c), ici = chrono.cle === cle;
  return `<div class="tableau"><button class="temps" aria-label="${ici && chrono.fin ? 'Pause' : 'Démarrer'}" ${act('chrono', cle, s.duree * 60)}>${ic(ici && chrono.fin ? 'pause' : 'lire')}<b class="gros num" data-chrono="${cle}">${mmss(ici ? resteChrono() : s.duree * 60)}</b></button><div class="pts"><b class="gros num">${String(r.total).replace('.', ',')}</b> pts</div></div>
  <h2 class="centre">${f.ligne === 'Min' ? 'Minute' : 'Tour'} ${l + 1}</h2>
  <div class="lignes">${range(n).filter(q => !f.alterne || l % n === q).map(q => { const v = c.cases?.[`${l}-${q}`], x = exo(q); return `<div class="ex ${v === 'ok' ? 'ok' : v ? 'ko' : ''}"><button aria-pressed="${v === 'ok'}" aria-label="${esc(nomExo(x))} réussi" ${act('case', cle, l, String(q), v === 'ok' ? null : 'ok')}><b class="gros num">${esc(x.reps)}</b>${exoDe(x.exo)?.img ? image(exoDe(x.exo), 'mini') : ''}<span>${esc(nomExo(x))}</span>${v === 'ok' ? ic('ok') : ''}</button><button class="rate" aria-label="${esc(nomExo(x))} raté" ${act('jeu', cle, { rate: j.rate === `${l}-${q}` ? null : `${l}-${q}` })}>✕</button>${j.rate === `${l}-${q}` ? `<div class="pourquoi">${Object.entries(C.NOREP).map(([k, t]) => `<button aria-pressed="${v === k}" ${act('case', cle, l, String(q), k)}>${t}</button>`).join('')}</div>` : ''}</div>`; }).join('')}
  ${f.recup ? `<div class="recup"><span>Récup</span>${C.RECUPS.map(t => `<button aria-pressed="${c.cases?.[`${l}-r`] === t}" ${act('case', cle, l, 'r', t)}>${t}</button>`).join('')}</div>` : f.chrono ? `<label class="recup"><span>Temps</span><input class="nu num" placeholder="0:00" maxlength="6" data-p="${esc(JSON.stringify(p('cases', `${l}-r`)))}" data-t="texte" value="${esc(c.cases?.[`${l}-r`])}"></label>` : ''}</div>
  <div class="tours">${range(niv.tours).map(q => `<button aria-label="${f.ligne} ${q + 1}" aria-pressed="${q === l}" class="${plein(q) ? casesDe(s, niv, q).some(k => C.NOREP[c.cases[`${q}-${k}`]]) ? 'mi' : 'ok' : ''}" ${act('jeu', cle, { l: q, rate: null })}>${q + 1}</button>`).join('')}</div>
  <div class="rang bout">${U.role === 'prof' ? `<select class="nu" aria-label="Coach" data-p="${esc(JSON.stringify(p('coach')))}" data-t="texte">${opts([...new Set([...C.classeDe(E, id).eleves.filter(x => x.id !== id).map(x => x.prenom), ...(c.coach ? [c.coach] : [])])], c.coach, 'Coach')}</select>` : c.coach ? coach(c) : U.role === 'eleve' && module(id, 'binome') && !C.binomeDe(E, id) ? `<a class="b" href="#/moi/binome">${ic('plus')}Coach</a>` : ''}${s.niveaux.length > 1 ? `<button class="b" ${act('jeu', cle, { vue: 'niveau' })}>${esc(niv.nom)}</button>` : s.libre || s.repsLibres ? `<button class="b" ${act('jeu', cle, { vue: 'compose' })}>Exercices</button>` : ''}<button class="b pousse" ${act('terminer', cle)}>Terminer</button></div>`;
}
const puces = (type, v) => Object.entries(C.RESSENTIS[type]).filter(([k]) => v?.[k] != null).map(([k, [, m]]) => `<span class="puce" style="background:${ton(v[k], m.length)};color:#15222E">${m[v[k]]}</span>`).join('');
const coach = c => c?.coach ? `<span class="coach">${C.coachValide(E, c) ? ic('ok') : ''}Coach ${esc(c.coach)}</span>` : '';
/** Résumé d'une séance : ce que le prof lit, et l'écran de fin de l'élève. */
function recap(id, s, c) {
  if (s.type === 'sport') return `<div class="recap"><div class="fin" style="--c:var(--p);--sc:var(--sp)"><small>${famille(s)}</small>${coach(c)}<b class="gros">${esc(titre(s))}</b></div>${s.epreuves.map(x => `<div class="resultat"><b>${esc(x.nom)}</b><b class="gros num">${C.resultat(x, c) || '–'}</b><div class="rang serre">${C.essaisDe(x, c).map((v, i) => `<button class="puce num ${C.MESURES[x.mesure].mots && v != null ? v ? 'oui' : 'nonn' : ''}" aria-label="${esc(x.nom)}, essai ${i + 1}" ${act('jeu', `${id}/${s.id}`, { pos: [x.id, i], saisie: true, v: null })}>${C.ecrireMesure(x.mesure, v) || '+'}</button>`).join('')}</div></div>`).join('')}${c.ressenti != null ? `<div class="rang serre"><span class="puce" style="background:${ton(c.ressenti, 4)};color:#15222E">${C.RESSENTI_SPORT[c.ressenti]}</span></div>` : ''}</div>`;
  if (s.type === 'classique') {
    const d = reglage(s, c);
    return `<div class="recap" style="${coulTheme(d.theme)}"><div class="fin"><small>${C.THEMES[d.theme].nom} · ${d.series} × ${d.reps} à ${d.charge} %</small>${coach(c)}<b class="gros">${esc(titre(s))}</b>${barre(...disques(s, c))}</div>${range(3).map(i => {
      const a = { ...(s.libre ? {} : s.ateliers[i]), ...(c.ateliers?.[i] || {}) }, x = exoDe(a.exo), rm = E.permis[id]?.[a.exo]?.rm; if (!x) return '';
      const rates = C.CRITERES.map((n, m) => [n, (a.series || []).filter(r => r?.[m] === 0).length]).filter(r => r[1]);
      return `<section>${image(x)}<div><b class="gros">${esc(x.nom)}</b>${rm ? `<span class="num doux">${C.chargeDeTravail(rm, d.charge)} kg</span>` : ''}<div class="series petit">${range(d.series).map(n => `<i class="${serieFaite(a, n) ? a.series[n].includes(0) ? 'mi' : 'ok' : ''}">${n + 1}</i>`).join('')}</div>${rates.length ? `<p class="non">${rates.map(([n, q]) => `${n}${q > 1 ? ' ×' + q : ''}`).join(', ')}</p>` : ''}<div class="rang serre">${puces('classique', a)}${a.modif != null && a.modif < 4 ? `<span class="puce">Changer ${C.MODIFS[a.modif].toLowerCase()}</span>` : ''}</div></div></section>`;
    }).join('')}</div>`;
  }
  const niv = s.niveaux[c.niveau ?? 0] || s.niveaux[0], r = C.pointsCircuit(s, c), n = niv.exos.length, exo = q => ({ ...niv.exos[q], ...(c.exos?.[q] || {}) });
  return `<div class="recap"><div class="fin" style="--c:var(--p);--sc:var(--sp)"><small>${famille(s)} · ${esc(niv.nom)}</small>${coach(c)}<b class="gros enorme num">${String(r.total).replace('.', ',')}<small> pts</small></b><small class="num">${r.pts} + ${r.bonus} bonus × ${String(r.coef).replace('.', ',')}</small></div>
  <div class="chaleur">${range(n).map(q => `<div><span>${esc(nomExo(exo(q)))}</span><em>${range(niv.tours).map(l => { const v = c.cases?.[`${l}-${q}`]; return `<i class="${v === 'ok' ? 'ok' : v ? 'ko' : ''}" title="${C.NOREP[v] || ''}">${v && v !== 'ok' ? C.NOREP[v][0] : ''}</i>`; }).join('')}</em></div>`).join('')}</div><div class="rang serre">${puces('circuit', c.bilan)}</div></div>`;
}
/** Une tuile par sport, toutes pareilles. */
function mesSports(id, vers) {
  const c = C.classeDe(E, id), dit = module(id, 'ressentis');
  return `<div class="tsports">${sportsClasse(c).map(k => { const l = C.seancesDe(E, c.id).filter(s => C.sportDe(s) === k), n = l.filter(s => fini(s, E.carnets[`${id}/${s.id}`], dit)).length; return tuileSport(k, vers + k, `${n}/${l.length}`, n / l.length * 100); }).join('')}</div>` + (sportsClasse(c).length ? '' : vide('Aucune séance'));
}
const mesRecords = (id, sport) => `<div class="recap">${C.records(E, C.classeDe(E, id).id, id, sport).map(r => `<div class="resultat"><b>${esc(r.nom)}</b><b class="gros num">${r.texte || '–'}</b></div>`).join('')}</div>`;
function seancesEleve(id, vers, sport) {
  const l = C.seancesDe(E, C.classeDe(E, id).id).filter(s => C.sportDe(s) === sport), k = s => E.carnets[`${id}/${s.id}`], dit = module(id, 'ressentis'), reste = l.filter(s => !fini(s, k(s), dit)), une = reste[0], pts = C.pointsEleve(E, id);
  if (!l.length) return vide('Aucune séance');
  const ligne = (s, ok) => `<a class="lig" href="${vers}${s.id}" style="--c:var(--p)"><i>${ok ? ic('ok') : ''}</i><b>${esc(titre(s))}</b><span class="num">${court(s, k(s)) || famille(s)}</span></a>`;
  const x = une ? exosDe(une).slice(0, 3) : [], forme = U.role === 'prof' && !vueDesign ? 'vedette' : C.choixDe(designEleve(id), 'accueil'), paliers = module(id, 'points') && l.some(s => s.type === 'circuit') ? `<div class="palier"><b class="gros num">${String(pts).replace('.', ',')}<small> pts</small></b><div>${range(4).map(i => `<i class="${C.palier(pts) > i ? 'on' : ''}">${C.PALIERS[i]}</i>`).join('')}</div></div>` : '';
  const ok = s => !reste.includes(s), signe = s => ok(s) ? ic('ok') : ic(s.type === 'circuit' ? 'circuit' : iconeDe(C.sportDe(s)));
  if (forme === 'liste') return `${paliers}<div class="liste grande">${[...reste, ...l.filter(ok)].map(s => ligne(s, ok(s))).join('')}</div>`;
  if (forme === 'grille') return `${paliers}<div class="grille">${[...reste, ...l.filter(ok)].map(s => { const y = s.img ? s : exosDe(s)[0]; return `<a class="case ${ok(s) ? 'faite' : ''}" href="${vers}${s.id}" style="--c:var(--p)">${y?.img ? image(y) : `<span class="picto">${signe(s)}</span>`}<b>${esc(titre(s))}</b><span class="num">${court(s, k(s)) || famille(s)}</span></a>`; }).join('')}</div>`;
  if (forme === 'parcours') return `${paliers}<div class="parcours">${l.map(s => `<a class="${ok(s) ? 'faite' : s === une ? 'ici' : ''}" href="${vers}${s.id}" style="--c:var(--p)"><i>${signe(s)}</i><span><b>${esc(titre(s))}</b><small class="num">${court(s, k(s)) || famille(s)}</small></span></a>`).join('')}</div>`;
  return `${une ? `<a class="une" href="${vers}${une.id}" style="--c:var(--p)"><small>${famille(une)}</small><b class="gros">${esc(titre(une))}</b>${une.img ? couverture(une) : une.type === 'sport' ? picto(une) : x.length ? `<div class="mos">${x.map(y => image(y)).join('')}</div>` : ''}${k(une) || !(une.img || une.type === 'sport' || x.length) ? barre(...disques(une, k(une))) : ''}<span class="b">${k(une) ? 'Continuer' : 'Commencer'}</span></a>` : ''}
  ${paliers}
  <div class="liste">${reste.slice(1).map(s => ligne(s)).join('')}${l.filter(ok).map(s => ligne(s, true)).join('')}</div>`;
}
const fini = (s, c, dit = true) => !!c && (!dit ? fait(s, c) || !!c.fini : s.type === 'sport' ? fait(s, c) && c.ressenti != null : s.type === 'classique' ? fait(s, c) : Object.keys(C.RESSENTIS.circuit).every(k => c.bilan?.[k] != null));

function permis(id, vers) {
  const mien = E.permis[id] || {}, l = Object.keys(mien).map(exoDe).filter(Boolean);
  return `<div class="tuiles">${l.map(x => { const m = mien[x.id], ok = C.permisValide(m); return `<a class="tuile ${ok ? 'permis' : ''}" href="${vers}${x.id}">${image(x)}<b>${esc(x.nom)}</b><span class="num">${ok ? ic('permis') : ''}${m.rm ? m.rm + ' kg' : ''}</span></a>`; }).join('')}<button class="tuile trou" ${act('choisir', ['P', id])}>${ic('plus')}<b>Permis</b></button></div>`;
}
function unPermis(id, xid) {
  const x = exoDe(xid), m = E.permis[id]?.[xid] || { crit: [] }, ok = C.permisValide(m);
  return `<div class="jeu" style="--c:var(--ok)"><div class="scene">${image(x)}<b class="gros">${esc(x.nom)}</b></div><button class="maxi" ${act('max', id, xid)}><b class="gros num">${m.rm || '?'}<small>kg max</small></b></button><div class="corr">${C.CRITERES.map((n, i) => { const v = m.crit?.[i]; return `<button aria-label="${n} : ${v === 1 ? 'réussi' : v === 0 ? 'à revoir' : 'vide'}" class="${v == null ? 'rien' : ''}" aria-pressed="${v === 1}" ${act('permis', id, xid, i)}>${ic('c' + i)}<span><b>${n}</b><small>${esc(x.criteres[i])}</small></span><i>${v === 1 ? ic('ok') : v === 0 ? '✕' : ''}</i></button>`; }).join('')}</div>${ok ? `<div class="sceau">${ic('permis')}Permis validé</div>` : ''}</div>`;
}
function evaluation(id, prof) {
  const m = U.eval || 'classique', n = C.note(E, id, m), v = E.evals[id]?.[m] || {};
  return `<div class="noter"><div class="rang">${seg('eval', [['classique', 'Machines'], ['circuit', 'Circuit']], m)}<span class="pousse num"><b class="gros enorme">${n.total}</b> / ${n.max}</span></div>${C.EVALS[m].map((b, bi) => `<section><h2>${b.nom}<span class="num">${n.blocs[bi].pts}/${b.max}</span></h2>${b.id === 'coach' && C.seancesCoachees(E, id, m) ? `<span class="coach">${ic('ok')}${C.seancesCoachees(E, id, m)} séance${C.seancesCoachees(E, id, m) > 1 ? 's' : ''} coachée${C.seancesCoachees(E, id, m) > 1 ? 's' : ''}</span>` : ''}${b.lignes.map(([k, t, niveaux]) => { const sug = C.suggestion(E, id, m, k); return `<div class="note"><div><b>${t}</b><small>${esc(v[k] ? niveaux[v[k] - 1] : '')}</small></div><div class="q">${niveaux.map((d, i) => `<button ${prof ? act('poser', ['evals', id, m, k], v[k] === i + 1 ? null : i + 1) : 'disabled'} title="${esc(d)}" aria-label="${t}, niveau ${i + 1}${d ? ' : ' + esc(d) : ''}" aria-pressed="${v[k] === i + 1}" class="${v[k] > i ? 'on' : ''} ${prof && sug === i + 1 && !v[k] ? 'sug' : ''}">${i + 1}</button>`).join('')}</div></div>`; }).join('')}</section>`).join('')}</div>`;
}
const filtres = (mod, zone, zones = mod === 'circuit' ? C.FAMILLES : C.ZONES) => `<div class="choix">${zones.map(z => `<button aria-pressed="${zone === z}" data-zone="${z}" ${act('zone', z)}>${z}</button>`).join('')}</div>`;
function bibliotheque() {
  const q = U.q.toLowerCase(), l = E.exercices.filter(x => x.module === U.filtre && (!U.zone || x.zone === U.zone) && (!q || `${x.nom} ${x.muscles}`.toLowerCase().includes(q)));
  return `<div class="rang ligne">${filtres(U.filtre, U.zone)}<input class="nu cherche" type="search" aria-label="Chercher" placeholder="Chercher" data-u="q" value="${esc(U.q)}"></div><div class="tuiles">${l.map(x => `<button class="tuile" ${act('fiche', x.id)}>${image(x)}<b>${esc(x.nom)}</b></button>`).join('') || vide('Rien')}</div>`;
}
function cours(prof) {
  const k = E.cours, ed = (...c) => prof ? `contenteditable="plaintext-only" role="textbox" data-p="${esc(JSON.stringify(['cours', ...c]))}"` : '';
  const reglette = (t, [a, b], max, u) => `<div class="reglette"><span>${t}</span><b class="num">${u ? u(a) + ' à ' + u(b) : a + ' à ' + b}</b><i style="--a:${a / max * 100}%;--b:${b / max * 100}%"></i></div>`;
  const li = (cle, t) => `<details><summary>${t}</summary><ul>${k[cle].map((x, i) => `<li ${ed(cle, i)}>${esc(x)}</li>`).join('')}</ul></details>`;
  return `<p class="chapo" ${ed('definition')}>${esc(k.definition)}</p><div class="trois">${Object.entries(C.THEMES).map(([i, t]) => `<section class="theme" style="${coulTheme(i)}"><h2 class="gros">${t.nom}</h2><p ${ed('objectifs', i)}>${esc(k.objectifs[i])}</p>${reglette('Charge', t.charge, 100, v => v + ' %')}${reglette('Répétitions', t.reps, 25)}${reglette('Séries', t.series, 6)}${reglette('Repos', t.repos, 300, min)}<div class="reglette"><span>Geste</span><b>${t.execution}</b></div><details><summary>Ce que je ressens</summary>${['psy', 'mus', 'car'].map((r, n) => `<h3>${['Tête', 'Muscles', 'Cœur'][n]}</h3><span ${ed('ressentis', r, i)}>${esc(k.ressentis[r][i])}</span>`).join('')}</details></section>`).join('')}</div>
  <div class="plis">${li('corps', 'Mon corps')}${li('apprendre', "J'apprends à")}<details><summary>Paramètres</summary><table>${k.parametres.map((l, i) => `<tr>${l.map((x, j) => `<td ${ed('parametres', i, j)}>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></details>${li('attendus', 'Attendus')}${li('concret', 'Concrètement')}</div>`;
}

/* ---------- vue élève ---------- */
/** Les parties d'un sport, dans le menu du bas. */
const partiesSport = k => k === 'muscu' ? [[`sport/${k}`, 'seances', 'Séances'], ...[['permis', 'permis', 'Permis'], ['exos', 'exos', 'Exercices'], ['cours', 'cours', 'Cours'], ['note', 'note', 'Niveau']].filter(([p]) => module(U.moi, p === 'note' ? 'niveau' : p))] : [[`sport/${k}`, 'seances', 'Séances'], ...(module(U.moi, 'records') ? [[`records/${k}`, 'records', 'Records']] : [])];
function telephone(page, dedans, t, retour, sport) {
  const o = sport ? partiesSport(sport) : [], joue = retour && !sport;
  return `<div class="tel ${joue ? 'joue' : ''} ${o.length > 1 ? '' : 'sansmenu'}"><header class="casque">${retour ? `<a class="retour" href="${retour}" aria-label="Retour">${ic('retour')}</a>` : ''}<h1>${esc(t)}</h1>${retour ? '' : `<b>${esc(eleveDe(U.moi)?.prenom)}</b><button class="retour" aria-label="Sortir" ${act('sortir')}>${ic('sortir')}</button>`}</header><div class="corps">${dedans}</div>
  ${o.length < 2 ? '' : `<nav class="onglets-bas">${o.map(([k, i, n]) => `<a href="#/moi/${k}" class="${page === k ? 'ici' : ''}">${ic(i)}${n}</a>`).join('')}</nav>`}</div>`;
}
function moi(page = '', sid) {
  const x = eleveDe(U.moi), c = C.classeDe(E, U.moi), l = sportsClasse(c), seul = l.length === 1, de = s => `#/moi/sport/${C.sportDe(s)}`, dans = (p, dedans, k = 'muscu') => telephone(p, dedans, nomSport(k), seul ? '' : '#/moi', k);
  if (page === 'carnet' && seanceDe(sid)) return telephone('', joueur(x.id, seanceDe(sid)), titre(seanceDe(sid)), de(seanceDe(sid)));
  if (page === 'binome' && module(x.id, 'binome')) return telephone(page, binome(x.id), 'Binôme', '#/moi');
  if (l.includes('muscu') && module(x.id, page === 'note' ? 'niveau' : page)) {
    if (page === 'permis' && exoDe(sid)) return telephone(page, unPermis(x.id, sid), 'Permis', '#/moi/permis');
    if (page === 'permis') return dans(page, permis(x.id, '#/moi/permis/'));
    if (page === 'exos') return dans(page, seg('filtre', [['classique', 'Machines'], ['circuit', 'Circuits']], U.filtre, 'large') + bibliotheque());
    if (page === 'cours') return dans(page, cours(false));
    if (page === 'note') return dans(page, evaluation(x.id, false));
  }
  if (page === 'records' && sid !== 'muscu' && l.includes(sid) && module(x.id, 'records')) return dans(`records/${sid}`, mesRecords(x.id, sid), sid);
  const b = eleveDe(C.binomeDe(E, x.id)), duo = module(x.id, 'binome') ? `<a class="duo" href="${b ? '#/ami' : '#/moi/binome'}">${ic('classes')}<b>${b ? `Carnet de ${esc(b.prenom)}` : 'Binôme'}</b>${ic(b ? 'edit' : 'plus')}</a>` : '', k = page === 'sport' && l.includes(sid) ? sid : seul ? l[0] : '';
  return k ? dans(`sport/${k}`, (seul ? duo : '') + seancesEleve(x.id, '#/moi/carnet/', k), k) : telephone('', duo + mesSports(x.id, '#/moi/sport/'), 'Sports');
}
/** Chacun donne son code et saisit celui de l'autre. */
function binome(id) {
  if (!E.codes?.[id]) ecrire(['codes', id], C.nouveauCode(E));
  const lie = eleveDe(C.binomeDe(E, id)), choisi = eleveDe(E.binomes?.[id]);
  if (lie) return `<div class="lien"><b class="gros">${esc(eleveDe(id).prenom)}</b><i>${ic('ok')}</i><b class="gros">${esc(lie.prenom)}</b></div><div class="pile"><a class="b plein gr" href="#/ami">Carnet de ${esc(lie.prenom)}</a><button class="b sans" ${act('delier')}>Se délier</button></div>`;
  return `<div class="code"><span>Mon code</span><b class="gros num">${E.codes[id]}</b></div>${choisi ? `<div class="code attente"><span>En attente de</span><b class="gros">${esc(choisi.prenom)}</b></div><button class="b sans" ${act('delier')}>Annuler</button>` : `<label class="code"><span>Son code</span><input data-code class="gros" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="····"></label>`}`;
}
/** Le carnet du binôme, seulement tant que le lien existe. */
function ami(page = '', sid) {
  if (!module(U.moi, 'binome')) { location.hash = '#/moi'; return ''; }
  const x = eleveDe(C.binomeDe(E, U.moi));
  if (!x) return telephone('binome', binome(U.moi), 'Binôme', '#/moi');
  if (page === 'carnet' && seanceDe(sid)) return telephone('', joueur(x.id, seanceDe(sid)), `${x.prenom} · ${titre(seanceDe(sid))}`, `#/ami/sport/${C.sportDe(seanceDe(sid))}`);
  if (page === 'permis' && exoDe(sid)) return telephone('', unPermis(x.id, sid), `${x.prenom} · Permis`, '#/ami/permis');
  const l = sportsClasse(C.classeDe(E, x.id)), k = page === 'permis' && l.includes('muscu') ? 'muscu' : page === 'sport' && l.includes(sid) ? sid : '';
  if (!k) return telephone('', mesSports(x.id, '#/ami/sport/'), `Carnet de ${x.prenom}`, '#/moi');
  return telephone('', (k === 'muscu' ? seg('aller', [['#/ami/sport/muscu', 'Séances'], ['#/ami/permis', 'Permis']], page === 'permis' ? '#/ami/permis' : '#/ami/sport/muscu', 'large') : '') + (page === 'permis' ? permis(x.id, '#/ami/permis/') : seancesEleve(x.id, '#/ami/carnet/', k)), `${x.prenom} · ${nomSport(k)}`, '#/ami');
}

/* ---------- entrée ---------- */
const connecte = () => EN_LIGNE ? !!identite && !!eleveDe(U.moi) : !!U.cle && !!eleveDe(U.moi) && E.acces[U.moi]?.cle === U.cle;
/** Code classe, puis prénom, puis code secret. Le téléphone s'en souvient ensuite. */
function entrer(code) {
  if (code && !porte.classe && EN_LIGNE) { if (!porte.essai) { porte.essai = true; A.classeCode(code); } } else if (code && !porte.classe) { const c = C.classeDuCode(E, code); if (c) porte.classe = c.id; }
  const c = E.classes.find(x => x.id === porte.classe), x = c?.eleves.find(y => y.id === porte.eleve), a = E.acces[x?.id];
  const cadre = (t, dedans) => `<div class="tel entree"><header class="casque">${c ? `<button class="retour" aria-label="Retour" ${act('reculer')}>${ic('retour')}</button>` : ''}<h1>${esc(t)}</h1></header><div class="corps">${dedans}</div></div>`;
  if (!c) return cadre('Carnet', `<label class="code"><span>Code classe</span><input data-classe class="gros" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="·····"></label><a class="b sans" href="#/classes">Je suis prof</a>`);
  if (!x) return cadre(c.nom, `<h2 class="centre qui">Qui es-tu ?</h2><div class="prenoms">${c.eleves.map(y => `<button ${act('cest', y.id)}>${esc(y.prenom)}</button>`).join('')}</div>`);
  if (a?.essais >= 5) return cadre(x.prenom, vide('Trop d\'essais. Vois ton prof.') + (EN_LIGNE ? `<button class="b plein gr" ${act('revoir', x.id)}>Réessayer</button>` : ''));
  const n = (porte.pin || '').length;
  return cadre(x.prenom, `<h2 class="centre qui">${a ? 'Ton code secret' : porte.un ? 'Encore une fois' : 'Choisis un code secret'}</h2><div class="points" role="img" aria-label="${n} chiffres sur 4">${range(4).map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</div><div class="pave num">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button aria-label="${k === '⌫' ? 'Effacer' : k}" ${act('chiffre', k)}>${k}</button>`).join('')}</div>`);
}

/* ---------- fenêtres ---------- */
function fenetre(dedans, enregistrer) {
  const d = document.createElement('dialog'); d.innerHTML = `<form method="dialog" class="pile">${dedans}<div class="rang"><button class="b pousse" value="">Fermer</button>${enregistrer ? '<button class="b plein" value="ok">Enregistrer</button>' : ''}</div></form>`;
  ($('#app > .tel') || document.body).append(d); d.showModal();
  // Entrée dans un champ enregistre, elle ne ferme pas sans rien garder.
  d.addEventListener('keydown', e => { if (e.key === 'Enter' && enregistrer && e.target.matches('input')) { e.preventDefault(); $('[value=ok]', d).click(); } });
  $('form', d).addEventListener('submit', e => { if (e.submitter?.value === 'ok' && enregistrer(new FormData(e.target)) === false) e.preventDefault(); });
  d.addEventListener('close', () => { d.remove(); dessiner(); });
  return d;
}
const chp = (nom, t, v = '', plus = '') => champ(t, `<input name="${nom}" value="${esc(v)}" ${plus}>`);
const A = {
  poser: (c, v) => poser(c, v), onglet: o => { U.onglet = o; dessiner(); }, aller: h => { location.hash = h; },
  filtre: f => { U.filtre = f; U.zone = ''; dessiner(); }, zone: z => { U.zone = U.zone === z ? '' : z; dessiner(); },
  etab(id) {
    const e = E.etablissements.find(x => x.id === id);
    const d = fenetre(`<h2>Établissement</h2>${chp('nom', 'Nom', e?.nom, 'required maxlength="60"')}${chp('ville', 'Ville', e?.ville, 'maxlength="60"')}${e && E.etablissements.length > 1 ? '<button type="button" class="b danger" data-suppr>Supprimer</button>' : ''}`, f => {
      const nom = f.get('nom').trim(); if (!nom) return false;
      const n = { id: id || C.id('e'), nom, ville: f.get('ville').trim() }; U.etab = n.id; poser(['etablissements', n.id], n);
    });
    $('[data-suppr]', d)?.addEventListener('click', () => { if (E.classes.some(c => c.etab === id)) return dire("Retire d'abord ses classes"); U.etab = E.etablissements.find(x => x.id !== id).id; poser(['etablissements', id], null); d.close(); });
  },
  classe(id) {
    const c = E.classes.find(x => x.id === id);
    const d = fenetre(`<h2>Classe</h2>${chp('nom', 'Nom', c?.nom, 'required maxlength="40"')}${c ? '<button type="button" class="b danger" data-suppr>Supprimer</button>' : champ('Élèves, un prénom par ligne', '<textarea name="eleves"></textarea>')}`, f => {
      const nom = f.get('nom').trim(); if (!nom) return false;
      if (c) return void poser(['classes', id, 'nom'], nom);
      const n = { id: C.id('c'), etab: U.etab, nom, design: E.designs[0].id, eleves: prenoms(f.get('eleves')) }; poser(['classes', n.id], n); location.hash = `#/classe/${n.id}`;
    });
    $('[data-suppr]', d)?.addEventListener('click', e => { if (e.target.dataset.sur == null) { e.target.dataset.sur = ''; e.target.textContent = `Supprimer ${c.eleves.length} carnets ?`; return; } c.eleves.forEach(x => effacer(x.id)); E.seances.filter(s => s.classes.includes(id)).forEach(s => poser(['seances', s.id, 'classes'], s.classes.filter(x => x !== id), false)); poser(['classes', id], null, false); d.close(); location.hash = '#/classes'; });
  },
  eleves(id) { fenetre(`<h2>Ajouter des élèves</h2>${champ('Un prénom par ligne', '<textarea name="eleves" required></textarea>')}`, f => { const c = E.classes.find(x => x.id === id); poser(['classes', id, 'eleves'], [...c.eleves, ...prenoms(f.get('eleves'))]); }); },
  retirer(cid, id) { const d = fenetre(`<h2>Retirer ${esc(eleveDe(id).prenom)} et son carnet ?</h2><button type="button" class="b danger">Retirer</button>`); $('.danger', d).addEventListener('click', () => { effacer(id); poser(['classes', cid, 'eleves'], E.classes.find(c => c.id === cid).eleves.filter(x => x.id !== id), false); d.close(); location.hash = `#/classe/${cid}`; }); },
  nouvelle(classe) { const d = fenetre(`<div class="tuiles galerie sports">${Object.entries(C.tousSports(E)).map(([k, x]) => [k, x.nom, iconeDe(k)]).map(([k, n, i]) => `<div class="unsport"><button type="button" class="tuile" data-s="${esc(k)}">${ic(i)}<b>${esc(n)}</b></button>${E.sports[k] ? `<button type="button" class="oter" aria-label="Retirer ${esc(n)}" data-oter="${esc(k)}">✕</button>` : ''}</div>`).join('')}<button type="button" class="tuile trou" data-neuf>${ic('plus')}<b>Nouveau sport</b></button></div>`); d.classList.add('large', 'bas'); $('.galerie', d).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.neuf != null) { d.close(); return A.unSport(classe); } if (b.dataset.oter) { if (E.seances.some(s => s.sport === b.dataset.oter)) return dire('Des séances en ont besoin'); poser(['sports', b.dataset.oter], null, false); return b.parentElement.remove(); } d.close(); A.creerDans(b.dataset.s, classe); }); },
  creer(t, sport, classe) { const s = { ...C.uneSeance(t, sport, C.sportsDe(E)), classes: classe ? [classe] : [] }; poser(['seances', s.id], s, false); location.hash = `#/seance/${s.id}`; },
  theme(t) { const s = seanceDe(location.hash.split('/')[2]); poser(['seances', s.id], { ...s, theme: t, ...C.THEMES[t].defaut }); },
  affecter(id, c) { const s = seanceDe(id); poser(['seances', id, 'classes'], s.classes.includes(c) ? s.classes.filter(x => x !== c) : [...s.classes, c]); },
  publier(id) { const s = seanceDe(id), v = C.validerSeance(E, s); if (s.etat === 'publiee') return poser(['seances', id, 'etat'], 'brouillon'); if (v.erreurs.length) return dire(v.erreurs[0]); if (!s.classes.length) return dire('Choisis une classe'); poser(['seances', id, 'etat'], 'publiee'); dire('Publiée'); },
  dupliquer(id) { const s = JSON.parse(JSON.stringify(seanceDe(id))); s.id = C.id('s'); s.titre = `${titre(s)} (copie)`.slice(0, 80); s.etat = 'brouillon'; s.auteur = 'prof'; poser(['seances', s.id], s, false); location.hash = `#/seance/${s.id}`; },
  supprimer(id) { const n = Object.keys(E.carnets).filter(k => k.endsWith('/' + id)), d = fenetre(`<h2>Supprimer cette séance${n.length ? ` et ${n.length} carnets` : ''} ?</h2><button type="button" class="b danger">Supprimer</button>`); $('.danger', d).addEventListener('click', () => { n.forEach(k => poser(['carnets', k], null, false)); poser(['seances', id], null, false); d.close(); location.hash = '#/seances'; }); },
  nbExos(id, d) { const s = seanceDe(id), n = s.niveaux[0].exos.length + d; if (n < 1 || n > 6) return; poser(['seances', id, 'niveaux'], s.niveaux.map(x => ({ ...x, exos: d > 0 ? [...x.exos, { nom: '', reps: '' }] : x.exos.slice(0, n) }))); },
  nbNiv(id, d) { const s = seanceDe(id), l = s.niveaux; poser(['seances', id, 'niveaux'], d > 0 ? [...l, { ...JSON.parse(JSON.stringify(l.at(-1))), nom: `Niveau ${l.length + 1}` }] : l.slice(0, -1)); },
  permis(id, x, i) { const v = E.permis[id][x].crit?.[i]; poser(['permis', id, x, 'crit', i], v === 1 ? 0 : v === 0 ? null : 1); },
  max(id, x) {
    const d = fenetre(`<h2>${esc(exoDe(x).nom)}</h2><div class="champs">${chp('kg', 'Charge (kg)', E.permis[id]?.[x]?.rm || '', 'type="number" min="1" max="400" step="0.5" required')}${chp('reps', 'Répétitions', 1, 'type="number" min="1" max="15" required')}</div><div class="score"><span class="gros num" data-rm></span><b>kg max</b></div>`, f => { const rm = C.chargeMax(f.get('kg'), f.get('reps')); if (!rm) return false; poser(['permis', id, x], { crit: [], ...(E.permis[id]?.[x] || {}), rm }); });
    const calc = () => { const f = new FormData($('form', d)); $('[data-rm]', d).textContent = C.chargeMax(f.get('kg'), f.get('reps')) || 0; }; d.addEventListener('input', calc); calc();
  },
  fiche(id) {
    const x = exoDe(id), d = fenetre(`${x.img ? image(x, 'plein') : ''}<h2 class="gros" style="font-size:28px">${esc(x.nom)}</h2><div class="rang serre">${x.muscles.map(m => `<span class="puce">${esc(m)}</span>`).join('')}</div><ol class="consignes">${x.rea.map(r => `<li>${esc(r)}</li>`).join('')}</ol>${x.criteres.some(Boolean) ? `<details><summary>Critères</summary><div class="corr lire">${C.CRITERES.map((n, i) => `<div>${ic('c' + i)}<span><b>${n}</b><small>${esc(x.criteres[i])}</small></span></div>`).join('')}</div></details>` : ''}${U.role === 'prof' ? `<div class="rang"><button type="button" class="b" data-img>${ic('image')}Image</button><button type="button" class="b" data-mod>Modifier</button></div>` : ''}`);
    $('[data-img]', d)?.addEventListener('click', () => { d.close(); A.image(['exercices', id]); });
    $('[data-mod]', d)?.addEventListener('click', () => { d.close(); A.exo(id); });
  },
  exo(id) {
    const x = exoDe(id) || { module: U.filtre, zone: U.zone, nom: '', muscles: [], rea: [], criteres: ['', '', '', '', ''] };
    fenetre(`<h2>Exercice</h2>${chp('nom', 'Nom', x.nom, 'required maxlength="60"')}${champ('Zone', `<select name="zone">${opts(x.module === 'circuit' ? C.FAMILLES : C.ZONES, x.zone)}</select>`)}${chp('muscles', 'Muscles, séparés par des virgules', x.muscles.join(', '))}${champ('Réalisation, une ligne par consigne', `<textarea name="rea" style="height:96px">${esc(x.rea.join('\n'))}</textarea>`)}${x.module === 'classique' ? C.CRITERES.map((n, i) => chp('c' + i, n, x.criteres[i])).join('') : ''}`, f => {
      const nom = f.get('nom').trim(); if (!nom) return false; const n = { dur: 0, img: '', ...x, id: id || C.id('x'), nom, zone: f.get('zone'), muscles: f.get('muscles').split(',').map(v => v.trim()).filter(Boolean), rea: f.get('rea').split('\n').map(v => v.trim()).filter(Boolean), criteres: C.CRITERES.map((_, i) => f.get('c' + i) || '') }; poser(['exercices', n.id], n);
    });
  },
  design(id) { atelier = null; location.hash = `#/design/${id || C.id('d')}`; },
  oterDesign(id) { const r = E.designs.find(x => x.id !== id).id; E.classes.filter(c => c.design === id).forEach(c => poser(['classes', c.id, 'design'], r, false)); if (E.prof.design === id) poser(['prof', 'design'], null, false); poser(['designs', id], null, false); atelier = null; location.hash = '#/designs'; },
  regler(k, v) { atelier[k] = v; if (k === 'accueil' || k === 'progression') U.ecran = 'sport'; dessiner(); }, reglage: k => { U.reglage = k; dessiner(); }, voirEcran: k => { U.ecran = k; dessiner(); },
  module(k) { atelier.modules = { ...atelier.modules, [k]: !C.moduleDe(atelier, k) }; dessiner(); },
  garder() { if (C.validerDesign(atelier).length) return; const d = JSON.parse(JSON.stringify(atelier)); poser(['designs', d.id], d); dire('Enregistré'); },
  hasard() { const un = l => l[Math.floor(Math.random() * l.length)]; Object.assign(atelier, { couleurs: un(C.PALETTES), motif: un(C.MOTIFS), rayon: un([0, 4, 10, 16, 24]), largeur: un([80, 100, 118, 125]) }); for (const [k, [, l]] of Object.entries(C.OPTIONS)) if (k !== 'taille') atelier[k] = un(Object.keys(l)); dessiner(); },
  ecran(v) { const [k, x] = v.split(':'); poser(['prof', k], x); },
  terminer(cle) { Object.assign(jeu(cle), { fin: true, reprise: false }); poser(['carnets', cle, 'fini'], true); },
  /** Choisir ou ajouter une image. Cible : le chemin de ce qui la porte, ou ['design'] pour l'en-tête essayé. */
  image(cible) {
    const design = cible[0] === 'design', mettre = r => { if (design) { if (r) atelier.image = r; else delete atelier.image; } else poser([...cible, 'img'], r || '', false); d.close(); };
    const d = fenetre('<div class="tuiles galerie images"></div>'); d.classList.add('large');
    const voir = () => { $('.galerie', d).innerHTML = `<label class="tuile trou">${ic('image')}<b>Ajouter</b><input type="file" accept="image/*" aria-label="Ajouter une image"></label><button type="button" class="tuile trou" data-r=""><b>Sans image</b></button>${Object.keys(E.images).reverse().map(r => `<div class="unsport"><button type="button" class="tuile" data-r="${esc(r)}" aria-label="Image ajoutée">${image({ img: r })}</button><button type="button" class="oter" aria-label="Supprimer l'image" data-oter="${esc(r)}">✕</button></div>`).join('')}${CATALOGUE.filter(x => x.img).map(x => `<button type="button" class="tuile" data-r="${esc(x.img)}">${image(x)}<b>${esc(x.nom)}</b></button>`).join('')}`; };
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (b?.dataset.r != null) return mettre(b.dataset.r); if (b?.dataset.oter) { const r = b.dataset.oter, { images, ...reste } = E; if (JSON.stringify([reste, atelier]).includes(r)) return dire('Elle est utilisée'); ecrire(['images', r], null); voir(); } });
    d.addEventListener('change', async e => { const f = e.target.files?.[0]; if (!f) return; try { mettre(await ajouterImage(f)); } catch (x) { dire(x.message || 'Image illisible'); voir(); } });
    voir();
  },
  copier(t) { navigator.clipboard?.writeText(t).then(() => dire('Copié'), () => dire('Copie refusée')); },
  chrono(cle, sec) { if (chrono.cle !== cle) chrono = { cle, fin: 0, reste: sec }; if (chrono.fin) chrono = { cle, fin: 0, reste: resteChrono() }; else chrono = { cle, fin: Date.now() + (chrono.reste || sec) * 1000, reste: 0 }; dessiner(); },
  zero() { chrono = { fin: 0, reste: 0, cle: '' }; dessiner(); },
};
Object.assign(A, {
  unSport(classe) {
    fenetre(`<h2>Nouveau sport</h2>${chp('nom', 'Nom', '', 'required maxlength="30"')}<div class="icones">${Object.keys(C.SPORTS).reverse().map((k, i) => `<label><input type="radio" name="icone" value="${k}" ${i ? '' : 'checked'} aria-label="${C.SPORTS[k].nom}">${ic(k)}</label>`).join('')}</div>${champ('On mesure', `<select name="mesure">${opts(Object.entries(C.MESURES).map(([k, m]) => [k, m.nom]), 'nombre')}</select>`)}`, f => {
      const x = { nom: f.get('nom').trim(), icone: f.get('icone'), epreuves: [[f.get('nom').trim(), f.get('mesure'), 1]] }, er = C.validerSport(E, null, x); if (er.length) { dire(er[0]); return false; }
      const k = C.id('sp'); poser(['sports', k], x, false); A.creer('sport', k, classe);
    });
  },
  sportClasse(k) { U.sportC = k; dessiner(); },
  sportEleve(id, k) { U.sportC = k; const h = `#/eleve/${id}`; if (location.hash === h) dessiner(); else location.hash = h; },
  oterSport(k) { if (E.seances.some(s => s.sport === k)) return dire('Des séances en ont besoin'); poser(['sports', k], null, false); location.hash = '#/sports'; },
  /** Machines ou circuit : les deux formes d'une séance de musculation. */
  creerDans(k, classe) {
    if (k !== 'muscu') return A.creer('sport', k, classe);
    const d = fenetre(`<h2>Musculation</h2><div class="tuiles galerie sports">${[['classique', 'Machines', 'muscu'], ['circuit', 'Circuit', 'circuit']].map(([t, n, i]) => `<button type="button" class="tuile" data-t="${t}">${ic(i)}<b>${n}</b></button>`).join('')}</div>`);
    $('.galerie', d).addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { A.creer(b.dataset.t, undefined, classe); d.close(); } });
  },
  epreuve(id) { poser(['seances', id, 'epreuves'], [...seanceDe(id).epreuves, C.uneEpreuve('', seanceDe(id).epreuves.at(-1).mesure)]); $('.niveau:last-of-type .titre')?.focus(); },
  /** Changer la mesure vide ce qui était saisi : 12 secondes ne sont pas 12 mètres. */
  changerMesure(id, l, m) {
    if (seanceDe(id).epreuves.find(x => x.id === l).mesure === m) return;
    if (!A.dejaRempli(id, l)) poser(['seances', id, 'epreuves', l, 'mesure'], m);
  },
  retirerEpreuve(id, l) { if (!A.dejaRempli(id, l)) poser(['seances', id, 'epreuves', l], null); },
  dejaRempli(id, l) {
    const n = Object.keys(E.carnets).filter(k => k.endsWith('/' + id) && Object.keys(E.carnets[k].mesures || {}).some(x => x.startsWith(l + '-'))).length;
    if (n) dire(`${n} élève${n > 1 ? 's ont' : ' a'} déjà rempli`); return n > 0;
  },
  partir(cle, l, i) { montre = { cle: `${cle}/${l}-${i}`, debut: Date.now() }; Object.assign(jeu(cle), { pos: [l, i], v: null }); dessiner(); },
  stop(cle) { jeu(cle).v = C.secondes(Math.max(0, Date.now() - montre.debut) / 1000); montre = {}; dessiner(); },
  compter(cle, l, i, d) { Object.assign(jeu(cle), { pos: [l, i], v: String(Math.max(0, (parseInt($('[data-mes]').value, 10) || 0) + d)) }); dessiner(); },
  mesurer(cle, l, i, v) {
    const x = seanceDe(cle.split('/')[1]).epreuves.find(y => y.id === l);
    if (v == null) { const t = $('[data-mes]').value; v = C.lireMesure(x.mesure, t === '' && x.mesure === 'nombre' ? '0' : t); if (v == null) { dire(x.mesure === 'temps' ? 'Écris 12,3 ou 1:05,2' : 'Écris un nombre'); return $('[data-mes]').focus(); } }
    Object.assign(jeu(cle), { pos: null, v: null }); poser(['carnets', cle, 'mesures', `${l}-${i}`], v);
  },
  codeClasse(id) {
    const c = E.classes.find(x => x.id === id), n = c.eleves.filter(x => E.acces[x.id]).length;
    const d = fenetre(`<div class="code projete"><span>${EN_LIGNE ? esc(location.host) : esc(c.nom)}</span><b class="gros num">${c.code}</b><span class="num">${n}/${c.eleves.length} inscrits</span></div><button type="button" class="b" data-neuf>Changer le code</button>`); d.classList.add('large', 'bas');
    $('[data-neuf]', d).addEventListener('click', () => { ecrire(['classes', id, 'code'], C.nouveauCodeClasse(E)); $('.projete b', d).textContent = E.classes.find(x => x.id === id).code; });
  },
  oublier(id) { ecrire(['acces', id], null); dessiner(); dire('Il en choisira un nouveau'); },
  async revoir(id) { await A.classeCode(E.classes[0].code); A.cest(id); },
  async classeCode(code) {
    if (EN_LIGNE) {
      let r; try { r = await api('entrer/classe', { code }); } catch (e) { const i = $('[data-classe]'); if (i) i.value = ''; return dire(e.message); }
      E = { ...C.squelette(), classes: [r.classe], designs: [r.design], acces: r.acces }; identite = null; porte = { classe: r.classe.id }; return dessiner();
    }
    const c = C.classeDuCode(E, code); if (!c) { $('[data-classe]').value = ''; return dire('Code inconnu'); } porte = { classe: c.id }; dessiner(); },
  cest(id) { porte = { classe: porte.classe, eleve: id }; dessiner(); },
  reculer() { porte = porte.eleve ? { classe: porte.classe } : {}; if (!porte.classe && location.hash !== '#/entrer') location.hash = '#/entrer'; else dessiner(); },
  porte(m) { U.porte = m; dessiner(); },
  montrer(t, v, aide) { const d = fenetre(`<h2>${t}</h2><div class="code secret"><b class="num">${esc(v)}</b></div><p>${aide}</p><button type="button" class="b" ${act('copier', v)}>${ic('copie')}Copier</button>`); d.classList.add('large', 'bas'); return d; },
  async cleIA() { try { const { cle } = await api('prof/cle-ia'); A.montrer('Relier une IA', `claude mcp add --scope user --transport http carnet-eps ${location.origin}/mcp --header "Authorization: Bearer ${cle}"`, 'À coller dans un terminal. La clé ne sera plus affichée.'); charge = ''; } catch (e) { dire(e.message); } },
  async oterCle(id) { try { await api('prof/cle-ia', { oter: id }); await recharger(); } catch (e) { dire(e.message); } },
  async inviter() { try { const { cle } = await api('prof/invitation'); A.montrer('Lien pour un collègue', `${location.origin}/#/creer/${cle}`, 'Il verra tes classes et tes élèves. Le lien sert une fois, pendant 7 jours.'); } catch (e) { dire(e.message); } },
  async sortirProf() { if (enAttente().some(k => memoire.lire(k)?.qui === identite)) return dire('Attends : pas encore envoyé'); try { await api('prof/sortir'); } catch (e) { return dire(e.message); } U.porte = 'entrer'; entre('#/classes'); },
  supprimerCompte() {
    const seul = E.compte.profs.length === 1, d = fenetre(`<h2>${seul ? 'Supprimer ton compte, tes classes et tous les carnets ?' : 'Supprimer ton compte ?'}</h2>${champ('Mot de passe', '<input name="mdp" type="password" autocomplete="current-password">')}<button type="button" class="b danger" data-oui>Supprimer pour toujours</button>`);
    $('[data-oui]', d).addEventListener('click', async () => { try { await api('prof/supprimer', { mdp: $('[name=mdp]', d).value }); d.close(); U.porte = 'entrer'; entre('#/classes'); } catch (e) { dire(e.message); } });
  },
  async sortir() {
    if (EN_LIGNE) { if (enAttente().some(k => memoire.lire(k)?.qui === identite)) return dire('Attends : pas encore envoyé'); try { await api('eleve/sortir'); } catch (e) { return dire(e.message); } chrono = { fin: 0, reste: 0, cle: '' }; montre = {}; return entre('#/entrer'); }
    session.garder('', ''); U.j = {}; porte = {}; location.hash = '#/entrer'; dessiner(); },
  chiffre(k) {
    porte.pin = k === '⌫' ? (porte.pin || '').slice(0, -1) : ((porte.pin || '') + k).slice(0, 4);
    if (porte.pin.length < 4) return dessiner();
    const id = porte.eleve, pin = porte.pin, a = E.acces[id]; porte.pin = '';
    if (EN_LIGNE) {
      if (!a) { if (!porte.un) { porte.un = pin; return dessiner(); } if (porte.un !== pin) { porte.un = ''; dire('Pas le même, recommence'); return dessiner(); } }
      if (porte.envoi) return; porte.envoi = true; const { code } = E.classes[0];
      api('entrer', { code, eleve: id, pin, nouveau: !a }).then(() => entre('#/moi'), async e => { dire(e.message); if ([409, 423].includes(e.code)) { await A.classeCode(code); return A.cest(id); } porte.envoi = false; porte.un = ''; dessiner(); });
      return;
    }
    const ouvrir = cle => { session.garder(id, cle); try { navigator.storage?.persist?.().catch(() => {}); } catch { /* refusé par le navigateur */ } U.j = {}; porte = {}; if (location.hash === '#/moi') dessiner(); else location.hash = '#/moi'; };
    if (a) { if (a.pin === pin) { ecrire(['acces', id, 'essais'], 0); return ouvrir(a.cle); } ecrire(['acces', id, 'essais'], (a.essais || 0) + 1); dire('Code faux'); return dessiner(); }
    if (!porte.un) { porte.un = pin; return dessiner(); }
    if (porte.un !== pin) { porte.un = ''; dire('Pas le même, recommence'); return dessiner(); }
    const cle = crypto.getRandomValues(new Uint32Array(3)).join('-'); ecrire(['acces', id], { pin, cle, essais: 0 }); ouvrir(cle);
  },
  async lier(code) {
    if (EN_LIGNE) { try { await api('eleve/lier', { code }); } catch (e) { const i = $('[data-code]'); if (i) i.value = ''; return dire(e.message); } await charger(); dessiner(); if (C.binomeDe(E, U.moi)) dire('Binôme lié'); return; }
    const b = C.eleveDuCode(E, code); if (!b || b === U.moi) { $('[data-code]').value = ''; return dire(b ? "C'est ton code" : 'Code inconnu'); }
    ecrire(['binomes', U.moi], b); dessiner(); if (C.binomeDe(E, U.moi)) dire('Binôme lié');
  },
  /** Coupe des deux côtés : il faut ressaisir les deux codes pour se relier. */
  async delier() { if (EN_LIGNE) { try { await api('eleve/delier'); await charger(); } catch (e) { dire(e.message); } return dessiner(); } const b = C.binomeDe(E, U.moi); if (b) ecrire(['binomes', b], null); ecrire(['binomes', U.moi], null); dessiner(); },
  jeu(cle, o) { Object.assign(jeu(cle), o); dessiner(); }, eval: m => { U.eval = m; dessiner(); }, voirSeance: id => { U.seance = id; dessiner(); },
  format(f) { poser(['seances', location.hash.split('/')[2], 'format'], f); },
  themeEleve(cle, t) { const c = { ...(E.carnets[cle] || {}), theme: t }; for (const k of ['series', 'reps', 'charge', 'repos']) delete c[k]; jeu(cle).vue = ''; poser(['carnets', cle], c); },
  niveau(cle, i) { jeu(cle).vue = ''; poser(['carnets', cle, 'niveau'], i); },
  /** Garde l'exercice imposé par la séance avec ce que l'élève remplit. */
  atelier(cle, i) { const [, sid] = cle.split('/'), s = seanceDe(sid), a = E.carnets[cle]?.ateliers?.[i]; if (!s.libre && !a?.exo) poser(['carnets', cle, 'ateliers', i], { ...s.ateliers[i], ...(a || {}) }, false); },
  poserA(cle, i, k, v) { A.atelier(cle, i); poser(['carnets', cle, 'ateliers', i, k], v); },
  serie(cle, i, k, v) {
    A.atelier(cle, i); const j = jeu(cle), s = seanceDe(cle.split('/')[1]), refaite = serieFaite(E.carnets[cle]?.ateliers?.[i], k);
    poser(['carnets', cle, 'ateliers', i, 'series', k], v || [...j.corr], false); j.corr = null; j.k = null;
    const d = reglage(s, E.carnets[cle]), reste = range(d.series).some(n => !serieFaite(E.carnets[cle].ateliers[i], n));
    if (!refaite && reste && d.repos && module(cle.split('/')[0], 'repos')) chrono = { cle, fin: Date.now() + d.repos * 1000, reste: 0, total: d.repos };
    dessiner();
  },
  case(cle, l, k, v) {
    const s = seanceDe(cle.split('/')[1]), j = jeu(cle); j.rate = null; j.l = l; poser(['carnets', cle, 'cases', `${l}-${k}`], v, false);
    const c = E.carnets[cle], niv = s.niveaux[c.niveau ?? 0] || s.niveaux[0];
    if (v && casesDe(s, niv, l).every(x => c.cases[`${l}-${x}`])) {
      if (C.FORMATS[s.format].chrono && chrono.cle === cle && chrono.fin && !c.cases[`${l}-r`]) poser(['carnets', cle, 'cases', `${l}-r`], mmss(s.duree * 60 - resteChrono()), false);
      j.l = null;
    }
    dessiner();
  },
  /** Galerie d'exercices. Cible : S séance machines, C circuit, E atelier de l'élève, X projet de l'élève, P permis. */
  choisir(cible) {
    const [t, a, i, k] = cible, circuit = t === 'C' || t === 'X', mod = circuit ? 'circuit' : 'classique', zones = circuit ? C.FAMILLES : t === 'P' ? C.ZONES.slice(0, 4) : C.ZONES;
    let zone = '', q = '';
    const mettre = (x, nom) => {
      if (t === 'S') poser(['seances', a, 'ateliers', i], { zone: x.zone, exo: x.id }, false);
      if (t === 'E') poser(['carnets', a, 'ateliers', i], { zone: x.zone, exo: x.id }, false);
      if (t === 'P') { poser(['permis', a, x.id], E.permis[a]?.[x.id] || { crit: [] }, false); location.hash = `${location.hash.split('/permis')[0]}/permis/${x.id}`; }
      const v = x ? { exo: x.id, nom: x.nom } : { nom };
      if (t === 'C') poser(['seances', a, 'niveaux', i, 'exos', k], { reps: seanceDe(a).niveaux[i].exos[k].reps, ...v }, false);
      if (t === 'X') { const o = { ...(E.carnets[a]?.exos?.[i] || {}) }; delete o.exo; poser(['carnets', a, 'exos', i], { ...o, ...v }, false); }
      d.close();
    };
    const d = fenetre(`<input class="nu" type="search" aria-label="Chercher" placeholder="Chercher"><div class="choix">${zones.map(z => `<button type="button" data-z="${z}" aria-pressed="false">${z}</button>`).join('')}</div><div class="tuiles galerie"></div>`); d.classList.add('large');
    const voir = () => {
      const l = E.exercices.filter(x => x.module === mod && zones.includes(x.zone) && (!zone || x.zone === zone) && (!q || `${x.nom} ${x.muscles}`.toLowerCase().includes(q.toLowerCase())) && !(t === 'P' && E.permis[a]?.[x.id]));
      $('.galerie', d).innerHTML = l.map(x => `<button type="button" class="tuile" data-x="${x.id}">${image(x)}<b>${esc(x.nom)}</b></button>`).join('') + (circuit && q.trim() && !l.some(x => x.nom.toLowerCase() === q.trim().toLowerCase()) ? `<button type="button" class="tuile trou" data-nom>${ic('plus')}<b>${esc(q.trim())}</b></button>` : '');
      d.querySelectorAll('[data-z]').forEach(b => b.setAttribute('aria-pressed', b.dataset.z === zone));
    };
    d.addEventListener('input', e => { q = e.target.value; voir(); });
    d.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.z) { zone = zone === b.dataset.z ? '' : b.dataset.z; voir(); } else if (b.dataset.x) mettre(exoDe(b.dataset.x)); else if (b.dataset.nom != null) mettre(null, q.trim().slice(0, 60)); });
    voir();
  },
});
/** Réduit l'image avant de la garder ; ses informations cachées (lieu, appareil) disparaissent au passage. */
async function ajouterImage(f) {
  let b; try { b = await createImageBitmap(f); } catch { throw new Error('Image illisible'); }
  const max = EN_LIGNE ? 1000 : 640, z = Math.min(1, max / Math.max(b.width, b.height)), t = document.createElement('canvas'); t.width = Math.max(1, Math.round(b.width * z)); t.height = Math.max(1, Math.round(b.height * z));
  const g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height); g.drawImage(b, 0, 0, t.width, t.height);
  let data = t.toDataURL('image/webp', .82); if (!data.startsWith('data:image/webp')) data = t.toDataURL('image/jpeg', .85);
  if (EN_LIGNE) {
    let r; try { r = await fetch('/api/prof/image', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client': MOI }, body: JSON.stringify({ data: data.split(',')[1] }) }); } catch { throw new Error('Hors ligne : réessaie'); }
    if (!r.ok) throw new Error('Image refusée'); const { image } = await r.json(); C.poser(E, ['images', image], 1); return image;
  }
  const ref = `${C.id('u-')}.webp`; E.images[ref] = data;
  if (!memoire.ecrire(CLE, E)) { delete E.images[ref]; throw new Error("Plus de place dans ce navigateur"); }
  return ref;
}
const prenoms = t => String(t || '').split(/\n|;/).map(x => x.trim()).filter(Boolean).map(prenom => ({ id: C.id('x'), prenom: prenom.slice(0, 40) }));
function effacer(id) { Object.keys(E.carnets).filter(k => k.startsWith(id + '/')).forEach(k => poser(['carnets', k], null, false)); poser(['permis', id], null, false); poser(['evals', id], null, false); poser(['codes', id], null, false); poser(['acces', id], null, false); Object.entries(E.binomes || {}).forEach(([a, b]) => { if (a === id || b === id) poser(['binomes', a], null, false); }); }

/* ---------- moteur ---------- */
let avant = '', chargement = null;
function dessiner() {
  if ($('dialog[open]')) return;
  const [, page = 'classes', ...r] = location.hash.replace(/^#/, '').split('/').map(decodeURIComponent);
  U.role = page === 'moi' || page === 'entrer' ? 'eleve' : page === 'ami' ? 'ami' : 'prof';
  const recu = EN_LIGNE && location.hash.match(/^#\/creer\/([\w-]{8,60})$/); if (recu) { U.porte = 'creer'; U.cle = recu[1]; history.replaceState(null, '', '#/classes'); }
  if (EN_LIGNE && charge !== genre()) { chargement ??= charger().then(() => { chargement = null; dessiner(); }, () => { chargement = null; dire('Hors ligne'); setTimeout(dessiner, 3000); }); return; }
  if (!E.etablissements.some(x => x.id === U.etab)) U.etab = E.etablissements[0]?.id || '';
  if (page !== 'moi' && page !== 'ami' && page !== 'entrer') porte = {};
  const sansProf = EN_LIGNE && U.role === 'prof' && !identite, dehors = page === 'entrer' || (U.role !== 'prof' && !connecte());
  const f = document.activeElement, cle = f?.dataset.k ? `[data-k="${CSS.escape(f.dataset.k)}"]` : f && f !== document.body ? ['data-a', 'data-v', 'data-p', 'data-u', 'data-c'].map(a => f.getAttribute(a) != null ? `[${a}="${CSS.escape(f.getAttribute(a))}"]` : '').join('') : '';
  const defs = [...document.querySelectorAll('.defile')].map(x => x.scrollLeft), y = scrollY;
  $('#app').innerHTML = sansProf ? P.connexion() : dehors ? entrer(page === 'entrer' ? r[0] : '') : page === 'moi' ? moi(...r) : page === 'ami' ? ami(...r) : (P[page] || P.classes)(...r);
  const d = sansProf ? E.designs[0] : U.role !== 'prof' ? designDe(dehors ? E.classes.find(c => c.id === porte.classe) : C.classeDe(E, U.moi)) : page === 'design' ? null : E.designs.find(x => x.id === E.prof.design);
  document.body.className = d ? `${U.role === 'prof' ? 'ecranprof' : 'eleve'} ${classesDesign(d)}` : ''; document.body.style.cssText = d ? styleDesign(d) : '';
  if (avant === location.hash) { document.querySelectorAll('.defile').forEach((x, i) => { x.scrollLeft = defs[i] || 0; }); scrollTo(0, y); if (cle) $(cle)?.focus({ preventScroll: true }); } else scrollTo(0, 0);
  avant = location.hash; retenirU();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](...JSON.parse(b.dataset.v)); });
document.addEventListener('change', e => {
  const t = e.target, { p, u } = t.dataset;
  if (u === 'etab' && t.value === '+') { t.value = U.etab; return A.etab(); }
  if (u) { U[u] = t.value; if (u === 'etab') location.hash = '#/classes'; return dessiner(); }
  if (!p || t.isContentEditable) return;
  if (t.dataset.t === 'nombre') { if (t.value === '' || !t.checkValidity()) { dire(t.validationMessage || 'Valeur attendue'); return dessiner(); } return poser(JSON.parse(p), +t.value); }
  poser(JSON.parse(p), t.value || (JSON.parse(p)[0] === 'carnets' ? null : ''));
});
document.addEventListener('input', e => {
  const k = e.target.dataset.atelier; if (!k) return;
  if (k.startsWith('couleurs.')) atelier.couleurs = { ...atelier.couleurs, [k.slice(9)]: e.target.value }; else atelier[k] = e.target.type === 'range' ? +e.target.value : e.target.value;
  const er = C.validerDesign(atelier)[0] || ''; $('[data-er]').textContent = er; $('[data-garder]').disabled = !!er; $('[data-ecran]').innerHTML = ecranEleve(atelier, U.ecran);
});
document.addEventListener('input', e => { if (e.target.dataset.classe != null && e.target.value.trim().length === 5) return A.classeCode(e.target.value); if (e.target.dataset.code != null && e.target.value.trim().length === 4) return A.lier(e.target.value); if (e.target.dataset.u === 'q') { U.q = e.target.value; const n = e.target.selectionStart; dessiner(); const i = $('[data-u=q]'); i.focus(); i.setSelectionRange(n, n); } });
/* Une image absente laisse place à l'icône. */
document.addEventListener('error', e => { const i = e.target; if (i.tagName !== 'IMG') return; const x = document.createElement('span'); x.className = i.className; x.innerHTML = ic('muscu'); if (i.className) i.replaceWith(x); else i.replaceWith(x.firstElementChild); }, true);
document.addEventListener('submit', async e => {
  const f = e.target, m = f.dataset.entree; if (!m) return; e.preventDefault(); const b = $('button', f); b.disabled = true;
  try { const r = await api({ entrer: 'connexion', creer: 'compte', secours: 'secours' }[m], Object.fromEntries(new FormData(f))); U.porte = 'entrer'; U.cle = ''; entre('#/classes'); if (r.secours) A.montrer('Code de secours', r.secours, "Note-le. C'est le seul moyen d'entrer si tu oublies ton mot de passe."); }
  catch (x) { $('[data-er]', f).textContent = x.message; } b.disabled = false;
});
document.addEventListener('focusout', e => { const t = e.target; if (t.isContentEditable && t.dataset.p) { const c = JSON.parse(t.dataset.p), v = t.textContent.trim(); let o = E; c.forEach(k => { o = o[k]; }); if (v !== o) poser(c, v, false); } });
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.dataset?.mes != null) return $('[data-valider]')?.click();
  if ($('.pave') && !e.ctrlKey && !e.metaKey && !e.altKey && (/^\d$/.test(e.key) || e.key === 'Backspace')) { e.preventDefault(); A.chiffre(e.key === 'Backspace' ? '⌫' : e.key); }
});
setInterval(() => { const h = montre.cle && $('[data-montre]'); if (h) h.textContent = C.secondes(Math.max(0, Date.now() - montre.debut) / 1000); }, 100);
addEventListener('hashchange', dessiner);
setInterval(() => { const h = document.querySelector('[data-chrono]'); if (!chrono.fin) return; const r = resteChrono(); if (h?.dataset.chrono === chrono.cle) { h.textContent = mmss(r); h.closest('[data-anneau]')?.style.setProperty('--r2', `${(chrono.fin - Date.now()) / 10 / chrono.total}%`); } if (!r) { chrono = { fin: 0, reste: 0, cle: '' }; navigator.vibrate?.([200, 100, 200]); dire('Terminé'); dessiner(); } }, 250);

(async () => {
  const { chrono: ch, montre: mo, hash, moi, cle, ...u } = memoire.lire(CLE + '-ui') || {}, qui = session.lire() || { moi, cle };
  U = { ...U, ...u, moi: qui.moi || '', cle: qui.cle || '' };
  if (ch && (!ch.fin || ch.fin > Date.now())) chrono = ch;
  if (mo?.debut > Date.now() - 3600_000) montre = mo;
  if (!location.hash && hash) history.replaceState(null, '', hash);
  if (EN_LIGNE) {
    E = C.squelette(); if (!location.hash) history.replaceState(null, '', '#/entrer');
    addEventListener('online', () => vider());
  } else {
    E = C.completer(memoire.lire(CLE) || C.depart(CATALOGUE));
    // Deux onglets ouverts sur le même fichier restent d'accord.
    addEventListener('storage', e => { if (e.key === CLE && e.newValue) { E = C.completer(JSON.parse(e.newValue)); if (!occupe()) dessiner(); } });
  }
  dessiner(); if (sansMemoire) dire('Ce navigateur ne retient rien');
})();
