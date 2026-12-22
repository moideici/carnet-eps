// Règles et opérations du carnet. Partagé par la page (navigateur) et par le MCP (Node) : aucune dépendance à l'un ou à l'autre.
(() => {
const THEMES = {
  endurance: { nom: 'Endurance', charge: [40, 60], series: [4, 6], reps: [15, 25], repos: [30, 60], execution: 'Dynamique', defaut: { series: 4, reps: 18, charge: 60, repos: 60 } },
  volume: { nom: 'Volume', charge: [65, 80], series: [4, 6], reps: [8, 12], repos: [60, 120], execution: 'Lente, maîtrisée', defaut: { series: 4, reps: 12, charge: 75, repos: 120 } },
  force: { nom: 'Force', charge: [80, 100], series: [3, 4], reps: [1, 7], repos: [180, 300], execution: 'Lente, intention forte', defaut: { series: 3, reps: 6, charge: 85, repos: 180 } },
};
const CRITERES = ['Posture', 'Amplitude', 'Rythme', 'Respiration', 'Symétrie'];
// Dans l'Excel, le permis ne dépend que de posture, amplitude et symétrie.
const CRITERES_PERMIS = [0, 1, 4];
const ZONES = ['Bas du corps', 'Bras', 'Haut antérieur', 'Haut postérieur', 'Cardio'];
const FAMILLES = ['Squat', 'Fente', 'Poussées', 'Tirages', 'Chaîne postérieure', 'Gainage', 'Abdominaux', 'Corde à sauter', 'Cardio', 'Déplacements'];
// Du plus dur au plus facile.
const RESSENTIS = {
  classique: {
    psy: ['Psychologique', ['Lassé', 'Éprouvé', 'Combatif', 'Déterminé', 'Concentré']],
    mus: ['Musculaire', ['Saturé', 'Congestionné', 'Sollicité', 'Confortable']],
    car: ['Cardiaque', ['Haletant', 'Saccadé', 'Accéléré', 'Contrôlé']],
  },
  circuit: {
    psy: ['Psychologique', ['Découragé', 'Exigeant', 'Maîtrisé', 'Motivé']],
    res: ['Respiratoire', ['À bout', 'Essoufflé', 'Accéléré', 'Fluide']],
    mus: ['Musculaire', ['Saturé', 'Lourd', 'Sollicité', 'Confortable']],
    car: ['Cardiaque', ['À bloc', 'Élevé', 'Contrôlé', 'Très contrôlé']],
  },
};
const MODIFS = ['La charge', 'Les répétitions', 'Le repos', "L'intensité", 'Rien'];
const NOREP = { pos: 'Posture', ampl: 'Amplitude', ryth: 'Rythme', sym: 'Symétrie' };
const RECUPS = ['15/20 s', '10/14 s', '−9 s'];
const FORMATS = {
  amrap: { nom: 'AMRAP', ligne: 'Tour', pts: 1, coefSur: 'bonus' },
  emom: { nom: 'EMOM', ligne: 'Min', pts: 1, coefSur: 'bonus', recup: true },
  emom_alterne: { nom: 'EMOM alterné', ligne: 'Min', pts: 1, coefSur: 'total', recup: true, alterne: true },
  for_time: { nom: 'FOR TIME', ligne: 'Tour', pts: 3, coefSur: 'aucun', chrono: true },
};
// Paliers de points de l'Excel (mises en forme conditionnelles) : niveaux 1 à 4.
const PALIERS = [5, 15, 30, 50];
// Table de Berger du classeur, en % de la charge maximale (1 à 15 répétitions). La case 13 y vaut 76 : faute de frappe pour 66.
const BERGER = [100, 97, 94, 92, 89, 86, 83, 81, 78, 75, 72, 69, 66, 64, 61];

const EVALS = {
  classique: [
    { id: 'continu', nom: 'Travail continu', max: 12, lignes: [
      ['seances', 'Séances réalisées', ['1 série par atelier', '2 séries', '3 séries', '3 à 4 séries']],
      ['coherence', 'Paramètres et ressentis', ['', '', '', 'Cohérence générale']],
      ['carnet', 'Carnet, tenue, esprit positif', ['Aucun', '1 sur 3', '2 sur 3', '3 sur 3']]] },
    { id: 'finale', nom: 'Évaluation finale', max: 12, lignes: [
      ['theme', 'Choix du thème', ['Justification incomplète', '', '', 'Juste et cohérente']],
      ['profil', 'Paramètres, profil et ressenti', ['', '', '', 'Cohérence totale']],
      ['parrs', 'Respect du P.A.R.R.S.', ['1 à 2 paramètres', '2 à 3', '3 à 4', '5 paramètres']]] },
    { id: 'coach', nom: 'Coach et observateur', max: 8, lignes: [
      ['roles', 'Répétitions, technique, récup', ['1 rôle', '2 rôles', '3 rôles', 'Fluidité des 3']]] },
  ],
  circuit: [
    { id: 'continu', nom: 'Travail continu', max: 12, lignes: [
      ['points', 'Points accumulés', ['5 pts', '15 pts', '30 pts', '50 pts']],
      ['coherence', 'Paramètres et ressentis', ['', '', '', 'Cohérence générale']],
      ['carnet', 'Carnet, tenue, esprit positif', ['Aucun', '1 sur 3', '2 sur 3', '3 sur 3']]] },
    { id: 'finale', nom: 'Évaluation finale', max: 16, lignes: [
      ['theme', 'Choix du thème', ['Justification incomplète', '', '', 'Juste et cohérente']],
      ['profil', 'Paramètres et ressentis', ['', '', '', 'Cohérence totale']],
      ['parrs', 'Respect du P.A.R.R.S.', ['1 à 2 paramètres', '2 à 3', '3 à 4', '5 paramètres']],
      ['projet', 'Projet perso', ['Séance ratée', '', '', 'Réussie, complète']]] },
    { id: 'coach', nom: 'Coach et observateur', max: 8, lignes: [
      ['roles', 'Chrono, technique, récup', ['1 rôle', '2 rôles tenus', '3 rôles maîtrisés', 'Fluidité des 3']]] },
  ],
};

/* ---------- calculs ---------- */
const nb = v => Number.isFinite(+v) ? +v : 0;
const arrondi = v => Math.round(v * 10) / 10;
/** Charge maximale estimée à partir d'une charge soulevée plusieurs fois. */
const chargeMax = (kg, reps) => Math.round(nb(kg) / (BERGER[Math.min(15, Math.max(1, Math.round(nb(reps)))) - 1] / 100));
const chargeDeTravail = (rm, pct) => Math.round(nb(rm) * nb(pct) / 100);
const permisValide = p => !!p && CRITERES_PERMIS.every(i => p.crit?.[i] === 1);

/** Points d'un circuit, comme les formules de l'Excel. */
function pointsCircuit(s, c) {
  const f = FORMATS[s.format], niv = s.niveaux[c?.niveau ?? 0] || s.niveaux[0], cases = c?.cases || {};
  const n = niv.exos.length, coef = nb(niv.coef) || 1;
  let pts = 0, bonus = 0, norep = 0;
  for (const [k, v] of Object.entries(cases)) if (NOREP[v]) { if (+k.split('-')[0] < niv.tours) norep++; }
  if (f.alterne) {
    for (let e = 0; e < n; e++) {
      const lignes = [...Array(niv.tours).keys()].filter(l => l % n === e);
      const ok = lignes.filter(l => cases[`${l}-${e}`] === 'ok').length;
      pts += ok * f.pts;
      if (lignes.length && ok === lignes.length) bonus += 10;
    }
    for (let l = 0; l < niv.tours; l++) if (cases[`${l}-r`] === RECUPS[0]) pts += 3;
  } else for (let l = 0; l < niv.tours; l++) {
    const ok = [...Array(n).keys()].filter(e => cases[`${l}-${e}`] === 'ok').length;
    pts += ok * (s.pts || f.pts);
    if (ok === n && (!f.recup || cases[`${l}-r`] === RECUPS[0])) bonus += 10;
  }
  const total = f.coefSur === 'total' ? (pts + bonus) * coef : f.coefSur === 'bonus' ? pts + bonus * coef : pts + bonus;
  return { pts, bonus, coef, norep, total: arrondi(total) };
}
const palier = pts => PALIERS.filter(p => pts >= p).length;

/* ---------- autres sports ---------- */
/** Une séance de sport = des épreuves ; une épreuve = une mesure, prise une ou plusieurs fois. */
const MESURES = { temps: { nom: 'Temps' }, distance: { nom: 'Mètres' }, nombre: { nom: 'Nombre' }, reussi: { nom: 'Réussi', mots: ['Réussi', 'Raté'] }, match: { nom: 'Match', mots: ['Gagné', 'Perdu'] } };
const SPORTS = {
  course: { nom: 'Course', epreuves: [['50 m', 'temps', 3]] }, demifond: { nom: 'Demi-fond', epreuves: [['500 m', 'temps', 4]] },
  saut: { nom: 'Saut', epreuves: [['Saut en longueur', 'distance', 3]] }, lancer: { nom: 'Lancer', epreuves: [['Lancer', 'distance', 3]] },
  natation: { nom: 'Natation', epreuves: [['25 m', 'temps', 2], ['Longueurs sans pause', 'nombre', 1]] }, raquette: { nom: 'Raquettes', epreuves: [['Match', 'match', 4]] },
  collectif: { nom: 'Sports co', epreuves: [['Match', 'match', 2], ['Buts ou paniers', 'nombre', 1], ['Passes décisives', 'nombre', 1]] },
  escalade: { nom: 'Escalade', epreuves: [['Voie facile', 'reussi', 2], ['Voie moyenne', 'reussi', 2], ['Voie difficile', 'reussi', 2]] },
  gym: { nom: 'Gym et danse', epreuves: [['Équilibre', 'reussi', 3], ['Rotation', 'reussi', 3], ['Enchaînement', 'reussi', 2]] }, autre: { nom: 'Autre sport', epreuves: [['Épreuve', 'nombre', 1]] },
};
/** Les sports fournis, plus ceux ajoutés par le prof ou l'IA. */
const sportsDe = e => ({ ...SPORTS, ...(e.sports || {}) });
/** Tous les sports, musculation comprise, par ordre alphabétique. */
const tousSports = e => Object.fromEntries(Object.entries({ muscu: { nom: 'Musculation', icone: 'muscu' }, ...sportsDe(e) }).sort(([k, a], [l, b]) => (k === 'autre') - (l === 'autre') || a.nom.localeCompare(b.nom, 'fr')));
const sportDe = s => s.type === 'sport' ? s.sport : 'muscu';
/** Le meilleur de chaque épreuve d'un sport, toutes séances de la classe confondues. */
function records(e, classe, eleve, sport) {
  const r = new Map();
  for (const s of seancesDe(e, classe, 'sport')) if (s.sport === sport) for (const x of s.epreuves) {
    const k = `${x.nom.trim().toLowerCase()}/${x.mesure}`, o = r.get(k) || r.set(k, { nom: x.nom, mesure: x.mesure, l: [] }).get(k), l = essaisDe(x, e.carnets[`${eleve}/${s.id}`]).filter(v => v != null);
    if (x.mesure === 'nombre') { if (l.length) o.l.push(l.reduce((a, b) => a + b, 0)); } else o.l.push(...l);
  }
  return [...r.values()].map(({ nom, mesure, l }) => { const bons = l.filter(v => v > 0); return { nom, mesure, texte: !l.length ? '' : MESURES[mesure].mots ? `${bons.length}/${l.length}` : ecrireMesure(mesure, bons.length ? Math[mesure === 'temps' ? 'min' : 'max'](...bons) : 0) }; });
}
const verifierEpreuves = (l, er) => {
  if (!Array.isArray(l) || !l.length || l.length > 8) return void er.push('épreuves : de 1 à 8');
  l.forEach((x, i) => {
    if (!String(x.nom || '').trim() || String(x.nom).length > 40) er.push(`épreuve ${i + 1} : un nom de 1 à 40 signes`);
    if (!Object.hasOwn(MESURES, x.mesure)) er.push(`épreuve ${i + 1}, mesure : ${Object.keys(MESURES).join(', ')}`);
    if (!Number.isInteger(x.essais) || x.essais < 1 || x.essais > 12) er.push(`épreuve ${i + 1}, essais : un entier de 1 à 12`);
  });
};
function validerSport(e, cle, x) {
  const er = [], nom = String(x.nom || '').trim();
  if (!nom || nom.length > 30) er.push('nom : de 1 à 30 signes');
  if (Object.entries(tousSports(e)).some(([k, y]) => k !== cle && y.nom.toLowerCase() === nom.toLowerCase())) er.push('nom : ce sport existe déjà');
  if (!Object.hasOwn(SPORTS, x.icone)) er.push(`icone : ${Object.keys(SPORTS).join(', ')}`);
  verifierEpreuves(Array.isArray(x.epreuves) ? x.epreuves.map(([nom, mesure, essais]) => ({ nom, mesure, essais })) : null, er);
  return er;
}
const RESSENTI_SPORT = ['Très dur', 'Dur', 'Ça va', 'Facile'];
const essaisDe = (x, c) => [...Array(x.essais).keys()].map(i => c?.mesures?.[`${x.id}-${i}`] ?? null);
/** Texte → valeur : secondes, mètres ou nombre. null si illisible. */
function lireMesure(mesure, texte) {
  const t = String(texte ?? '').trim().replace(',', '.'); let v;
  if (mesure === 'temps') { const m = t.match(/^(?:(\d{1,3}):([0-5]?\d(?:\.\d+)?)|(\d+(?:\.\d+)?))$/); v = m ? Math.round((m[3] != null ? +m[3] : m[1] * 60 + +m[2]) * 10) / 10 : NaN; }
  else v = (mesure === 'nombre' ? /^\d+$/ : /^\d+(\.\d+)?$/).test(t) ? Math.round(+t * 100) / 100 : NaN;
  return v >= 0 && v <= 36000 ? v : null;
}
const secondes = v => { const d = Math.round(v * 10), m = Math.floor(d / 600), s = ((d % 600) / 10).toFixed(1).replace('.', ','); return m ? `${m}:${s.padStart(4, '0')}` : s; };
function ecrireMesure(mesure, v) {
  if (v == null) return ''; if (MESURES[mesure].mots) return MESURES[mesure].mots[v ? 0 : 1];
  if (mesure === 'nombre') return String(v); if (!v) return 'Nul';
  return mesure === 'temps' ? secondes(v) + (v < 60 ? ' s' : '') : `${String(v).replace('.', ',')} m`;
}
/** Le résultat d'une épreuve : meilleur temps, meilleure distance, total, ou réussites sur essais faits. */
function resultat(x, c) {
  const l = essaisDe(x, c).filter(v => v != null), bons = l.filter(v => v > 0); if (!l.length) return '';
  if (MESURES[x.mesure].mots) return `${bons.length}/${l.length}`;
  if (x.mesure === 'nombre') return String(l.reduce((a, b) => a + b, 0));
  return ecrireMesure(x.mesure, bons.length ? Math[x.mesure === 'temps' ? 'min' : 'max'](...bons) : 0);
}
const uneEpreuve = (nom = '', mesure = 'temps', essais = 1) => ({ id: id('l'), nom, mesure, essais });

/** Part du carnet déjà remplie, de 0 à 1. */
function avancement(s, c) {
  if (!c) return 0;
  if (s.type === 'sport') { const l = s.epreuves.flatMap(x => essaisDe(x, c)); return l.length ? l.filter(v => v != null).length / l.length : 0; }
  if (s.type === 'classique') {
    const n = c.series || s.series, tot = n * 3;
    let ok = 0;
    for (const a of c.ateliers || []) for (let i = 0; i < n; i++) if ((a?.series?.[i] || []).filter(x => x != null).length === 5) ok++;
    return tot ? ok / tot : 0;
  }
  const niv = s.niveaux[c.niveau ?? 0] || s.niveaux[0];
  const faites = new Set(Object.entries(c.cases || {}).filter(([k, v]) => v && !k.endsWith('-r')).map(([k]) => k.split('-')[0]).filter(l => +l < niv.tours));
  return niv.tours ? faites.size / niv.tours : 0;
}
const seancesDe = (e, classe, type) => e.seances.filter(s => s.etat === 'publiee' && s.classes.includes(classe) && (!type || s.type === type));
const classeDe = (e, eleve) => e.classes.find(c => c.eleves.some(x => x.id === eleve));
function pointsEleve(e, eleve) {
  const c = classeDe(e, eleve);
  return c ? arrondi(seancesDe(e, c.id, 'circuit').reduce((t, s) => { const k = e.carnets[`${eleve}/${s.id}`]; return t + (k ? pointsCircuit(s, k).total : 0); }, 0)) : 0;
}
/** Niveau que les données du carnet suggèrent ; l'enseignant garde la main. */
function suggestion(e, eleve, type, ligne) {
  const c = classeDe(e, eleve); if (!c) return 0;
  if (ligne === 'points') return palier(pointsEleve(e, eleve));
  if (ligne === 'seances') {
    let ateliers = 0, series = 0;
    for (const s of seancesDe(e, c.id, 'classique')) for (const a of e.carnets[`${eleve}/${s.id}`]?.ateliers || []) {
      const n = (a?.series || []).filter(x => x && x.some(v => v != null)).length;
      if (n) { ateliers++; series += n; }
    }
    return ateliers ? Math.min(4, Math.max(1, Math.floor(series / ateliers))) : 0;
  }
  return 0;
}
function note(e, eleve, type) {
  const n = e.evals[eleve]?.[type] || {};
  let total = 0, max = 0, remplies = 0, lignes = 0;
  const blocs = EVALS[type].map(b => {
    const pas = b.max / (b.lignes.length * 4), pts = b.lignes.reduce((t, l) => t + nb(n[l[0]]) * pas, 0);
    total += pts; max += b.max; lignes += b.lignes.length; remplies += b.lignes.filter(l => n[l[0]]).length;
    return { id: b.id, pts, max: b.max };
  });
  return { blocs, total, max, remplies, lignes, sur20: arrondi(total / max * 20) };
}

/* ---------- couleurs ---------- */
const HEX = /^#[0-9a-f]{6}$/i;
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
const surCouleur = h => contraste(h, '#FFFFFF') >= contraste(h, '#15222E') ? '#FFFFFF' : '#15222E';
const MOTIFS = ['uni', 'mouchete', 'rayures', 'grille', 'points', 'vagues', 'diagonales', 'damier'];
/** Variantes d'un carnet. La première de chaque liste vaut quand rien n'est choisi. */
const OPTIONS = {
  accueil: ['Liste des séances', { vedette: 'Vedette', liste: 'Liste', grille: 'Grille', parcours: 'Parcours' }], menu: ['Menu', { bas: 'En bas', haut: 'En haut' }], entete: ['En-tête', { plein: 'Plein', court: 'Court', clair: 'Clair' }],
  progression: ['Progression', { barre: 'Barre', haltere: 'Haltère', anneau: 'Anneau', points: 'Points' }], series: ['Séries', { ronds: 'Ronds', carres: 'Carrés', barres: 'Barres' }], densite: ['Espace', { aere: 'Aéré', compact: 'Compact' }],
  police: ['Police', { archivo: 'Sport', fredoka: 'Ronde', atkinson: 'Très lisible', slab: 'Classique' }], casse: ['Titres', { normal: 'Normaux', majuscules: 'Majuscules' }], taille: ['Taille', { normal: 'Normale', grand: 'Grande', geant: 'Très grande' }],
  cartes: ['Cartes', { pleines: 'Pleines', contour: 'Contour', ombre: 'Ombre' }], boutons: ['Boutons', { pleins: 'Pleins', contour: 'Contour', relief: 'Relief' }],
};
const MODULES = { binome: 'Binôme', ressentis: 'Ressentis', images: 'Images', records: 'Records', permis: 'Permis', exos: 'Exercices', cours: 'Cours', niveau: 'Niveau', points: 'Points et paliers', repos: 'Chrono de repos' };
/** Parties propres à la musculation. */
const MODULES_MUSCU = ['permis', 'exos', 'cours', 'niveau', 'points', 'repos'];
const PALETTES = [['#0B4FD8', '#FFFFFF', '#F0F3F6', '#15222E', '#FFC21A'], ['#A93A22', '#F3EFEC', '#FFFFFF', '#2B1A15', '#F2C9B8'], ['#0F6B57', '#E9F0EC', '#FFFFFF', '#10261F', '#F4A93B'], ['#6A2C91', '#FFFFFF', '#F4EFF7', '#261433', '#FFD23F'], ['#B3185A', '#FFFFFF', '#F9EFF3', '#33101F', '#7BD8C5'],
  ['#1F2A37', '#FFFFFF', '#EEF0F2', '#1F2A37', '#FF8A3D'], ['#006D8F', '#EDF6F9', '#FFFFFF', '#0B2A35', '#FF9F6B'], ['#7FB2FF', '#101820', '#1B2632', '#EAF0F5', '#FFC21A'], ['#7BE0A3', '#0E1A14', '#182A20', '#E8F5EC', '#FFD166'], ['#FFB35C', '#1C1410', '#2B201A', '#F8EDE4', '#7FD6E8']]
  .map(([principale, fond, surface, texte, accent]) => ({ principale, fond, surface, texte, accent }));
const choixDe = (d, k) => Object.hasOwn(OPTIONS[k][1], d?.[k] ?? '') ? d[k] : Object.keys(OPTIONS[k][1])[0];
const moduleDe = (d, k) => d?.modules?.[k] !== false;
/** Affichage du prof. */
const PROF = { classes: { cartes: 'Cartes', liste: 'Liste' }, eleves: { tuiles: 'Tuiles', liste: 'Liste', tableau: 'Tableau' }, tri: { ordre: 'Ordre de la classe', nom: 'Par prénom', retard: 'Moins avancés', resultat: 'Meilleurs' } };
const choixProf = (e, k) => Object.hasOwn(PROF[k], e.prof?.[k] ?? '') ? e.prof[k] : Object.keys(PROF[k])[0];
/** Nombre qui classe les élèves d'une séance, du meilleur au moins bon. null : rien de fait. */
function rang(s, c) {
  if (!c) return null; if (s.type === 'circuit') return pointsCircuit(s, c).total; if (s.type === 'classique') return avancement(s, c);
  const x = s.epreuves[0], l = essaisDe(x, c).filter(v => v != null), bons = l.filter(v => v > 0);
  return !l.length ? null : x.mesure === 'temps' ? bons.length ? -Math.min(...bons) : -Infinity : x.mesure === 'distance' ? Math.max(...l) : l.reduce((a, b) => a + b, 0);
}

/* ---------- validation ---------- */
const CLES = { charge: 'charge', series: 'séries', reps: 'répétitions', repos: 'repos' };
/** Rend { erreurs, avis }. Une séance avec des erreurs n'est jamais enregistrée. */
function validerSeance(e, s) {
  const er = [], av = [], entier = (v, a, b, n) => { if (!Number.isInteger(v) || v < a || v > b) er.push(`${n} : un entier de ${a} à ${b}`); };
  if (!String(s.titre || '').trim()) er.push('titre : obligatoire');
  if (String(s.titre || '').length > 80) er.push('titre : 80 signes au plus');
  for (const c of s.classes || []) if (!e.classes.some(x => x.id === c)) er.push(`classe inconnue : ${c}`);
  if (s.type === 'sport') {
    if (!Object.hasOwn(sportsDe(e), s.sport)) er.push(`sport : ${Object.keys(sportsDe(e)).join(', ')}`);
    verifierEpreuves(s.epreuves, er);
    return { erreurs: er, avis: av };
  }
  if (s.type === 'classique') {
    const t = THEMES[s.theme]; if (!t) er.push(`theme : ${Object.keys(THEMES).join(', ')}`);
    entier(s.series, 1, 8, 'series'); entier(s.reps, 1, 50, 'reps'); entier(s.charge, 10, 100, 'charge'); entier(s.repos, 0, 600, 'repos');
    if (!Array.isArray(s.ateliers) || s.ateliers.length !== 3) er.push('ateliers : exactement 3');
    else s.ateliers.forEach((a, i) => {
      if (a.zone && !ZONES.includes(a.zone)) er.push(`atelier ${i + 1}, zone : ${ZONES.join(', ')}`);
      const x = a.exo && e.exercices.find(x => x.id === a.exo);
      if (a.exo && !x) er.push(`atelier ${i + 1}, exercice inconnu : ${a.exo}`);
      else if (x && x.module !== 'classique') er.push(`atelier ${i + 1} : ${x.nom} est un exercice de circuit`);
      else if (x && a.zone && x.zone !== a.zone) er.push(`atelier ${i + 1} : ${x.nom} n'est pas dans ${a.zone}`);
    });
    if (t) for (const [k, n] of Object.entries(CLES)) if (s[k] < t[k][0] || s[k] > t[k][1]) av.push(`${n} hors du thème ${t.nom} (${t[k][0]} à ${t[k][1]})`);
  } else if (s.type === 'circuit') {
    if (!FORMATS[s.format]) er.push(`format : ${Object.keys(FORMATS).join(', ')}`);
    entier(s.duree, 1, 60, 'duree');
    if (!Array.isArray(s.niveaux) || s.niveaux.length < 1 || s.niveaux.length > 3) er.push('niveaux : 1 à 3');
    else s.niveaux.forEach((n, i) => {
      if (!(n.coef > 0 && n.coef <= 2)) er.push(`niveau ${i + 1}, coef : entre 0 et 2`);
      entier(n.tours, 1, 20, `niveau ${i + 1}, tours`);
      if (!Array.isArray(n.exos) || n.exos.length < 1 || n.exos.length > 6) er.push(`niveau ${i + 1}, exos : 1 à 6`);
      else n.exos.forEach((x, j) => {
        const l = x.exo && e.exercices.find(y => y.id === x.exo);
        if (x.exo && !l) er.push(`niveau ${i + 1}, exercice inconnu : ${x.exo}`);
        else if (!x.exo && !String(x.nom || '').trim() && !s.libre) er.push(`niveau ${i + 1}, exercice ${j + 1} : un nom ou un identifiant`);
        if (String(x.reps ?? '').length > 12) er.push(`niveau ${i + 1}, exercice ${j + 1}, reps : 12 signes au plus`);
      });
    });
    if (!er.length && s.niveaux.some(n => n.exos.length !== s.niveaux[0].exos.length)) er.push("le même nombre d'exercices à chaque niveau");
  } else er.push('type : classique ou circuit');
  return { erreurs: er, avis: av };
}
function validerDesign(d) {
  const er = [], c = d.couleurs || {};
  if (!String(d.nom || '').trim() || String(d.nom).length > 40) er.push('nom : 1 à 40 signes');
  for (const k of ['principale', 'fond', 'surface', 'texte', 'accent']) if (!HEX.test(c[k] || '')) er.push(`couleur ${k} : #rrggbb`);
  if (!(d.rayon >= 0 && d.rayon <= 24)) er.push('rayon : 0 à 24');
  if (!(d.largeur >= 75 && d.largeur <= 125)) er.push('largeur : 75 à 125');
  if (!MOTIFS.includes(d.motif)) er.push(`motif : ${MOTIFS.join(', ')}`);
  for (const [k, [, l]] of Object.entries(OPTIONS)) if (d[k] != null && !Object.hasOwn(l, d[k])) er.push(`${k} : ${Object.keys(l).join(', ')}`);
  for (const [k, v] of Object.entries(d.modules || {})) if (!Object.hasOwn(MODULES, k) || typeof v !== 'boolean') er.push(`modules : ${Object.keys(MODULES).join(', ')}, vrai ou faux`);
  if (!er.length) for (const [a, b, min] of [['texte', 'fond', 4.5], ['texte', 'surface', 4.5], ['principale', 'surface', 3]]) {
    const r = contraste(c[a], c[b]); if (r < min) er.push(`contraste ${a} sur ${b} : ${r.toFixed(1)}, il faut ${min}`);
  }
  return er;
}

/* ---------- données de départ ---------- */
const id = p => p + Math.random().toString(36).slice(2, 8);
const uneSeance = (type, sport = 'course', sports = SPORTS) => type === 'sport'
  ? { id: id('s'), type, sport, titre: sports[sport].nom, objectif: '', etat: 'brouillon', auteur: 'prof', classes: [], epreuves: sports[sport].epreuves.map(x => uneEpreuve(...x)) }
  : type === 'classique'
  ? { id: id('s'), type, titre: '', objectif: '', etat: 'brouillon', auteur: 'prof', classes: [], theme: 'volume', ...THEMES.volume.defaut, libre: true, ateliers: [{}, {}, {}] }
  : { id: id('s'), type, titre: '', objectif: '', etat: 'brouillon', auteur: 'prof', classes: [], format: 'amrap', duree: 10, parametre: '', libre: false,
      niveaux: [['Facile', .6], ['Intermédiaire', .8], ['Difficile', 1]].map(([nom, coef]) => ({ nom, coef, tours: 10, exos: [1, 2, 3].map(() => ({ nom: '', reps: '' })) })) };

const COURS = {
  definition: 'Renforcer et développer ses muscles avec des charges adaptées et des mouvements contrôlés.',
  objectifs: { endurance: 'Répéter un effort et résister à la fatigue', volume: 'Développer le muscle (hypertrophie)', force: 'Déplacer une charge lourde' },
  ressentis: {
    psy: { endurance: "Difficulté mentale liée à la durée : envie d'arrêter, monotonie, besoin de tenir.", volume: 'Sensation de travail productif. Inconfort croissant mais gérable, série après série.', force: 'Forte concentration, mise en tension avant le geste. Combat intense mais bref.' },
    mus: { endurance: 'Brûlure diffuse, tremblements en fin de série, membres cotonneux ou vidés.', volume: 'Congestion : le muscle gonfle, chauffe, durcit. Brûlure locale en fin de série.', force: "Lourdeur, lutte contre la charge, peu de brûlure. L'échec est un blocage." },
    car: { endurance: "Essoufflement net. La fréquence monte et reste élevée.", volume: 'Essoufflement modéré et progressif, sans pic brutal.', force: "Peu d'essoufflement. Respiration bloquée le temps du geste, puis retour rapide." },
  },
  corps: ['Mon cœur accélère pour envoyer du sang vers les muscles.', "Ma respiration augmente pour apporter de l'oxygène.", "Mes muscles consomment de l'énergie.", 'Ma température monte : je transpire.', "La fatigue apparaît quand l'effort devient exigeant."],
  apprendre: ['Choisir une charge adaptée à mon objectif', 'Régler les temps de récupération', 'Observer mes sensations et mes chronos', 'Ajuster mes choix ou ceux de mes camarades'],
  parametres: [['Intensité', 'Pourcentage', "70 % d'une charge"], ["Durée de l'effort", 'Temps', '1 min, 3 min'], ['Récupération', 'Temps', '30 s, 1 min, 2 min'], ['Type de récupération', 'Forme', 'Marche, repos complet'], ['Répétitions', 'Quantité', '5 fois 1 min'], ['Séries', 'Quantité', '2 séries de 5'], ['Méthode', 'Forme', 'Constante, pyramidale'], ["Type d'exercice", 'Forme', 'Pompe genoux, squat complet']],
  attendus: ["Réaliser une activité physique pour développer ses ressources et s'entretenir", 'Assumer des rôles qui permettent un fonctionnement solidaire', "S'entraîner individuellement et collectivement"],
  concret: ['Développer une motricité spécifique : posture, amplitude, rythme, symétrie', 'Se connaître, faire des choix', 'Reconnaître et interpréter ses sensations', 'Utiliser un téléphone ou une tablette pour analyser sa prestation', 'Répéter et persévérer', 'Choisir, réaliser et réguler un projet', "Régler intensité, récupération, répétitions", 'Être organisateur et coach'],
};
const DESIGNS = [
  { id: 'disques', nom: 'Terrain', auteur: 'prof', couleurs: { principale: '#0B4FD8', fond: '#FFFFFF', surface: '#F0F3F6', texte: '#15222E', accent: '#FFC21A' }, rayon: 14, largeur: 118, motif: 'mouchete' },
  { id: 'piste', nom: 'Piste', auteur: 'prof', couleurs: { principale: '#A93A22', fond: '#F3EFEC', surface: '#FFFFFF', texte: '#2B1A15', accent: '#F2C9B8' }, rayon: 2, largeur: 100, motif: 'rayures' },
  { id: 'tatami', nom: 'Tatami', auteur: 'prof', couleurs: { principale: '#0F6B57', fond: '#E9F0EC', surface: '#FFFFFF', texte: '#10261F', accent: '#F4A93B' }, rayon: 0, largeur: 80, motif: 'grille' },
  { id: 'nuit', nom: 'Nuit', auteur: 'prof', couleurs: { principale: '#7FB2FF', fond: '#101820', surface: '#1B2632', texte: '#EAF0F5', accent: '#FFC21A' }, rayon: 16, largeur: 110, motif: 'uni' },
];
/** État de démonstration : établissements, classes et élèves inventés ; les séances sont celles des deux classeurs. */
function depart(catalogue) {
  const x = (reps, nom, exo) => ({ reps: String(reps), nom, ...(exo ? { exo } : {}) });
  const niv = (noms, tours, listes) => listes.map((exos, i) => ({ nom: noms[i], coef: [.6, .8, 1][i], tours: Array.isArray(tours) ? tours[i] : tours, exos }));
  const N = ['Facile', 'Intermédiaire', 'Difficile'];
  const cl = (id, titre, objectif, theme, classes, plus = {}) => ({ id, type: 'classique', titre, objectif, etat: 'publiee', auteur: 'prof', classes, theme, ...THEMES[theme].defaut, libre: true, ateliers: [{}, {}, {}], ...plus });
  const ci = (id, titre, format, duree, parametre, niveaux, plus = {}) => ({ id, type: 'circuit', titre, objectif: '', etat: 'publiee', auteur: 'prof', classes: ['c1', 'c3'], format, duree, parametre, libre: false, niveaux, ...plus });
  const libre = (id, titre, format, duree, tours, pts) => ci(id, titre, format, duree, 'Projet perso', [{ nom: 'Au choix', coef: 1, tours, exos: [x('', ''), x('', ''), x('', '')] }], { libre: true, pts });
  const e = {
    version: 1,
    etablissements: [{ id: 'e1', nom: 'Lycée des Tilleuls', ville: 'Exempleville' }, { id: 'e2', nom: 'Collège du Parc', ville: 'Exempleville' }],
    classes: [
      { id: 'c1', etab: 'e1', nom: '1re LT', design: 'disques', eleves: [] }, { id: 'c2', etab: 'e1', nom: '2de 4', design: 'piste', eleves: [] },
      { id: 'c3', etab: 'e2', nom: '3e B', design: 'tatami', eleves: [] }],
    exercices: JSON.parse(JSON.stringify(catalogue)),
    seances: [
      cl('s1', 'Découverte machines', "Famille et choix d'exercice", 'endurance', ['c1', 'c2'], { series: 4, reps: 18, charge: 65, repos: 90 }),
      cl('s2', "Découverte volume", "S'approcher du ressenti", 'volume', ['c1', 'c2']),
      cl('s3', 'Découverte force', "S'approcher du ressenti", 'force', ['c1']),
      ci('s4', 'Jambes et cardio', 'amrap', 12, "Difficulté d'exercice", niv(N, 10, [
        [x(7, 'Demi-squat'), x(5, 'Pompes sur les genoux', 'c9'), x(12, 'Mountain climbers', 'c26'), x(3, 'Burpees', 'c33')],
        [x(7, 'Squat classique', 'c1'), x(5, 'Pompes classiques', 'c11'), x(12, 'Mountain climbers', 'c26'), x(3, 'Burpees', 'c33')],
        [x(7, 'Squat classique', 'c1'), x(5, 'Pompes contre-haut'), x(12, 'Mountain climbers', 'c26'), x(3, 'Burpees', 'c33')]])),
      ci('s5', 'Full body', 'amrap', 8, 'Répétitions', niv(['Niveau 1', 'Niveau 2', 'Niveau 3'], 10, [[8, 3, 10], [10, 4, 12], [12, 5, 15]].map(r => [x(r[0], 'Fentes alternées', 'c5'), x(r[1], 'Sit-up', 'c25'), x(r[2], 'Jumping jacks', 'c34'), x('10 s', 'Planche ventrale', 'c21')]))),
      ci('s6', 'Complet, charge', 'emom', 10, 'Charge et répétitions', niv(['6/4/12', '8/6/16', '10/8/20'], 10, [[6, 4, 12], [8, 6, 16], [10, 8, 20]].map(r => [x(r[0], 'Rowing avec haltère', 'c13'), x(r[1], 'Goblet squat', 'c4'), x(r[2], 'Russian twist', 'c27')]))),
      ci('s7', 'Complet, répétitions au choix', 'emom_alterne', 10, 'Répétitions', [{ nom: 'Au choix', coef: 1, tours: 10, exos: [x('', 'Développé épaules avec poids', 'c12'), x('', 'Fente arrière alternée'), x('', 'Navettes entre des plots', 'c39')] }], { repsLibres: true }),
      ci('s8', '4 fois 5 min', 'for_time', 20, 'Nombre de tours', niv(['4 tours', '5 tours', '6 tours'], [4, 5, 6], [0, 1, 2].map(() => [x(10, 'Jump squat', 'c3'), x(20, "Planche avec toucher d'épaules", 'c23'), x(30, 'Corde à sauter rapide', 'c32')]))),
      libre('s9', 'Projet quadriceps', 'amrap', 8, 8, 3), libre('s10', 'Projet biceps', 'for_time', 16, 8, 2),
      cl('s11', 'Bras et dos, montée en charge', '', 'volume', ['c2'], { etat: 'brouillon', auteur: 'ia', libre: false, series: 4, reps: 10, charge: 70, repos: 90, ateliers: [{ zone: 'Bras', exo: 'm10' }, { zone: 'Haut postérieur', exo: 'm20' }, { zone: 'Haut postérieur', exo: 'm21' }] }),
    ],
    permis: {}, carnets: {}, evals: {}, cours: JSON.parse(JSON.stringify(COURS)), designs: JSON.parse(JSON.stringify(DESIGNS)),
    ia: { seances: true, design: true, eleves: false }, journal: [],
  };
  const P = { c1: 'Adèle Basile Camille Darius Esma Félix Ines Jonas Lila Malo Nora Oscar Rose Sacha Théa Yanis', c2: 'Alma Bruno Chloé Diego Emma Farid Gaëlle Ilyes Jade Kenji Louise Milan', c3: 'Agathe Bilal Clara Enzo Fanny Gaspar Hana Isaac Julia Marius' };
  let g = 7; const h = n => (g = (g * 1103515245 + 12345) & 0x7fffffff) % n;
  for (const c of e.classes) c.eleves = P[c.id].split(' ').map((prenom, i) => ({ id: `${c.id}-${i + 1}`, prenom }));
  const machines = ZONES.slice(0, 4).map(z => e.exercices.filter(x => x.module === 'classique' && x.zone === z));
  for (const c of e.classes) c.eleves.forEach((el, i) => {
    const choix = [machines[1][h(6)], machines[0][h(6)], machines[2 + h(2)][h(6)]];
    if (c.id !== 'c3') {
      e.permis[el.id] = Object.fromEntries(choix.map((m, j) => [m.id, { rm: 20 + h(16) * 5, crit: [1, 1, 1, h(5) ? 1 : 0, j === 2 && i % 4 === 0 ? 0 : 1] }]));
      const nbs = [12, 6 + h(7)];
      ['s1', 's2'].forEach((sid, k) => {
        if (k && i % 3 === 2) return; let reste = nbs[k];
        e.carnets[`${el.id}/${sid}`] = { ateliers: choix.map(m => ({ zone: m.zone, exo: m.id, series: [0, 1, 2, 3].map(() => reste-- > 0 ? [h(7) ? 1 : 0, 1, h(6) ? 1 : 0, 1, 1] : []), psy: 2 + h(3), mus: h(4), car: 1 + h(3), modif: h(5) })) };
      });
    }
    if (c.id !== 'c2') for (const [sid, max] of [['s4', 7], ['s5', 6]]) {
      if (sid === 's5' && i % 4 === 3) continue;
      const cases = {}, t = 2 + h(max - 1); for (let l = 0; l < t; l++) for (let k = 0; k < 4; k++) cases[`${l}-${k}`] = h(11) ? 'ok' : Object.keys(NOREP)[h(4)];
      e.carnets[`${el.id}/${sid}`] = { niveau: h(3), coach: c.eleves[(i + 1) % c.eleves.length].prenom, cases, bilan: { psy: 1 + h(3), res: h(4), mus: h(4), car: 1 + h(3) } };
    }
  });
  return completer(e);
}
/** Séances d'exemple de tous les sports, ajoutées une seule fois. */
function completer(e) {
  completerBase(e); if (e.egal) return e; e.egal = 1;
  const d = e.designs.find(d => d.id === 'disques'); if (d?.nom === 'Disques') d.nom = 'Terrain';
  if (!e.classes.some(c => c.id === 'c1') || !e.seances.some(s => s.id === 's12')) return e;
  const VAL = { temps: (i, n) => arrondi((n.includes('500') ? 105 : n.includes('30') ? 5.2 : n.includes('25') ? 24 : 9) + i % 6 * (n.includes('500') ? 4 : .4)), distance: i => arrondi(3 + i % 7 * .35), nombre: i => 2 + i % 6, reussi: i => i % 3 ? 1 : 0, match: i => i % 2 };
  for (const [id, sport, titre, classes, epreuves] of [
    ['s16', 'demifond', '4 fois 500 m', ['c1', 'c3']], ['s17', 'escalade', 'Premières voies', ['c1', 'c2']], ['s18', 'natation', 'Crawl', ['c2', 'c3']], ['s19', 'raquette', 'Tennis de table', ['c1', 'c3']],
    ['s20', 'collectif', 'Handball', ['c1', 'c2']], ['s21', 'course', 'Départs', ['c1', 'c4'], [['30 m', 'temps', 3]]], ['s22', 'saut', 'Triple bond', ['c3', 'c1'], [['Triple bond', 'distance', 3]]], ['s23', 'raquette', 'Tournoi', ['c1', 'c4'], [['Match', 'match', 5]]]]) {
    const s = { ...uneSeance('sport', sport), id, titre, etat: 'publiee', classes: classes.filter(c => e.classes.some(x => x.id === c)) }; if (epreuves) s.epreuves = epreuves.map(x => uneEpreuve(...x));
    s.epreuves = s.epreuves.map((x, i) => ({ ...x, id: `l${i + 1}` })); e.seances.push(s);
    if (['s21', 's23'].includes(id)) continue;
    for (const c of e.classes.filter(c => s.classes.includes(c.id))) c.eleves.forEach((x, i) => {
      if ((i + id.charCodeAt(2)) % 4 === 0) return; const tout = i % 3 !== 1, mesures = {};
      s.epreuves.forEach(y => { for (let n = 0; n < (tout ? y.essais : 1); n++) mesures[`${y.id}-${n}`] = VAL[y.mesure](i * 3 + n * 2 + y.id.charCodeAt(1), y.nom); });
      e.carnets[`${x.id}/${id}`] = { mesures, ...(tout ? { ressenti: i % 4 } : {}) };
    });
  }
  e.classes.find(c => c.id === 'c1').eleves.forEach((x, i) => { if (i % 4) e.carnets[`${x.id}/s12`] ??= { mesures: Object.fromEntries([0, 1, 2].slice(0, 1 + i % 3).map(n => [`l1-${n}`, VAL.temps(i + n, '50')])), ...(i % 3 === 2 ? { ressenti: i % 4 } : {}) }; });
  return e;
}
/** Données d'exemple des autres sports et codes de classe, ajoutés une seule fois, aussi à un état enregistré avant leur arrivée. */
function completerBase(e) {
  e.ia = { classes: true, publier: true, ...e.ia }; e.sports ??= {};
  if (!e.images) { e.images = {}; const x = e.exercices.find(x => x.id === 'c9'); if (x && !x.img) x.img = 'c9'; }
  e.prof ??= {};
  if (e.acces) return e;
  e.acces = {};
  if (!e.classes.some(c => c.id === 'c1')) return e;
  if (e.etablissements.some(x => x.id === 'e2') && !e.classes.some(c => c.id === 'c4')) e.classes.push({ id: 'c4', etab: 'e2', nom: '6e A', design: e.designs[0].id, eleves: 'Anouk Basma Côme Dina Élio Flore Gabin Hugo'.split(' ').map((prenom, i) => ({ id: `c4-${i + 1}`, prenom })) });
  for (const [i, code] of [['c1', 'LT4K7'], ['c2', '2D4RM'], ['c3', '3B8PX'], ['c4', '6A5HN']]) { const c = e.classes.find(x => x.id === i); if (c) c.code ??= code; }
  const sp = (id, sport, titre, classes) => { const s = uneSeance('sport', sport); return { ...s, id, titre, etat: 'publiee', classes: classes.filter(c => e.classes.some(x => x.id === c)), epreuves: s.epreuves.map((x, i) => ({ ...x, id: `l${i + 1}` })) }; };
  e.seances.push(sp('s12', 'course', 'Vitesse', ['c1', 'c4']), sp('s13', 'raquette', 'Badminton', ['c4', 'c2']), sp('s14', 'saut', 'Saut en longueur', ['c4']), sp('s15', 'collectif', 'Basket', ['c4']));
  e.classes.find(c => c.id === 'c4')?.eleves.forEach((x, i) => {
    if (i % 4 === 3) return;
    e.carnets[`${x.id}/s12`] = { mesures: { 'l1-0': 9.8 + i * .3, 'l1-1': 9.5 + i * .3, ...(i % 3 ? { 'l1-2': 9.9 + i * .2 } : {}) }, ...(i % 3 ? { ressenti: i % 4 } : {}) };
    for (const k in e.carnets[`${x.id}/s12`].mesures) e.carnets[`${x.id}/s12`].mesures[k] = arrondi(e.carnets[`${x.id}/s12`].mesures[k]);
  });
  return e;
}

/* Binôme : `codes` donne le code de chaque élève, `binomes` l'élève dont chacun a saisi le code. Le lien existe quand les deux se sont choisis. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sans I, O, 0, 1
const nouveauCode = e => tirer(4, Object.values(e.codes || {})), nouveauCodeClasse = e => tirer(5, e.classes.map(c => c.code));
const classeDuCode = (e, code) => { const c = String(code || '').trim().toUpperCase(); return c && e.classes.find(x => x.code === c); };
function tirer(n, liste) {
  const pris = new Set(liste);
  for (;;) { const c = [...crypto.getRandomValues(new Uint8Array(n))].map(n => ALPHABET[n % 32]).join(''); if (!pris.has(c)) return c; }
}
const eleveDuCode = (e, code) => { const c = String(code).trim().toUpperCase(); return c && Object.keys(e.codes || {}).find(i => e.codes[i] === c && classeDe(e, i)); };
const binomeDe = (e, eleve) => { const b = e.binomes?.[eleve]; return b && b !== eleve && e.binomes[b] === eleve && classeDe(e, b) ? b : null; };
/** Le coach est validé quand c'est le binôme lui-même qui a rempli le carnet. */
const coachValide = (e, c) => !!c?.coachId && classeDe(e, c.coachId)?.eleves.find(x => x.id === c.coachId)?.prenom === c.coach;
const seancesCoachees = (e, eleve, type) => Object.entries(e.carnets).filter(([k, c]) => c?.coachId === eleve && coachValide(e, c) && e.seances.find(s => s.id === k.split('/')[1])?.type === type).length;

/** Écrit une valeur à un chemin ; undefined efface. Seules ces racines sont modifiables. */
const RACINES = ['etablissements', 'classes', 'seances', 'exercices', 'permis', 'carnets', 'evals', 'cours', 'designs', 'ia', 'journal', 'codes', 'binomes', 'acces', 'sports', 'images', 'prof'];
function poser(e, chemin, valeur) {
  if (!Array.isArray(chemin) || !chemin.length || !RACINES.includes(chemin[0])) throw new Error('Chemin refusé');
  if (chemin.some(k => !['string', 'number'].includes(typeof k) || ['__proto__', 'constructor', 'prototype'].includes(String(k)))) throw new Error('Chemin refusé');
  let o = e;
  chemin.slice(0, -1).forEach((k, i) => {
    if (Array.isArray(o) && typeof k === 'string') { o = o.find(x => x?.id === k); if (!o) throw new Error(`Introuvable : ${k}`); return; }
    if (o[k] == null) o[k] = typeof chemin[i + 1] === 'number' ? [] : {};
    o = o[k];
  });
  const k = chemin.at(-1);
  if (Array.isArray(o) && typeof k === 'string') {
    const i = o.findIndex(x => x?.id === k);
    if (valeur == null) { if (i >= 0) o.splice(i, 1); } else if (i >= 0) o[i] = valeur; else o.push(valeur);
  } else if (valeur == null && !Array.isArray(o)) delete o[k]; else o[k] = valeur ?? null;
  return e;
}

/* ---------- vraie application ---------- */
/** Un espace neuf : aucun élève, et les séances d'exemple en modèles à publier. */
function neuf(catalogue, etab) {
  const e = depart(catalogue);
  Object.assign(e, { etablissements: [{ id: id('e'), nom: etab, ville: '' }], classes: [], permis: {}, carnets: {}, evals: {}, codes: {}, binomes: {}, acces: {}, images: {}, prof: {}, journal: [] });
  e.seances = e.seances.filter(s => s.auteur !== 'ia').map(s => ({ ...s, classes: [], etat: 'brouillon' }));
  return e;
}
/** Un état sans rien, avant la connexion. */
const squelette = () => ({ version: 0, etablissements: [], classes: [], seances: [], exercices: [], permis: {}, carnets: {}, evals: {}, cours: COURS, designs: JSON.parse(JSON.stringify(DESIGNS)), ia: {}, journal: [], codes: {}, binomes: {}, acces: {}, sports: {}, images: {}, prof: {}, egal: 1 });
const entier = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const mot = (v, n) => typeof v === 'string' && v.length <= n;
const que = (o, cles) => !!o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k => cles.includes(k));
const chaque = (l, n, f) => Array.isArray(l) && l.length <= n && l.every(x => x == null || f(x));
/** Le serveur refuse tout ce qu'un écran d'élève ne peut pas produire. Vrai si le carnet est correct. */
function carnetCorrect(e, s, c) {
  const exo = v => e.exercices.some(x => x.id === v), si = (k, f) => c[k] == null || f(c[k]), communs = ['coach', 'coachId', 'fini'];
  if (!si('coach', v => mot(v, 40)) || !si('coachId', v => mot(v, 40)) || !si('fini', v => typeof v === 'boolean')) return false;
  if (s.type === 'sport') return que(c, [...communs, 'mesures', 'ressenti']) && si('ressenti', v => entier(v, 0, 3))
    && si('mesures', m => que(m, s.epreuves.flatMap(x => [...Array(x.essais).keys()].map(i => `${x.id}-${i}`))) && Object.values(m).every(v => typeof v === 'number' && v >= 0 && v <= 36000));
  if (s.type === 'classique') return que(c, [...communs, 'theme', 'series', 'reps', 'charge', 'repos', 'ateliers']) && si('theme', v => Object.hasOwn(THEMES, v)) && si('series', v => entier(v, 1, 8)) && si('reps', v => entier(v, 1, 50)) && si('charge', v => entier(v, 10, 100)) && si('repos', v => entier(v, 0, 600))
    && si('ateliers', l => chaque(l, 3, a => que(a, ['zone', 'exo', 'series', 'psy', 'mus', 'car', 'modif']) && (a.zone == null || ZONES.includes(a.zone)) && (a.exo == null || exo(a.exo)) && ['psy', 'mus', 'car'].every(k => a[k] == null || entier(a[k], 0, 3)) && (a.modif == null || entier(a.modif, 0, 4))
      && (a.series == null || chaque(a.series, 8, r => chaque(r, 5, v => v === 0 || v === 1)))));
  const effets = ['mus', 'res', 'car'].flatMap(k => RESSENTIS.circuit[k][1].map(m => `${RESSENTIS.circuit[k][0]} : ${m}`));
  return que(c, [...communs, 'niveau', 'cases', 'exos', 'bilan']) && si('niveau', v => entier(v, 0, s.niveaux.length - 1)) && si('bilan', b => que(b, ['psy', 'res', 'mus', 'car']) && Object.values(b).every(v => entier(v, 0, 3)))
    && si('cases', m => typeof m === 'object' && !Array.isArray(m) && Object.entries(m).every(([k, v]) => /^\d{1,2}-[0-5]$/.test(k) ? v === 'ok' || Object.hasOwn(NOREP, v) : /^\d{1,2}-r$/.test(k) && (RECUPS.includes(v) || (typeof v === 'string' && /^[\d:.,]{0,6}$/.test(v)))))
    && si('exos', l => chaque(l, 6, x => que(x, ['exo', 'nom', 'reps', 'effet']) && (x.exo == null || exo(x.exo)) && (x.nom == null || mot(x.nom, 60)) && (x.reps == null || mot(x.reps, 12)) && (x.effet == null || x.effet === '' || effets.includes(x.effet))));
}
const permisCorrect = (e, p) => !!p && typeof p === 'object' && Object.entries(p).every(([k, x]) => e.exercices.some(y => y.id === k) && que(x, ['rm', 'crit']) && (x.rm == null || (typeof x.rm === 'number' && x.rm > 0 && x.rm <= 1000)) && (x.crit == null || chaque(x.crit, 5, v => v === 0 || v === 1)));

globalThis.CARNET = { neuf, squelette, carnetCorrect, permisCorrect, THEMES, CRITERES, CRITERES_PERMIS, ZONES, FAMILLES, RESSENTIS, MODIFS, NOREP, RECUPS, FORMATS, PALIERS, BERGER, EVALS, MOTIFS,
  chargeMax, chargeDeTravail, permisValide, pointsCircuit, palier, avancement, seancesDe, classeDe, pointsEleve, suggestion, note, contraste, surCouleur,
  validerSeance, validerDesign, uneSeance, depart, poser, id, nouveauCode, eleveDuCode, binomeDe, coachValide, seancesCoachees,
  OPTIONS, MODULES, PALETTES, PROF, choixDe, moduleDe, choixProf, rang, sportsDe, tousSports, sportDe, records, MODULES_MUSCU, validerSport, MESURES, SPORTS, RESSENTI_SPORT, essaisDe, lireMesure, secondes, ecrireMesure, resultat, uneEpreuve, nouveauCodeClasse, classeDuCode, completer };
})();
