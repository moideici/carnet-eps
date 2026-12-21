// Interface du carnet. Ouvert en fichier : données gardées dans le navigateur. Ouvert par le serveur : données partagées avec le MCP.
const C = CARNET;
const EN_LIGNE = location.protocol.startsWith('http');
const CLE = 'carnet-muscu-1', MOI = Math.random().toString(36).slice(2);
const $ = (s, d = document) => d.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const range = n => [...Array(n).keys()];
let E, U = { role: 'prof', etab: '', moi: '', filtre: 'classique', zone: '', q: '', onglet: 'carnets' };
let chrono = { fin: 0, reste: 0, cle: '' };

/* ---------- données ---------- */
const memoire = { lire: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, ecrire: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* navigation privée */ } } };
let file = Promise.resolve();
function poser(chemin, valeur, redessiner = true) {
  C.poser(E, chemin, valeur);
  if (EN_LIGNE) file = file.then(() => fetch('/api/poser', { method: 'POST', headers: { 'content-type': 'application/json', 'x-client': MOI }, body: JSON.stringify({ chemin, valeur: valeur ?? null }) }))
    .then(r => { if (!r.ok) throw 0; }).catch(() => dire('Non enregistré : serveur absent'));
  else memoire.ecrire(CLE, E);
  if (redessiner) dessiner();
}
const retenirU = () => memoire.ecrire(CLE + '-ui', U);
function dire(t) { const d = $('#dit'); d.textContent = t; d.classList.add('la'); clearTimeout(dire.t); dire.t = setTimeout(() => d.classList.remove('la'), 2200); }

/* ---------- briques ---------- */
const TR = {
  classes: '<path d="M4 20c0-3 2-5 5-5s5 2 5 5M9 11a3 3 0 100-6 3 3 0 000 6zM16 11a2.500 2.500 0 100-5M17 15c2 .4 3.500 2 3.500 5"/>', seances: '<path d="M2 12h3M19 12h3M5 8v8M8 5v14M16 5v14M19 8v8M8 12h8"/>',
  exos: '<path d="M4 5h7v7H4zM13 5h7v7h-7zM4 14h7v5H4zM13 14h7v5h-7z"/>', cours: '<path d="M12 6c-2-1.500-5-2-8-2v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14"/>',
  ia: '<path d="M8 3v5M16 3v5M5 8h14v4a7 7 0 01-14 0zM12 19v3"/>', designs: '<path d="M4 20l1-4L16 5l3 3L8 19zM13 8l3 3"/>', plus: '<path d="M12 5v14M5 12h14"/>', retour: '<path d="M14 6l-6 6 6 6"/>', ok: '<path d="M5 12l5 5 9-10"/>',
  suppr: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', copie: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>', permis: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4"/>', note: '<path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"/>',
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
const vig = x => x?.img ? `<img class="vig" src="img/${esc(x.img)}.webp" alt="" loading="lazy">` : `<span class="vig">${ic('seances')}</span>`;
const coulTheme = t => `--c:var(--${t})`;
const exoDe = i => E.exercices.find(x => x.id === i);
const seanceDe = i => E.seances.find(s => s.id === i);
const eleveDe = i => C.classeDe(E, i)?.eleves.find(x => x.id === i);
const nomExo = x => exoDe(x?.exo)?.nom || x?.nom || '';
const titre = s => s.titre || 'Sans titre';
const min = s => s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ''}`;
/** Une barre : `faits` disques posés sur `n`, du centre vers l'extérieur. */
function barre(faits, n, style = '') {
  n = Math.max(2, n); const g = Math.ceil(n / 2), d = n - g, h = i => 40 - i * Math.min(4, 24 / Math.max(g, 1));
  const disque = (rang, i) => `<i class="${rang < faits ? 'on' : ''}" style="height:${h(i)}px"></i>`;
  return `<div class="barre" style="${style}" role="img" aria-label="${faits} sur ${n}">${range(g).map(i => disque(i * 2, i)).reverse().join('')}<u></u>${range(d).map(i => disque(i * 2 + 1, i)).join('')}</div>`;
}
const disques = (s, c) => { const n = s.type === 'classique' ? (c?.series || s.series) * 3 : (s.niveaux[c?.niveau ?? 0] || s.niveaux[0]).tours; return [Math.round(C.avancement(s, c) * n), n]; };
const coulSeance = (s, c) => s.type === 'classique' ? coulTheme(c?.theme || s.theme) : '--c:var(--p)';
const etiquette = s => s.type === 'classique' ? `<span class="puce th" style="${coulTheme(s.theme)}">${C.THEMES[s.theme].nom}</span>` : `<span class="puce">${C.FORMATS[s.format].nom} ${s.duree} min</span>`;
const designDe = classe => E.designs.find(d => d.id === classe?.design) || E.designs[0];
const styleDesign = d => { const k = d.couleurs; return `--p:${k.principale};--sp:${C.surCouleur(k.principale)};--f:${k.fond};--s:${k.surface};--t:${k.texte};--a:${k.accent};--r:${d.rayon}px;--l:${d.largeur}%;--doux:color-mix(in srgb,var(--t) 68%,var(--s));--trait:color-mix(in srgb,var(--t) 16%,var(--s));--creux:color-mix(in srgb,var(--t) 6%,var(--s));--teinte:color-mix(in srgb,var(--p) 12%,var(--s))`; };
const sombre = d => C.contraste(d.couleurs.surface, '#FFFFFF') > 4.5 ? ' nuit' : '';
const apercu = d => `<div class="ap motif-${d.motif}${sombre(d)}" style="${styleDesign(d)}"><div class="h gros">${esc(d.nom)}</div><div class="c">${barre(5, 8)}<div class="pan"><span class="v ok" style="width:44px">${ic('ok')}</span><b>Série 3</b><span class="b plein pousse">72 kg</span></div></div></div>`;

/* ---------- pages prof ---------- */
const NAV = [['classes', 'Classes'], ['seances', 'Séances'], ['exos', 'Exercices'], ['cours', 'Cours'], ['designs', 'Designs'], ['ia', 'IA']];
function coque(page, dedans) {
  const attente = E.seances.filter(s => s.auteur === 'ia' && s.etat === 'brouillon').length;
  return `<div class="coque"><aside class="rail sol"><div class="logo">${ic('seances')}<span>Carnet muscu</span></div>
  <select aria-label="Établissement" data-u="etab">${opts([...E.etablissements.map(x => [x.id, x.nom]), ['+', '+ Établissement']], U.etab)}</select>
  <nav>${NAV.map(([k, t]) => `<a href="#/${k}" class="${page === k ? 'ici' : ''}">${ic(k)}<span>${t}</span>${k === 'ia' && attente ? `<b>${attente}</b>` : ''}</a>`).join('')}</nav>
  <a class="bas" href="#/moi" ${act('role', 'eleve')}>${ic('eleve')}<span>Vue élève</span></a></aside><main>${dedans}</main></div>`;
}
const tete = (t, droite = '', retour = '') => `<div class="tete">${retour ? `<a class="retour" href="${retour}" aria-label="Retour">${ic('retour')}</a>` : ''}<h1>${t}</h1>${droite}</div>`;

const P = {
  classes() {
    const et = E.etablissements.find(x => x.id === U.etab), l = E.classes.filter(c => c.etab === U.etab);
    return coque('classes', tete(esc(et.nom), `<button class="b rond" aria-label="Modifier l'établissement" ${act('etab', et.id)}>${ic('edit')}</button><button class="b plein" ${act('classe')}>${ic('plus')}Classe</button>`) +
      (l.length ? `<div class="grille">${l.map(c => {
        const ss = C.seancesDe(E, c.id), tot = ss.length * c.eleves.length, fait = c.eleves.reduce((t, x) => t + ss.reduce((u, s) => u + C.avancement(s, E.carnets[`${x.id}/${s.id}`]), 0), 0);
        return `<a class="pan carte" href="#/classe/${c.id}"><div class="rang"><span class="gros">${esc(c.nom)}</span><span class="puce pousse">${c.eleves.length} élèves</span></div>${barre(tot ? Math.round(fait / tot * 12) : 0, 12, `--c:${designDe(c).couleurs.principale}`)}<span class="doux">${ss.length} séance${ss.length > 1 ? 's' : ''}</span></a>`;
      }).join('')}</div>` : `<div class="pan vide">Aucune classe</div>`));
  },
  classe(id) {
    const c = E.classes.find(x => x.id === id); if (!c) return P.classes();
    const ss = C.seancesDe(E, id), o = U.onglet;
    const outils = `<button class="b rond" aria-label="Modifier la classe" ${act('classe', id)}>${ic('edit')}</button><button class="b" ${act('eleves', id)}>${ic('plus')}Élèves</button>`;
    let t;
    if (!c.eleves.length) t = `<div class="pan vide">Aucun élève</div>`;
    else if (o === 'carnets') t = !ss.length ? `<div class="pan vide">Aucune séance publiée</div>` : `<div class="defile"><table class="mat"><tr><th>Élève</th>${ss.map(s => `<th>${esc(titre(s))}</th>`).join('')}</tr>${c.eleves.map(x => `<tr><td><a href="#/eleve/${x.id}">${esc(x.prenom)}</a></td>${ss.map(s => { const k = E.carnets[`${x.id}/${s.id}`], p = Math.round(C.avancement(s, k) * 100); return `<td><a href="#/carnet/${x.id}/${s.id}" class="jauge num" style="${coulSeance(s, k)}" aria-label="${esc(x.prenom)}, ${esc(titre(s))}, ${p} %"><i style="width:${p}%"></i><b>${s.type === 'circuit' && k ? C.pointsCircuit(s, k).total + ' pts' : p ? p + ' %' : ''}</b></a></td>`; }).join('')}</tr>`).join('')}</table></div>`;
    else if (o === 'permis') { const xs = E.exercices.filter(x => x.module === 'classique' && c.eleves.some(e => E.permis[e.id]?.[x.id])); t = !xs.length ? `<div class="pan vide">Aucun permis</div>` : `<div class="defile"><table class="mat"><tr><th>Élève</th>${xs.map(x => `<th>${esc(x.nom)}</th>`).join('')}</tr>${c.eleves.map(e => `<tr><td><a href="#/eleve/${e.id}/permis">${esc(e.prenom)}</a></td>${xs.map(x => { const p = E.permis[e.id]?.[x.id]; return `<td class="num">${p ? (C.permisValide(p) ? `<span class="sceau">${ic('permis')}${p.rm || ''}</span>` : `<span class="doux">${p.rm || '…'}</span>`) : ''}</td>`; }).join('')}</tr>`).join('')}</table></div>`; }
    else t = `<div class="defile"><table class="mat"><tr><th>Élève</th>${['classique', 'circuit'].map(m => C.EVALS[m].map(b => `<th>${esc(b.nom)}</th>`).join('') + `<th>${m === 'classique' ? 'Machines' : 'Circuit'} /20</th>`).join('')}</tr>${c.eleves.map(e => `<tr><td><a href="#/eleve/${e.id}/note">${esc(e.prenom)}</a></td>${['classique', 'circuit'].map(m => { const n = C.note(E, e.id, m); return n.blocs.map(b => `<td class="num">${n.remplies ? `${b.pts}/${b.max}` : ''}</td>`).join('') + `<td class="num"><b>${n.remplies === n.lignes ? n.sur20 : ''}</b></td>`; }).join('')}</tr>`).join('')}</table></div>`;
    return coque('classes', tete(esc(c.nom), outils, '#/classes') + `<div class="rang" style="margin-bottom:14px">${seg('onglet', [['carnets', 'Carnets'], ['permis', 'Permis'], ['notes', 'Évaluation']], o)}<label class="rang serre pousse"><span class="doux">Design</span><span>${liste(['classes', id, 'design'], E.designs.map(d => [d.id, d.nom]), c.design).replace('<select', '<select class="nu"')}</span></label></div>` + t);
  },
  eleve(id, onglet = 'seances') {
    const x = eleveDe(id), c = C.classeDe(E, id); if (!x) return P.classes();
    return coque('classes', tete(esc(x.prenom), `<button class="b rond danger" aria-label="Retirer l'élève" ${act('retirer', c.id, id)}>${ic('suppr')}</button>`, `#/classe/${c.id}`) + `<div style="max-width:720px" class="pile"><div>${seg('aller', [[`#/eleve/${id}`, 'Séances'], [`#/eleve/${id}/permis`, 'Permis'], [`#/eleve/${id}/note`, 'Évaluation']], `#/eleve/${id}${onglet === 'seances' ? '' : '/' + onglet}`)}</div>${onglet === 'permis' ? permis(id) : onglet === 'note' ? evaluation(id, true) : seancesEleve(id, `#/carnet/${id}/`)}</div>`);
  },
  carnet(id, sid) {
    const x = eleveDe(id), s = seanceDe(sid); if (!x || !s) return P.classes();
    return coque('classes', tete(`${esc(x.prenom)}, ${esc(titre(s))}`, '', `#/eleve/${id}`) + `<div style="max-width:720px">${carnet(id, s)}</div>`);
  },
  seances() {
    const l = E.seances.filter(s => s.type === U.filtre).sort((a, b) => (a.etat === 'publiee') - (b.etat === 'publiee'));
    return coque('seances', tete('Séances', `<button class="b plein" ${act('nouvelle', U.filtre)}>${ic('plus')}Séance</button>`) + `<div style="margin-bottom:14px">${seg('filtre', [['classique', 'Machines'], ['circuit', 'Circuits']], U.filtre)}</div><div class="grille">${l.map(s => `<a class="pan carte" href="#/seance/${s.id}"><div class="rang serre">${etiquette(s)}${s.etat === 'brouillon' ? '<span class="puce">Brouillon</span>' : ''}${s.auteur === 'ia' ? '<span class="puce">IA</span>' : ''}</div><h2>${esc(titre(s))}</h2><span class="doux">${s.classes.map(c => esc(E.classes.find(x => x.id === c)?.nom)).join(', ') || 'Aucune classe'}</span></a>`).join('')}</div>`);
  },
  seance(id) {
    const s = seanceDe(id); if (!s) return P.seances();
    const v = C.validerSeance(E, s), p = (...k) => ['seances', id, ...k];
    const cote = `<div class="pan pile"><div class="rang">${etiquette(s)}<span class="puce pousse">${s.etat === 'publiee' ? 'Publiée' : 'Brouillon'}</span></div>
      <div><h3 style="margin-bottom:8px">Classes</h3><div class="choix">${E.classes.map(c => `<button aria-pressed="${s.classes.includes(c.id)}" ${act('affecter', id, c.id)}>${esc(c.nom)}</button>`).join('')}</div></div>
      ${v.erreurs.concat(v.avis).map(e => `<span class="doux">${esc(e)}</span>`).join('')}
      <button class="b ${s.etat === 'publiee' ? '' : 'plein'}" ${act('publier', id)}>${s.etat === 'publiee' ? 'Dépublier' : 'Publier'}</button>
      <div class="rang"><button class="b" style="flex:1" ${act('dupliquer', id)}>${ic('copie')}Dupliquer</button><button class="b rond danger" aria-label="Supprimer la séance" ${act('supprimer', id)}>${ic('suppr')}</button></div></div>`;
    let corps = `<div class="pan pile">${champ('Titre', saisie(p('titre'), s.titre, 'texte', 'maxlength="80"'))}${champ('Objectif', saisie(p('objectif'), s.objectif))}</div>`;
    if (s.type === 'classique') {
      corps += `<div class="pan pile">${seg('theme', Object.entries(C.THEMES).map(([k, t]) => [k, t.nom]), s.theme, 'large')}<div class="champs">${champ('Séries', saisie(p('series'), s.series, 'nombre', 'min="1" max="8"'))}${champ('Répétitions', saisie(p('reps'), s.reps, 'nombre', 'min="1" max="50"'))}${champ('Charge %', saisie(p('charge'), s.charge, 'nombre', 'min="10" max="100"'))}${champ('Repos (s)', saisie(p('repos'), s.repos, 'nombre', 'min="0" max="600" step="15"'))}</div></div>
      <div class="pan pile">${inter(p('libre'), s.libre, "L'élève choisit ses ateliers")}${s.libre ? '' : s.ateliers.map((a, i) => atelierChoix(a, i, z => act('zoneS', id, i, z), `data-c="exoS" data-v="${esc(JSON.stringify([id, i]))}"`)).join('')}</div>`;
    } else {
      const f = C.FORMATS[s.format];
      corps += `<div class="pan pile"><div class="champs">${champ('Format', liste(p('format'), Object.entries(C.FORMATS).map(([k, x]) => [k, x.nom]), s.format))}${champ('Durée (min)', saisie(p('duree'), s.duree, 'nombre', 'min="1" max="60"'))}${champ('Paramètre', saisie(p('parametre'), s.parametre))}</div>${inter(p('libre'), s.libre, "L'élève choisit ses exercices")}${inter(p('repsLibres'), s.repsLibres, "L'élève choisit ses répétitions")}</div>`;
      corps += s.niveaux.map((n, i) => `<div class="pan pile"><div class="champs">${champ(`Niveau ${i + 1}`, saisie(p('niveaux', i, 'nom'), n.nom))}${champ('Coefficient', saisie(p('niveaux', i, 'coef'), n.coef, 'nombre', 'step="0.1" min="0.1" max="2"'))}${champ(f.ligne === 'Min' ? 'Minutes' : 'Tours', saisie(p('niveaux', i, 'tours'), n.tours, 'nombre', 'min="1" max="20"'))}</div>${s.libre ? '' : n.exos.map((x, j) => `<div class="rang" style="flex-wrap:nowrap"><input class="nu" style="width:74px;flex:none" aria-label="Répétitions" data-p="${esc(JSON.stringify(p('niveaux', i, 'exos', j, 'reps')))}" data-t="texte" value="${esc(x.reps)}" maxlength="12"><input class="nu" list="exos-c" aria-label="Exercice" data-c="exoC" data-v="${esc(JSON.stringify([id, i, j]))}" value="${esc(nomExo(x))}"></div>`).join('')}</div>`).join('');
      corps += `<div class="rang"><button class="b" ${act('nbExos', id, 1)}>${ic('plus')}Exercice</button><button class="b" ${act('nbExos', id, -1)}>Retirer un exercice</button>${s.niveaux.length < 3 ? `<button class="b" ${act('nbNiv', id, 1)}>${ic('plus')}Niveau</button>` : ''}${s.niveaux.length > 1 ? `<button class="b" ${act('nbNiv', id, -1)}>Retirer un niveau</button>` : ''}</div><datalist id="exos-c">${E.exercices.filter(x => x.module === 'circuit').map(x => `<option value="${esc(x.nom)}">`).join('')}</datalist>`;
    }
    return coque('seances', tete(esc(titre(s)), '', '#/seances') + `<div class="deux"><div class="pile">${corps}</div>${cote}</div>`);
  },
  exos() { return coque('exos', tete('Exercices', `<button class="b plein" ${act('exo')}>${ic('plus')}Exercice</button>`) + bibliotheque()); },
  cours() { return coque('cours', tete('Cours') + cours(true)); },
  designs() {
    return coque('designs', tete('Designs', `<button class="b plein" ${act('design')}>${ic('plus')}Design</button>`) + `<div class="grille">${E.designs.map(d => `<div class="pile" style="gap:8px">${apercu(d)}<div class="rang"><button class="b" ${act('design', d.id)}>${ic('edit')}Modifier</button>${d.auteur === 'ia' ? '<span class="puce">IA</span>' : ''}<span class="doux pousse">${E.classes.filter(c => c.design === d.id).map(c => esc(c.nom)).join(', ')}</span></div></div>`).join('')}</div>`);
  },
  ia() {
    const b = E.seances.filter(s => s.auteur === 'ia' && s.etat === 'brouillon'), racine = document.body.dataset.racine || decodeURIComponent(location.pathname).replace(/^\/(?=[A-Z]:)/i, '').replace(/\/design\/.*$/, ''), commande = `claude mcp add --scope user carnet-muscu -- node "${racine}/src/mcp.mjs"`;
    return coque('ia', tete('IA', `<span class="puce"><span style="width:9px;height:9px;border-radius:50%;background:${EN_LIGNE ? 'var(--ok)' : 'var(--doux)'}"></span>${EN_LIGNE ? 'Connectée' : 'Hors ligne'}</span>`) + `<div class="deux"><div class="pile"><h2>À relire</h2>${b.length ? b.map(s => `<div class="pan rang">${etiquette(s)}<b>${esc(titre(s))}</b><span class="rang pousse"><a class="b" href="#/seance/${s.id}">Ouvrir</a><button class="b plein" ${act('publier', s.id)}>Publier</button></span></div>`).join('') : '<div class="pan vide">Rien à relire</div>'}
    <h2 style="margin-top:10px">Journal</h2>${E.journal.length ? `<div class="defile"><table>${E.journal.slice(-30).reverse().map(j => `<tr><td class="num doux" style="width:110px">${new Date(j.date).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(j.texte)}</td></tr>`).join('')}</table></div>` : '<div class="pan vide">Vide</div>'}</div>
    <div class="pile"><div class="pan"><h2 style="margin-bottom:8px">Accès</h2>${inter(['ia', 'seances'], E.ia.seances, 'Séances')}${inter(['ia', 'design'], E.ia.design, 'Designs')}${inter(['ia', 'eleves'], E.ia.eleves, 'Prénoms des élèves')}</div><div class="pan pile"><h2>Connexion</h2><code>${esc(commande)}</code><button class="b" ${act('copier', commande)}>${ic('copie')}Copier</button></div></div></div>`);
  },
};

/* ---------- morceaux communs prof et élève ---------- */
const atelierChoix = (a, i, zone, exo) => `<div class="pile" style="gap:8px"><h3>Atelier ${i + 1}</h3><div class="choix">${C.ZONES.map(z => `<button aria-pressed="${a?.zone === z}" ${zone(z)}>${z}</button>`).join('')}</div>${a?.zone ? `<select class="nu" aria-label="Exercice" ${exo}>${opts(E.exercices.filter(x => x.module === 'classique' && x.zone === a.zone).map(x => [x.id, x.nom + (x.dur ? ' ' + '•'.repeat(x.dur) : '')]), a.exo, 'Exercice…')}</select>` : ''}</div>`;

function seancesEleve(id, vers) {
  const c = C.classeDe(E, id), l = C.seancesDe(E, c.id), pts = C.pointsEleve(E, id), n = C.palier(pts);
  const tot = l.some(s => s.type === 'circuit') ? `<div class="pan rang"><div class="score"><span class="gros num">${pts}</span><b>pts</b></div><div class="pousse" style="width:150px">${barre(n, 4, '--c:var(--a)')}</div></div>` : '';
  return `<div class="pile">${tot}${l.map(s => { const k = E.carnets[`${id}/${s.id}`]; return `<a class="pan carte" href="${vers}${s.id}"><div class="rang">${etiquette(s)}${k && s.type === 'circuit' ? `<b class="pousse num">${C.pointsCircuit(s, k).total} pts</b>` : ''}</div><h2>${esc(titre(s))}</h2>${barre(...disques(s, k), coulSeance(s, k))}</a>`; }).join('') || '<div class="pan vide">Aucune séance</div>'}</div>`;
}
function ressentis(type, val, cle) {
  return Object.entries(C.RESSENTIS[type]).map(([k, [nom, mots]]) => `<div><h3 style="margin-bottom:6px">${nom}</h3><div class="choix r">${mots.map((m, i) => `<button aria-pressed="${val?.[k] === i}" style="--k:${['#F5988F', '#FFB877', '#FFDB70', '#A9DDB0', '#7FD0A0'][mots.length === 5 ? i : i + (i === 3 ? 1 : 0)]}" ${act('poser', [...cle, k], val?.[k] === i ? null : i)}>${m}</button>`).join('')}</div></div>`).join('');
}
const horloge = (cle, sec) => {
  const ici = chrono.cle === cle, r = ici ? resteChrono() : sec;
  return `<div class="pan chrono"><span class="gros num" data-chrono="${cle}">${mmss(r)}</span><button class="b plein rond pousse" aria-label="${ici && chrono.fin ? 'Pause' : 'Démarrer'}" ${act('chrono', cle, sec)}>${ic(ici && chrono.fin ? 'pause' : 'lire')}</button><button class="b rond" aria-label="Remettre à zéro" ${act('zero')}>${ic('zero')}</button></div>`;
};
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const resteChrono = () => chrono.fin ? Math.max(0, Math.ceil((chrono.fin - Date.now()) / 1000)) : chrono.reste;

function carnet(id, s) {
  const cle = `${id}/${s.id}`, c = E.carnets[cle] || {}, p = (...k) => ['carnets', cle, ...k];
  if (s.type === 'classique') {
    const th = c.theme || s.theme, d = { ...C.THEMES[th].defaut, ...(th === s.theme ? s : {}), ...Object.fromEntries(['series', 'reps', 'charge', 'repos'].filter(k => c[k] != null).map(k => [k, c[k]])) };
    const reglages = s.libre ? `<div class="pan pile">${`<div class="seg large">${Object.entries(C.THEMES).map(([k, t]) => `<button aria-pressed="${k === th}" ${act('themeEleve', cle, k)}>${t.nom}</button>`).join('')}</div>`}<div class="champs" style="grid-template-columns:repeat(4,1fr)">${[['series', 'Séries', 8], ['reps', 'Répét.', 50], ['charge', 'Charge %', 100], ['repos', 'Repos s', 600]].map(([k, t, m]) => champ(t, saisie(p(k), d[k], 'nombre', `min="${k === 'repos' ? 0 : 1}" max="${m}"`))).join('')}</div></div>`
      : `<div class="pan rang" style="justify-content:space-between">${[[d.series, 'séries'], [d.reps, 'répét.'], [d.charge + ' %', 'charge'], [min(d.repos), 'repos']].map(([a, b]) => `<div><div class="gros num" style="font-size:20px">${a}</div><span class="doux">${b}</span></div>`).join('')}</div>`;
    return `<div class="pile">${barre(...disques({ ...s, series: d.series }, c), coulTheme(th))}${reglages}${horloge(cle, d.repos)}${range(3).map(i => {
      const a = { ...(s.libre ? {} : s.ateliers[i]), ...(c.ateliers?.[i] || {}) }, x = exoDe(a.exo), rm = E.permis[id]?.[a.exo]?.rm;
      return `<div class="pan pile">${s.libre ? atelierChoix(a, i, z => act('zoneE', cle, i, z), `data-c="exoE" data-v="${esc(JSON.stringify([cle, i]))}"`) : `<h3>Atelier ${i + 1}</h3>`}${x ? `<button class="exo" ${act('fiche', x.id)}>${vig(x)}<span><b class="gros" style="font-size:18px">${esc(x.nom)}</b><br><span class="doux">${esc(x.muscles.join(', '))}</span></span></button><div class="rang"><span class="gros num kg">${rm ? C.chargeDeTravail(rm, d.charge) + ' kg' : ''}</span>${rm ? `<span class="doux">${d.charge} % de ${rm} kg</span>` : `<button class="b" ${act('max', id, x.id)}>Ma charge max</button>`}</div>
      <div class="crit"><span></span>${['Posture', 'Ampli.', 'Rythme', 'Respi.', 'Symét.'].map(t => `<span>${t}</span>`).join('')}${range(d.series).map(k => `<span class="s">Série ${k + 1}</span>${range(5).map(m => bouton(a.series?.[k]?.[m], `${C.CRITERES[m]}, série ${k + 1}`, 'critere', cle, i, k, m)).join('')}`).join('')}</div>
      ${ressentis('classique', a, p('ateliers', i))}<div><h3 style="margin-bottom:6px">À modifier</h3><div class="choix">${C.MODIFS.map((m, k) => `<button aria-pressed="${a.modif === k}" ${act('poser', p('ateliers', i, 'modif'), a.modif === k ? null : k)}>${m}</button>`).join('')}</div></div>` : ''}</div>`;
    }).join('')}</div>`;
  }
  const f = C.FORMATS[s.format], ni = c.niveau ?? 0, niv = s.niveaux[ni] || s.niveaux[0], r = C.pointsCircuit(s, c), n = niv.exos.length, col = f.recup || f.chrono;
  const exo = j => ({ ...niv.exos[j], ...(c.exos?.[j] || {}) }), cl = C.classeDe(E, id);
  return `<div class="pile">${barre(...disques(s, c), '--c:var(--p)')}
  <div class="pan rang"><div class="score"><span class="gros num">${r.total}</span><b>pts</b></div><div class="pousse doux num" style="text-align:right">${r.pts} + ${r.bonus} bonus × ${String(r.coef).replace('.', ',')}<br>${r.norep} no rep</div></div>
  ${horloge(cle, s.duree * 60)}
  <div class="pan pile">${s.niveaux.length > 1 ? `<div class="seg large">${s.niveaux.map((x, i) => `<button aria-pressed="${i === ni}" ${act('poser', p('niveau'), i)}>${esc(x.nom)}</button>`).join('')}</div>` : ''}${champ('Coach', liste(p('coach'), cl.eleves.filter(x => x.id !== id).map(x => x.prenom), c.coach, 'Personne'))}
  ${s.libre || s.repsLibres ? range(n).map(j => `<div class="pile" style="gap:6px"><div class="rang" style="flex-wrap:nowrap"><input class="nu" style="width:74px;flex:none" aria-label="Répétitions" placeholder="Rép." maxlength="12" data-p="${esc(JSON.stringify(p('exos', j, 'reps')))}" data-t="texte" value="${esc(exo(j).reps)}">${s.libre ? `<select class="nu" aria-label="Exercice" data-p="${esc(JSON.stringify(p('exos', j, 'exo')))}" data-t="texte"><option value="">Exercice…</option>${C.FAMILLES.map(z => `<optgroup label="${z}">${opts(E.exercices.filter(x => x.module === 'circuit' && x.zone === z).map(x => [x.id, x.nom]), exo(j).exo)}</optgroup>`).join('')}</select>` : `<b>${esc(nomExo(exo(j)))}</b>`}</div>${s.libre ? `<select class="nu" aria-label="Effet recherché" data-p="${esc(JSON.stringify(p('exos', j, 'effet')))}" data-t="texte">${opts(['mus', 'res', 'car'].flatMap(k => C.RESSENTIS.circuit[k][1].map(m => `${C.RESSENTIS.circuit[k][0]} : ${m}`)), exo(j).effet, 'Effet recherché…')}</select>` : ''}</div>`).join('') : ''}</div>
  <div class="pan circuit" style="grid-template-columns:34px repeat(${n},minmax(0,1fr))${col ? ' minmax(0,1fr)' : ''}"><span></span>${range(n).map(j => `<button class="t" ${exo(j).exo ? act('fiche', exo(j).exo) : ''}><b class="num">${esc(exo(j).reps || '?')}</b>${esc(nomExo(exo(j)) || 'Exercice ' + (j + 1))}</button>`).join('')}${col ? `<span class="t">${f.recup ? 'Récup' : 'Chrono'}</span>` : ''}
  ${range(niv.tours).map(l => `<b class="num">${l + 1}</b>${range(n).map(j => f.alterne && l % n !== j ? '<span></span>' : bouton(c.cases?.[`${l}-${j}`], `${f.ligne} ${l + 1}, ${nomExo(exo(j))}`, 'case', cle, `${l}-${j}`)).join('')}${f.recup ? `<select class="nu" style="padding:0 3px;font-size:13px" aria-label="Récupération, minute ${l + 1}" data-p="${esc(JSON.stringify(p('cases', `${l}-r`)))}" data-t="texte">${opts(C.RECUPS, c.cases?.[`${l}-r`], '')}</select>` : f.chrono ? `<input class="nu num" style="padding:0 6px" placeholder="0:00" maxlength="6" aria-label="Temps, tour ${l + 1}" data-p="${esc(JSON.stringify(p('cases', `${l}-r`)))}" data-t="texte" value="${esc(c.cases?.[`${l}-r`])}">` : ''}`).join('')}</div>
  <div class="pan pile">${ressentis('circuit', c.bilan, p('bilan'))}</div></div>`;
}
const COURT = { pos: 'POS', ampl: 'AMPL', ryth: 'RYTH', sym: 'SYM' };
const bouton = (v, nom, ...a) => `<button class="v ${v === 1 || v === 'ok' ? 'ok' : v === 0 || C.NOREP[v] ? 'ko' : ''}" aria-label="${esc(nom)} : ${v === 1 || v === 'ok' ? 'réussi' : C.NOREP[v] || (v === 0 ? 'à revoir' : 'vide')}" ${act(...a)}>${v === 1 || v === 'ok' ? ic('ok') : v === 0 ? '✕' : COURT[v] || ''}</button>`;

function permis(id) {
  const mien = E.permis[id] || {}, l = Object.keys(mien).map(exoDe).filter(Boolean);
  return `<div class="pile"><select class="nu" aria-label="Ajouter un exercice" data-c="permis+" data-v="${esc(JSON.stringify([id]))}"><option value="">+ Exercice</option>${C.ZONES.slice(0, 4).map(z => `<optgroup label="${z}">${opts(E.exercices.filter(x => x.module === 'classique' && x.zone === z && !mien[x.id]).map(x => [x.id, x.nom]))}</optgroup>`).join('')}</select>${l.map(x => {
    const m = mien[x.id];
    return `<div class="pan pile"><div class="exo">${vig(x)}<div class="pile" style="gap:8px"><b class="gros" style="font-size:18px">${esc(x.nom)}</b><div class="rang">${C.permisValide(m) ? `<span class="sceau">${ic('permis')}Permis validé</span>` : '<span class="doux">À valider</span>'}<button class="b pousse num" ${act('max', id, x.id)}>${m.rm ? m.rm + ' kg max' : 'Charge max'}</button></div></div></div>
    ${C.CRITERES.map((n, i) => `<div class="rang" style="flex-wrap:nowrap"><div style="flex:1"><h3>${n}</h3><span class="doux">${esc(x.criteres[i])}</span></div><div style="width:52px;flex:none">${bouton(m.crit?.[i], n, 'permis', id, x.id, i)}</div></div>`).join('')}</div>`;
  }).join('')}</div>`;
}
function evaluation(id, prof) {
  return `<div class="pile">${['classique', 'circuit'].map(m => { const n = C.note(E, id, m), v = E.evals[id]?.[m] || {}; return `<div class="pan pile"><div class="rang"><h2>${m === 'classique' ? 'Machines' : 'Circuit'}</h2><span class="pousse num"><b class="gros" style="font-size:24px">${n.total}</b> / ${n.max}</span></div>${C.EVALS[m].map((b, bi) => `<div class="rang"><h3>${b.nom}</h3><span class="doux pousse num">${n.blocs[bi].pts} / ${b.max}</span></div>${b.lignes.map(([k, t, niveaux]) => { const sug = C.suggestion(E, id, m, k); return `<div><span class="doux">${t}</span><div class="niv" style="margin-top:5px">${niveaux.map((d, i) => `<button ${prof ? act('poser', ['evals', id, m, k], v[k] === i + 1 ? null : i + 1) : 'disabled'} aria-pressed="${v[k] === i + 1}" class="${prof && sug === i + 1 && v[k] !== sug ? 'sug' : ''}" ${sug === i + 1 ? 'title="Selon le carnet"' : ''}><b>${i + 1}</b>${esc(d)}</button>`).join('')}</div></div>`; }).join('')}`).join('')}</div>`; }).join('')}</div>`;
}
function bibliotheque() {
  const circuit = U.filtre === 'circuit', zones = circuit ? C.FAMILLES : C.ZONES, q = U.q.toLowerCase();
  const l = E.exercices.filter(x => x.module === U.filtre && (!U.zone || x.zone === U.zone) && (!q || `${x.nom} ${x.muscles}`.toLowerCase().includes(q)));
  return `<div class="pile"><div class="rang">${seg('filtre', [['classique', 'Machines'], ['circuit', 'Circuits']], U.filtre)}<input class="nu" style="max-width:220px" type="search" aria-label="Chercher" placeholder="Chercher" data-u="q" value="${esc(U.q)}"></div><div class="choix">${zones.map(z => `<button aria-pressed="${U.zone === z}" ${act('zone', z)}>${z}</button>`).join('')}</div><div class="grille" style="grid-template-columns:repeat(auto-fill,minmax(158px,1fr))">${l.map(x => `<button class="pan pile" style="gap:8px;padding:10px;align-content:start" ${act('fiche', x.id)}>${vig(x)}<b>${esc(x.nom)}</b><span class="doux" style="font-size:13px">${esc(x.muscles.join(', '))}</span></button>`).join('') || '<div class="vide">Rien</div>'}</div></div>`;
}
function cours(prof) {
  const k = E.cours, T = Object.entries(C.THEMES), ed = (...c) => prof ? `contenteditable="plaintext-only" role="textbox" data-p="${esc(JSON.stringify(['cours', ...c]))}"` : '';
  const li = (cle, t) => `<div class="pan"><h2 style="margin-bottom:10px">${t}</h2><ul>${k[cle].map((x, i) => `<li ${ed(cle, i)}>${esc(x)}</li>`).join('')}</ul></div>`;
  const plage = ([a, b], u = '') => `${a} à ${b}${u}`;
  return `<div class="pile"><div class="pan" style="font-size:17px" ${ed('definition')}>${esc(k.definition)}</div><div class="grille">${T.map(([i, t]) => `<div class="pan pile" style="${coulTheme(i)};border-top:6px solid var(--c)"><h2 style="font-size:21px;color:var(--c)">${t.nom}</h2><span ${ed('objectifs', i)}>${esc(k.objectifs[i])}</span><table>${[['Charge', plage(t.charge, ' %')], ['Séries', plage(t.series)], ['Répétitions', plage(t.reps)], ['Récup', `${min(t.repos[0])} à ${min(t.repos[1])}`], ['Exécution', t.execution]].map(([a, b]) => `<tr><td class="doux" style="padding-left:0">${a}</td><td class="num" style="padding-right:0;text-align:right"><b>${b}</b></td></tr>`).join('')}</table>${[['psy', 'Tête'], ['mus', 'Muscles'], ['car', 'Cœur']].map(([r, n]) => `<div><h3>${n}</h3><span class="doux" ${ed('ressentis', r, i)}>${esc(k.ressentis[r][i])}</span></div>`).join('')}</div>`).join('')}</div>
  <div class="grille" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))">${li('corps', 'Mon corps')}${li('apprendre', "J'apprends à")}${li('attendus', 'Attendus')}${li('concret', 'Concrètement')}</div><div class="defile"><table><tr><th>Paramètre</th><th>Mesure</th><th>Exemple</th></tr>${k.parametres.map((l, i) => `<tr>${l.map((x, j) => `<td ${ed('parametres', i, j)}>${esc(x)}</td>`).join('')}</tr>`).join('')}</table></div></div>`;
}

/* ---------- vue élève ---------- */
function telephone(page, dedans, t, retour) {
  const c = C.classeDe(E, U.moi), d = designDe(c);
  return `<div class="tel motif-${d.motif}"><header class="casque">${retour ? `<a class="retour" href="${retour}" aria-label="Retour">${ic('retour')}</a>` : ''}<h1>${esc(t)}</h1>${retour ? '' : `<select aria-label="Élève" data-u="moi">${E.classes.map(k => `<optgroup label="${esc(k.nom)}">${opts(k.eleves.map(x => [x.id, x.prenom]), U.moi)}</optgroup>`).join('')}</select><a class="retour" href="#/classes" aria-label="Vue prof" ${act('role', 'prof')}>${ic('classes')}</a>`}</header><div class="corps">${dedans}</div>
  <nav class="onglets-bas">${[['', 'seances', 'Séances'], ['permis', 'permis', 'Permis'], ['exos', 'exos', 'Exercices'], ['cours', 'cours', 'Cours'], ['note', 'note', 'Niveau']].map(([k, i, n]) => `<a href="#/moi${k ? '/' + k : ''}" class="${page === k ? 'ici' : ''}">${ic(i)}${n}</a>`).join('')}</nav></div>`;
}
function moi(page = '', sid) {
  const x = eleveDe(U.moi); if (!x) return telephone('', '<div class="pan vide">Aucun élève</div>', 'Carnet');
  if (page === 'carnet' && seanceDe(sid)) return telephone('', carnet(x.id, seanceDe(sid)), titre(seanceDe(sid)), '#/moi');
  if (page === 'permis') return telephone(page, permis(x.id), 'Mes permis');
  if (page === 'exos') return telephone(page, bibliotheque(), 'Exercices');
  if (page === 'cours') return telephone(page, cours(false), 'Cours');
  if (page === 'note') return telephone(page, evaluation(x.id, false), 'Mon niveau');
  return telephone('', seancesEleve(x.id, '#/moi/carnet/'), 'Mes séances');
}

/* ---------- fenêtres ---------- */
function fenetre(dedans, enregistrer) {
  const d = document.createElement('dialog'); d.innerHTML = `<form method="dialog" class="pile">${dedans}<div class="rang"><button class="b pousse" value="">Fermer</button>${enregistrer ? '<button class="b plein" value="ok">Enregistrer</button>' : ''}</div></form>`;
  ($('.tel') || document.body).append(d); d.showModal();
  // Entrée dans un champ enregistre, elle ne ferme pas sans rien garder.
  d.addEventListener('keydown', e => { if (e.key === 'Enter' && enregistrer && e.target.matches('input')) { e.preventDefault(); $('[value=ok]', d).click(); } });
  $('form', d).addEventListener('submit', e => { if (e.submitter?.value === 'ok' && enregistrer(new FormData(e.target)) === false) e.preventDefault(); });
  d.addEventListener('close', () => { d.remove(); dessiner(); });
  return d;
}
const chp = (nom, t, v = '', plus = '') => champ(t, `<input name="${nom}" value="${esc(v)}" ${plus}>`);
const A = {
  poser: (c, v) => poser(c, v), role: r => { U.role = r; }, onglet: o => { U.onglet = o; dessiner(); }, aller: h => { location.hash = h; },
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
  nouvelle(t) { const s = C.uneSeance(t); poser(['seances', s.id], s, false); location.hash = `#/seance/${s.id}`; },
  theme(t) { const s = seanceDe(location.hash.split('/')[2]); poser(['seances', s.id], { ...s, theme: t, ...C.THEMES[t].defaut }); },
  affecter(id, c) { const s = seanceDe(id); poser(['seances', id, 'classes'], s.classes.includes(c) ? s.classes.filter(x => x !== c) : [...s.classes, c]); },
  publier(id) { const s = seanceDe(id), v = C.validerSeance(E, s); if (s.etat === 'publiee') return poser(['seances', id, 'etat'], 'brouillon'); if (v.erreurs.length) return dire(v.erreurs[0]); if (!s.classes.length) return dire('Choisis une classe'); poser(['seances', id, 'etat'], 'publiee'); dire('Publiée'); },
  dupliquer(id) { const s = JSON.parse(JSON.stringify(seanceDe(id))); s.id = C.id('s'); s.titre = `${titre(s)} (copie)`.slice(0, 80); s.etat = 'brouillon'; s.auteur = 'prof'; poser(['seances', s.id], s, false); location.hash = `#/seance/${s.id}`; },
  supprimer(id) { const n = Object.keys(E.carnets).filter(k => k.endsWith('/' + id)), d = fenetre(`<h2>Supprimer cette séance${n.length ? ` et ${n.length} carnets` : ''} ?</h2><button type="button" class="b danger">Supprimer</button>`); $('.danger', d).addEventListener('click', () => { n.forEach(k => poser(['carnets', k], null, false)); poser(['seances', id], null, false); d.close(); location.hash = '#/seances'; }); },
  zoneS: (id, i, z) => poser(['seances', id, 'ateliers', i], { zone: z }), zoneE: (cle, i, z) => poser(['carnets', cle, 'ateliers', i], { zone: z }),
  themeEleve: (cle, t) => { const c = { ...(E.carnets[cle] || {}), theme: t }; for (const k of ['series', 'reps', 'charge', 'repos']) delete c[k]; poser(['carnets', cle], c); },
  nbExos(id, d) { const s = seanceDe(id), n = s.niveaux[0].exos.length + d; if (n < 1 || n > 6) return; poser(['seances', id, 'niveaux'], s.niveaux.map(x => ({ ...x, exos: d > 0 ? [...x.exos, { nom: '', reps: '' }] : x.exos.slice(0, n) }))); },
  nbNiv(id, d) { const s = seanceDe(id), l = s.niveaux; poser(['seances', id, 'niveaux'], d > 0 ? [...l, { ...JSON.parse(JSON.stringify(l.at(-1))), nom: `Niveau ${l.length + 1}` }] : l.slice(0, -1)); },
  critere(cle, i, k, m) {
    const [id, sid] = cle.split('/'), s = seanceDe(sid), v = E.carnets[cle]?.ateliers?.[i]?.series?.[k]?.[m];
    if (!s.libre && !E.carnets[cle]?.ateliers?.[i]?.exo) poser(['carnets', cle, 'ateliers', i], { ...s.ateliers[i], ...(E.carnets[cle]?.ateliers?.[i] || {}) }, false);
    poser(['carnets', cle, 'ateliers', i, 'series', k, m], v === 1 ? 0 : v === 0 ? null : 1);
  },
  case(cle, k) { const o = [undefined, 'ok', 'pos', 'ampl', 'ryth', 'sym'], v = E.carnets[cle]?.cases?.[k]; poser(['carnets', cle, 'cases', k], o[(o.indexOf(v) + 1) % o.length]); },
  permis(id, x, i) { const v = E.permis[id][x].crit?.[i]; poser(['permis', id, x, 'crit', i], v === 1 ? 0 : v === 0 ? null : 1); },
  max(id, x) {
    const d = fenetre(`<h2>${esc(exoDe(x).nom)}</h2><div class="champs">${chp('kg', 'Charge (kg)', E.permis[id]?.[x]?.rm || '', 'type="number" min="1" max="400" step="0.5" required')}${chp('reps', 'Répétitions', 1, 'type="number" min="1" max="15" required')}</div><div class="score"><span class="gros num" data-rm></span><b>kg max</b></div>`, f => { const rm = C.chargeMax(f.get('kg'), f.get('reps')); if (!rm) return false; poser(['permis', id, x], { crit: [], ...(E.permis[id]?.[x] || {}), rm }); });
    const calc = () => { const f = new FormData($('form', d)); $('[data-rm]', d).textContent = C.chargeMax(f.get('kg'), f.get('reps')) || 0; }; d.addEventListener('input', calc); calc();
  },
  fiche(id) { const x = exoDe(id), c = x.criteres.some(Boolean), d = fenetre(`<div class="rang"><h2 style="font-size:22px">${esc(x.nom)}</h2><span class="puce pousse">${esc(x.zone)}</span></div>${x.img ? `<img class="vig" style="aspect-ratio:16/9" src="img/${esc(x.img)}.webp" alt="">` : ''}<div class="rang serre">${x.muscles.map(m => `<span class="puce">${esc(m)}</span>`).join('')}</div><ul>${x.rea.map(r => `<li>${esc(r)}</li>`).join('')}</ul>${c ? C.CRITERES.map((n, i) => `<div><h3>${n}</h3><span class="doux">${esc(x.criteres[i])}</span></div>`).join('') : ''}${U.role === 'prof' ? '<button type="button" class="b" data-mod>Modifier</button>' : ''}`); $('[data-mod]', d)?.addEventListener('click', () => { d.close(); A.exo(id); }); },
  exo(id) {
    const x = exoDe(id) || { module: U.filtre, zone: U.zone, nom: '', muscles: [], rea: [], criteres: ['', '', '', '', ''] };
    fenetre(`<h2>Exercice</h2>${chp('nom', 'Nom', x.nom, 'required maxlength="60"')}${champ('Zone', `<select name="zone">${opts(x.module === 'circuit' ? C.FAMILLES : C.ZONES, x.zone)}</select>`)}${chp('muscles', 'Muscles, séparés par des virgules', x.muscles.join(', '))}${champ('Réalisation, une ligne par consigne', `<textarea name="rea" style="height:96px">${esc(x.rea.join('\n'))}</textarea>`)}${x.module === 'classique' ? C.CRITERES.map((n, i) => chp('c' + i, n, x.criteres[i])).join('') : ''}`, f => {
      const nom = f.get('nom').trim(); if (!nom) return false; const n = { dur: 0, img: '', ...x, id: id || C.id('x'), nom, zone: f.get('zone'), muscles: f.get('muscles').split(',').map(v => v.trim()).filter(Boolean), rea: f.get('rea').split('\n').map(v => v.trim()).filter(Boolean), criteres: C.CRITERES.map((_, i) => f.get('c' + i) || '') }; poser(['exercices', n.id], n);
    });
  },
  design(id) {
    const s = E.designs.find(x => x.id === id) || { ...E.designs[0], id: C.id('d'), nom: 'Nouveau', auteur: 'prof' }, libre = id && E.designs.length > 1;
    const lire = f => ({ ...s, nom: f.get('nom').trim(), couleurs: Object.fromEntries(Object.keys(s.couleurs).map(k => [k, f.get(k)])), rayon: +f.get('rayon'), largeur: +f.get('largeur'), motif: f.get('motif') });
    const d = fenetre(`<div data-ap></div>${chp('nom', 'Nom', s.nom, 'required maxlength="40"')}<div class="coul">${[['principale', 'Principale'], ['accent', 'Accent'], ['fond', 'Fond'], ['surface', 'Surface'], ['texte', 'Texte']].map(([k, t]) => `<label>${t}<input type="color" name="${k}" value="${s.couleurs[k]}"></label>`).join('')}</div><div class="champs">${chp('rayon', 'Arrondi', s.rayon, 'type="range" min="0" max="24" style="padding:0"')}${chp('largeur', 'Largeur des titres', s.largeur, 'type="range" min="75" max="125" style="padding:0"')}${champ('Motif', `<select name="motif">${opts([['uni', 'Uni'], ['mouchete', 'Moucheté'], ['rayures', 'Rayures'], ['grille', 'Grille']], s.motif)}</select>`)}</div><span class="doux" data-er></span>${libre ? '<button type="button" class="b danger">Supprimer</button>' : ''}`, f => { const n = lire(f); if (C.validerDesign(n).length) return false; poser(['designs', n.id], n); });
    const voir = () => { const n = lire(new FormData($('form', d))); $('[data-ap]', d).innerHTML = apercu(n); $('[data-er]', d).textContent = C.validerDesign(n)[0] || ''; }; d.addEventListener('input', voir); voir();
    $('.danger', d)?.addEventListener('click', () => { const r = E.designs.find(x => x.id !== id).id; E.classes.filter(c => c.design === id).forEach(c => poser(['classes', c.id, 'design'], r, false)); poser(['designs', id], null); d.close(); });
  },
  copier(t) { navigator.clipboard?.writeText(t).then(() => dire('Copié'), () => dire('Copie refusée')); },
  chrono(cle, sec) { if (chrono.cle !== cle) chrono = { cle, fin: 0, reste: sec }; if (chrono.fin) chrono = { cle, fin: 0, reste: resteChrono() }; else chrono = { cle, fin: Date.now() + (chrono.reste || sec) * 1000, reste: 0 }; dessiner(); },
  zero() { chrono = { fin: 0, reste: 0, cle: '' }; dessiner(); },
};
const prenoms = t => String(t || '').split(/\n|;/).map(x => x.trim()).filter(Boolean).map(prenom => ({ id: C.id('x'), prenom: prenom.slice(0, 40) }));
function effacer(id) { Object.keys(E.carnets).filter(k => k.startsWith(id + '/')).forEach(k => poser(['carnets', k], null, false)); poser(['permis', id], null, false); poser(['evals', id], null, false); }
/** Listes dont le changement fait plus qu'écrire une valeur. */
const CH = {
  exoS: ([id, i], v) => poser(['seances', id, 'ateliers', i, 'exo'], v || null), exoE: ([cle, i], v) => { const a = E.carnets[cle]?.ateliers?.[i]; poser(['carnets', cle, 'ateliers', i], v ? { zone: a?.zone, exo: v } : { zone: a?.zone }); },
  exoC: ([id, i, j], v) => { const x = E.exercices.find(y => y.module === 'circuit' && y.nom.toLowerCase() === v.trim().toLowerCase()), a = seanceDe(id).niveaux[i].exos[j]; poser(['seances', id, 'niveaux', i, 'exos', j], { reps: a.reps, nom: x?.nom || v.trim(), ...(x ? { exo: x.id } : {}) }); },
  'permis+': ([id], v) => { if (v) poser(['permis', id, v], { crit: [] }); },
};

/* ---------- moteur ---------- */
let avant = '';
function dessiner() {
  if ($('dialog[open]')) return;
  const [, page = 'classes', ...r] = location.hash.replace(/^#/, '').split('/').map(decodeURIComponent);
  U.role = page === 'moi' ? 'eleve' : 'prof';
  if (!E.etablissements.some(x => x.id === U.etab)) U.etab = E.etablissements[0]?.id || '';
  if (!eleveDe(U.moi)) U.moi = E.classes.find(c => c.eleves.length)?.eleves[0].id || '';
  const f = document.activeElement, cle = f && f !== document.body ? ['data-a', 'data-v', 'data-p', 'data-u', 'data-c'].map(a => f.getAttribute(a) != null ? `[${a}="${CSS.escape(f.getAttribute(a))}"]` : '').join('') : '';
  const defs = [...document.querySelectorAll('.defile')].map(x => x.scrollLeft), y = scrollY;
  $('#app').innerHTML = page === 'moi' ? moi(...r) : (P[page] || P.classes)(...r);
  const d = U.role === 'eleve' ? designDe(C.classeDe(E, U.moi)) : null;
  document.body.className = d ? 'eleve' + sombre(d) : ''; document.body.style.cssText = d ? styleDesign(d) : '';
  if (avant === location.hash) { document.querySelectorAll('.defile').forEach((x, i) => { x.scrollLeft = defs[i] || 0; }); scrollTo(0, y); if (cle) $(cle)?.focus({ preventScroll: true }); } else scrollTo(0, 0);
  avant = location.hash; retenirU();
}
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) A[b.dataset.a](...JSON.parse(b.dataset.v)); });
document.addEventListener('change', e => {
  const t = e.target, { p, u, c } = t.dataset;
  if (c) return CH[c](JSON.parse(t.dataset.v), t.value);
  if (u === 'etab' && t.value === '+') { t.value = U.etab; return A.etab(); }
  if (u) { U[u] = t.value; if (u === 'etab') location.hash = '#/classes'; return dessiner(); }
  if (!p || t.isContentEditable) return;
  if (t.dataset.t === 'nombre') { if (t.value === '' || !t.checkValidity()) { dire(t.validationMessage || 'Valeur attendue'); return dessiner(); } return poser(JSON.parse(p), +t.value); }
  poser(JSON.parse(p), t.value || (JSON.parse(p)[0] === 'carnets' ? null : ''));
});
document.addEventListener('input', e => { if (e.target.dataset.u === 'q') { U.q = e.target.value; const n = e.target.selectionStart; dessiner(); const i = $('[data-u=q]'); i.focus(); i.setSelectionRange(n, n); } });
document.addEventListener('focusout', e => { const t = e.target; if (t.isContentEditable && t.dataset.p) { const c = JSON.parse(t.dataset.p), v = t.textContent.trim(); let o = E; c.forEach(k => { o = o[k]; }); if (v !== o) poser(c, v, false); } });
addEventListener('hashchange', dessiner);
setInterval(() => { const h = document.querySelector('[data-chrono]'); if (!chrono.fin) return; const r = resteChrono(); if (h?.dataset.chrono === chrono.cle) h.textContent = mmss(r); if (!r) { chrono = { fin: 0, reste: 0, cle: '' }; navigator.vibrate?.([200, 100, 200]); dire('Terminé'); dessiner(); } }, 250);

(async () => {
  U = { ...U, ...(memoire.lire(CLE + '-ui') || {}) };
  if (EN_LIGNE) {
    // Attend mes écritures en cours, et recommence si une autre est partie entre-temps.
    const charger = async () => { let f; do { f = file; await f; const n = await (await fetch('/api/etat')).json(); if (f === file) E = n; } while (f !== file); };
    await charger();
    new EventSource('/api/flux').onmessage = async m => {
      if (JSON.parse(m.data).client === MOI) return;
      await charger(); const a = document.activeElement;
      if (!a?.isContentEditable && !a?.matches('input:not([type=color]),textarea')) dessiner();
    };
  } else E = memoire.lire(CLE) || C.depart(CATALOGUE);
  dessiner();
})();
