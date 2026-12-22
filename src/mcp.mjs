// MCP du carnet (stdio, sans dépendance). Ce que lit le modèle est en anglais ; ce que lisent profs et élèves est en français.
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { C, lire, modifier, rangerImage } from './magasin.mjs';

const S = (description, plus = {}) => ({ type: 'string', description, ...plus });
const I = (description, minimum, maximum) => ({ type: 'integer', description, minimum, maximum });
const objet = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const copie = v => JSON.parse(JSON.stringify(v));
const erreur = m => { throw new Error(m); };
const permis = (e, quoi) => { if (!e.ia[quoi]) erreur(`The teacher has turned off AI access to "${quoi}". Ask them to enable it on the "IA" page.`); };
const journal = (e, texte) => { e.journal.push({ date: new Date().toISOString(), texte }); e.journal = e.journal.slice(-200); };
const trouver = (l, id, quoi) => l.find(x => x.id === id) || erreur(`Unknown ${quoi}: ${id}`);

const EXO = objet({ exo: S('Exercise id from list_exercises (module "circuit"). Preferred.'), nom: S('French name, only when no library exercise fits', { maxLength: 60 }), reps: S('Repetitions or duration, e.g. "12" or "10 s"', { maxLength: 12 }) });
const EPREUVE = objet({ nom: S('Short French name, e.g. "50 m"', { maxLength: 40 }), mesure: S('temps = stopwatch, distance = metres, nombre = count, reussi = done or missed, match = won or lost', { enum: Object.keys(C.MESURES) }), essais: I('Attempts', 1, 12) }, ['nom', 'mesure', 'essais']);
const PRENOMS = { type: 'array', minItems: 1, maxItems: 60, items: { type: 'string', maxLength: 40 }, description: 'First names given by the teacher. Never invent them. For two students with the same name add an initial' };
const CHAMPS = {
  titre: S('Short French title shown to students', { maxLength: 80 }), objectif: S('One short French line: the goal', { maxLength: 200 }),
  classes: { type: 'array', items: { type: 'string' }, description: 'Class ids from get_overview' },
  theme: S('Machines only. Training theme; missing parameters take its defaults', { enum: Object.keys(C.THEMES) }),
  series: I('Machines only. Sets per station', 1, 8), reps: I('Machines only. Repetitions per set', 1, 50), charge: I('Machines only. Load in % of 1RM', 10, 100), repos: I('Machines only. Rest in seconds', 0, 600),
  ateliers: { type: 'array', minItems: 3, maxItems: 3, description: 'Machines only. Exactly 3 stations. Omit to let students choose their own', items: objet({ exo: S('Exercise id (module "classique")') }, ['exo']) },
  format: S('Circuits only. emom_alterne = one exercise per minute, in turn', { enum: Object.keys(C.FORMATS) }), duree: I('Circuits only. Minutes', 1, 60), parametre: S('Circuits only. What changes between levels, in French, e.g. "Charge et répétitions"', { maxLength: 80 }),
  niveaux: { type: 'array', minItems: 1, maxItems: 3, description: 'Circuits only. Difficulty levels, easiest first, same number of exercises in each', items: objet({ nom: S('French level name', { maxLength: 40 }), coef: { type: 'number', description: 'Score coefficient. Usual values: 0.6, 0.8, 1', exclusiveMinimum: 0, maximum: 2 }, tours: I('Rounds (or minutes for EMOM)', 1, 20), exos: { type: 'array', minItems: 1, maxItems: 6, items: EXO } }, ['nom', 'coef', 'tours', 'exos']) },
  sport: S('Other sports only. Sport id from get_overview. Missing sport: create_sport first'),
  epreuves: { type: 'array', minItems: 1, maxItems: 8, description: 'Other sports only. Events, in order. Omit to get the usual ones for the sport. Prefer 1 to 3: students enter one measure at a time', items: EPREUVE },
  libre: { type: 'boolean', description: 'Circuits only. Students pick the exercises themselves (personal project)' }, repsLibres: { type: 'boolean', description: 'Circuits only. Students pick the repetitions' },
};
const COULEUR = d => S(d, { pattern: '^#[0-9a-fA-F]{6}$' });
const DESIGN = {
  nom: S('Short French name', { maxLength: 40 }),
  couleurs: objet({ principale: COULEUR('Header and buttons'), accent: COULEUR('Highlights'), fond: COULEUR('Page background'), surface: COULEUR('Cards'), texte: COULEUR('Text') }),
  rayon: { type: 'number', minimum: 0, maximum: 24, description: 'Corner radius in px' }, largeur: { type: 'number', minimum: 75, maximum: 125, description: 'Heading width in %, 75 condensed to 125 expanded' }, motif: S('Header pattern', { enum: C.MOTIFS }),
  ...Object.fromEntries(Object.entries(C.OPTIONS).map(([k, [, l]]) => [k, S({ accueil: 'Student home layout: one featured session, list, grid, or a path of steps', menu: 'Menu position', entete: 'Header style', progression: 'Progress display', series: 'Shape of the set markers', densite: 'Spacing', police: 'Font: archivo sporty, fredoka round and playful, atkinson most readable, slab classic', casse: 'Heading case', taille: 'Text size', cartes: 'Card style', boutons: 'Button style' }[k], { enum: Object.keys(l) })])),
  modules: { type: 'object', additionalProperties: false, properties: Object.fromEntries(Object.keys(C.MODULES).map(k => [k, { type: 'boolean' }])), description: 'Parts of the booklet to show (true, default) or hide (false)' },
};
const DE_BASE = ['nom', 'couleurs', 'rayon', 'largeur', 'motif'];
const imageConnue = (e, r) => typeof r === 'string' && (Object.hasOwn(e.images, r) || CATALOGUE.some(x => x.img === r));

/** Reporte les champs reçus sur la séance, sans en laisser passer d'autres. */
function remplir(e, s, a) {
  const permisPour = s.type === 'sport' ? ['titre', 'classes', 'sport', 'epreuves'] : s.type === 'classique' ? ['titre', 'objectif', 'classes', 'theme', 'series', 'reps', 'charge', 'repos', 'ateliers'] : ['titre', 'objectif', 'classes', 'format', 'duree', 'parametre', 'niveaux', 'libre', 'repsLibres'];
  for (const k of Object.keys(a)) if (CHAMPS[k] && !permisPour.includes(k)) erreur(`"${k}" does not apply to a ${s.type} session`);
  if (a.theme && C.THEMES[a.theme]) Object.assign(s, { theme: a.theme }, C.THEMES[a.theme].defaut);
  for (const k of permisPour) if (a[k] !== undefined && !['ateliers', 'niveaux', 'epreuves'].includes(k)) s[k] = a[k];
  if (a.epreuves) s.epreuves = a.epreuves.map(x => C.uneEpreuve(String(x.nom ?? ''), x.mesure, x.essais));
  if (a.ateliers) { s.libre = false; s.ateliers = a.ateliers.map(x => ({ exo: x.exo, zone: e.exercices.find(y => y.id === x.exo)?.zone })); }
  if (a.niveaux) s.niveaux = a.niveaux.map(n => ({ nom: String(n.nom), coef: n.coef, tours: n.tours, exos: (n.exos || []).map(x => ({ ...(x.exo ? { exo: x.exo } : {}), nom: e.exercices.find(y => y.id === x.exo)?.nom || x.nom || '', reps: String(x.reps ?? '') })) }));
  if (s.libre && s.type === 'circuit' && !a.niveaux && s.niveaux.length > 1) s.niveaux = [{ ...s.niveaux[0], nom: 'Au choix', coef: 1 }];
  const v = C.validerSeance(e, s);
  if (v.erreurs.length) erreur(`Nothing was saved. Fix all of these:\n- ${v.erreurs.join('\n- ')}`);
  return v.avis;
}
const texte = (v, nom, max) => typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : erreur(`${nom}: 1 to ${max} characters`);
const lesEleves = l => Array.isArray(l) && l.length && l.length <= 60 ? l.map(p => ({ id: C.id('x'), prenom: texte(p, 'student', 40) })) : erreur('students: 1 to 60 first names');
const remplie = (e, s) => Object.keys(e.carnets).some(k => k.endsWith('/' + s));
const aDesDonnees = (e, x) => !!(e.acces[x] || e.evals[x] || Object.keys(e.permis[x] || {}).length || Object.keys(e.carnets).some(k => k.startsWith(x + '/')));
/** Un élève qui a commencé son carnet n'est retiré que par le prof, dans l'application. */
function oter(e, l) {
  const n = l.filter(x => aDesDonnees(e, x)).length; if (n) erreur(`Nothing was changed: ${n} student(s) already have data or an access code. Only the teacher can remove them, in the app.`);
  for (const x of l) { delete e.codes?.[x]; for (const [a, b] of Object.entries(e.binomes || {})) if (a === x || b === x) delete e.binomes[a]; }
}
const vueClasse = (e, c) => ({ id: c.id, nom: c.nom, schoolId: c.etab, design: c.design, students: c.eleves.map((x, i) => ({ id: x.id, student: e.ia.eleves ? x.prenom : `Élève ${i + 1}`, started: aDesDonnees(e, x.id) })), sessions: e.seances.filter(s => s.classes.includes(c.id)).map(s => ({ id: s.id, titre: s.titre, etat: s.etat })) });
const leSport = (e, id, a, x = {}) => {
  const n = { nom: a.nom ?? x.nom, icone: a.icone ?? x.icone ?? 'autre', epreuves: a.epreuves ? a.epreuves.map(y => [y.nom, y.mesure, y.essais]) : x.epreuves };
  const v = C.validerSport(e, id, n); if (v.length) erreur(`Nothing was saved. Fix all of these:\n- ${v.join('\n- ')}`); n.nom = n.nom.trim(); return n;
};
const rendu = (s, avis) => ({ id: s.id, etat: s.etat, url: `#/seance/${s.id}`, warnings: avis, note: 'Draft saved. Students do not see it until it is published (publish_session, or the teacher).', seance: s });

export const OUTILS = {
  get_overview: { description: 'Start here. Schools, classes (with student counts), existing sessions, designs, what the teacher lets you do, and the training rules: themes with their recommended ranges, circuit formats with their scoring.', inputSchema: objet({}), readOnly: true,
    run: () => { const e = lire(); return {
      access: { sessions: e.ia.seances, publish: e.ia.publier, classes: e.ia.classes, designs: e.ia.design, studentNames: e.ia.eleves },
      schools: e.etablissements.map(x => ({ id: x.id, nom: x.nom, classes: e.classes.filter(c => c.etab === x.id).map(c => ({ id: c.id, nom: c.nom, students: c.eleves.length, design: c.design })) })),
      sessions: e.seances.map(s => ({ id: s.id, sport: C.sportDe(s), type: s.type, titre: s.titre, etat: s.etat, auteur: s.auteur, classes: s.classes, detail: s.type === 'sport' ? s.epreuves.map(x => x.nom).join(', ') : s.type === 'classique' ? s.theme : s.format })),
      designs: e.designs.map(d => ({ id: d.id, nom: d.nom })), themes: C.THEMES, zones: C.ZONES, families: C.FAMILLES, formats: C.FORMATS, sports: C.tousSports(e), sportIcons: Object.keys(C.SPORTS), measures: C.MESURES,
      scoring: 'Each successful cell gives "pts". A complete round adds 10 bonus points (for emom, only with 15/20 s of rest). "coefSur" says what the level coefficient multiplies: the bonus, the total, or nothing.' }; } },
  list_exercises: { description: 'Exercise library: id, name, zone, muscles. Module "classique" = weight machines, "circuit" = bodyweight and light equipment.', readOnly: true,
    inputSchema: objet({ module: S('Library', { enum: ['classique', 'circuit'] }), zone: S('Zone or family from get_overview'), query: S('Text in the name or muscles') }, ['module']),
    run: a => lire().exercices.filter(x => x.module === a.module && (!a.zone || x.zone === a.zone) && (!a.query || `${x.nom} ${x.muscles}`.toLowerCase().includes(a.query.toLowerCase()))).map(({ id, nom, zone, muscles, dur }) => ({ id, nom, zone, muscles, difficulty: dur })) },
  get_session: { description: 'Full content of one session.', readOnly: true, inputSchema: objet({ id: S('Session id') }, ['id']), run: a => trouver(lire().seances, a.id, 'session') },
  get_class_results: { description: 'How a class is doing, to adapt the next session: progress, points, most frequent mistakes, feelings and requested changes per session. Students appear as "Élève n" unless the teacher shares first names.', readOnly: true, inputSchema: objet({ classId: S('Class id') }, ['classId']),
    run: a => {
      const e = lire(), c = trouver(e.classes, a.classId, 'class'), ss = C.seancesDe(e, c.id);
      return { classe: c.nom, sessions: ss.map(s => {
        const erreurs = {}, ressentis = {}, modifications = {}, plus = (o, k) => { o[k] = (o[k] || 0) + 1; };
        const noter = (r, type) => { for (const [k, [nom, mots]] of Object.entries(C.RESSENTIS[type])) if (r?.[k] != null) { ressentis[nom] ??= {}; plus(ressentis[nom], mots[r[k]]); } };
        const students = c.eleves.map((x, i) => {
          const k = e.carnets[`${x.id}/${s.id}`];
          if (k && s.type === 'classique') for (const t of k.ateliers || []) { if (!t) continue; noter(t, 'classique'); if (t.modif != null) plus(modifications, C.MODIFS[t.modif]); for (const r of t.series || []) (r || []).forEach((v, m) => { if (v === 0) plus(erreurs, C.CRITERES[m]); }); }
          if (k && s.type === 'circuit') { noter(k.bilan, 'circuit'); for (const v of Object.values(k.cases || {})) if (C.NOREP[v]) plus(erreurs, C.NOREP[v]); }
          if (k?.ressenti != null) { ressentis.Effort ??= {}; plus(ressentis.Effort, C.RESSENTI_SPORT[k.ressenti]); }
          return { student: e.ia.eleves ? x.prenom : `Élève ${i + 1}`, progress: Math.round(C.avancement(s, k) * 100), ...(k && s.type === 'circuit' ? { points: C.pointsCircuit(s, k).total, level: (k.niveau ?? 0) + 1 } : {}), ...(k && s.type === 'sport' ? { results: Object.fromEntries(s.epreuves.map(x => [x.nom, C.resultat(x, k)])) } : {}) };
        });
        return { id: s.id, titre: s.titre, type: s.type, mistakes: erreurs, feelings: ressentis, requestedChanges: modifications, students };
      }) };
    } },
  create_session: { description: 'Create a session as a draft. type "sport" = any sport except strength training (give "sport"; its usual events are filled in). Strength training has two types: "classique" = 3 weight-machine stations with a theme; "circuit" = AMRAP, EMOM or FOR TIME with 1 to 3 levels. Call get_overview first, and list_exercises for strength training, and use real ids. All text in French.',
    inputSchema: objet({ type: S('Session type', { enum: ['classique', 'circuit', 'sport'] }), ...CHAMPS }, ['type', 'titre']),
    run: a => modifier(e => {
      permis(e, 'seances');
      if (!['classique', 'circuit', 'sport'].includes(a.type)) erreur('type must be classique, circuit or sport');
      if (a.type === 'sport' && !Object.hasOwn(C.sportsDe(e), a.sport)) erreur(`sport must be one of: ${Object.keys(C.sportsDe(e)).join(', ')}. Add it first with create_sport if it is missing`);
      if (a.type === 'circuit' && !a.niveaux && !a.libre) erreur('A circuit needs "niveaux", or "libre": true');
      const s = { ...C.uneSeance(a.type, a.sport, C.sportsDe(e)), auteur: 'ia' }, avis = remplir(e, s, a);
      e.seances.push(s); journal(e, `Séance créée : ${s.titre}`); return rendu(s, avis);
    }).resultat },
  update_session: { description: 'Change an unpublished session. Send only the fields to change. A published session must be unpublished first with unpublish_session. Once students filled it, only titre, objectif and classes can change: use duplicate_session for the rest.', inputSchema: objet({ id: S('Session id'), ...CHAMPS }, ['id']),
    run: a => modifier(e => { permis(e, 'seances'); const s = trouver(e.seances, a.id, 'session'); if (s.etat !== 'brouillon') erreur('This session is published. Use unpublish_session first, or duplicate_session and change the copy.'); if (remplie(e, s.id) && Object.keys(a).some(k => !['id', 'titre', 'objectif', 'classes'].includes(k))) erreur('Students already filled this session: only titre, objectif and classes can change. Use duplicate_session for the rest.'); const n = copie(s), avis = remplir(e, n, a); e.seances[e.seances.indexOf(s)] = n; journal(e, `Séance modifiée : ${n.titre}`); return rendu(n, avis); }).resultat },
  duplicate_session: { description: 'Copy a session into a new draft.', inputSchema: objet({ id: S('Session id'), titre: CHAMPS.titre }, ['id']),
    run: a => modifier(e => { permis(e, 'seances'); const s = copie(trouver(e.seances, a.id, 'session')); Object.assign(s, { id: C.id('s'), etat: 'brouillon', auteur: 'ia' }); const avis = remplir(e, s, { titre: a.titre || `${s.titre} (copie)`.slice(0, 80) }); e.seances.push(s); journal(e, `Séance copiée : ${s.titre}`); return rendu(s, avis); }).resultat },
  publish_session: { description: 'Show a draft to its classes. Do it only when the teacher asked for it; otherwise leave the draft for review.', inputSchema: objet({ id: S('Session id') }, ['id']),
    run: a => modifier(e => { permis(e, 'publier'); const s = trouver(e.seances, a.id, 'session'), v = C.validerSeance(e, s); if (v.erreurs.length) erreur(`Not published. Fix all of these:\n- ${v.erreurs.join('\n- ')}`); if (!s.classes.length) erreur('Not published: the session has no class. Set "classes" with update_session.'); s.etat = 'publiee'; journal(e, `Séance publiée : ${s.titre}`); return { id: s.id, etat: s.etat, classes: s.classes, warnings: v.avis }; }).resultat },
  unpublish_session: { description: 'Hide a session from students. What they filled is kept.', inputSchema: objet({ id: S('Session id') }, ['id']),
    run: a => modifier(e => { permis(e, 'publier'); const s = trouver(e.seances, a.id, 'session'); s.etat = 'brouillon'; journal(e, `Séance dépubliée : ${s.titre}`); return { id: s.id, etat: s.etat }; }).resultat },
  delete_session: { description: 'Delete a session no student has filled.', destructive: true, inputSchema: objet({ id: S('Session id') }, ['id']),
    run: a => modifier(e => { permis(e, 'seances'); const s = trouver(e.seances, a.id, 'session'); if (s.etat === 'publiee') permis(e, 'publier'); if (remplie(e, s.id)) erreur('Students already filled this session. Only the teacher can delete it, in the app.'); e.seances.splice(e.seances.indexOf(s), 1); journal(e, `Séance supprimée : ${s.titre}`); return { deleted: a.id }; }).resultat },
  create_sport: { description: 'Add a sport missing from get_overview. Then use its id in create_session.', inputSchema: objet({ nom: S('Short French name', { maxLength: 30 }), icone: S('Closest icon', { enum: Object.keys(C.SPORTS) }), epreuves: { type: 'array', minItems: 1, maxItems: 8, description: 'Usual events for this sport, copied into each new session', items: EPREUVE } }, ['nom', 'epreuves']),
    run: a => modifier(e => { permis(e, 'seances'); const id = C.id('sp'), n = leSport(e, id, a); e.sports[id] = n; journal(e, `Sport ajouté : ${n.nom}`); return { id, ...n }; }).resultat },
  update_sport: { description: 'Change an added sport. Existing sessions keep their events. Built-in sports cannot be changed.', inputSchema: objet({ id: S('Sport id'), nom: S('Short French name', { maxLength: 30 }), icone: S('Closest icon', { enum: Object.keys(C.SPORTS) }), epreuves: { type: 'array', minItems: 1, maxItems: 8, description: 'Usual events for this sport, copied into each new session', items: EPREUVE } }, ['id']),
    run: a => modifier(e => { permis(e, 'seances'); if (!Object.hasOwn(e.sports, a.id)) erreur('Unknown or built-in sport.'); const n = leSport(e, a.id, a, e.sports[a.id]); e.sports[a.id] = n; journal(e, `Sport modifié : ${n.nom}`); return { id: a.id, ...n }; }).resultat },
  delete_sport: { description: 'Delete an added sport that no session uses.', destructive: true, inputSchema: objet({ id: S('Sport id') }, ['id']),
    run: a => modifier(e => { permis(e, 'seances'); if (!Object.hasOwn(e.sports, a.id)) erreur('Unknown or built-in sport.'); if (e.seances.some(s => s.sport === a.id)) erreur('Some sessions use this sport.'); journal(e, `Sport supprimé : ${e.sports[a.id].nom}`); delete e.sports[a.id]; return { deleted: a.id }; }).resultat },
  create_school: { description: 'Add a school.', inputSchema: objet({ nom: S('Name', { maxLength: 60 }), ville: S('Town', { maxLength: 60 }) }, ['nom']),
    run: a => modifier(e => { permis(e, 'classes'); const x = { id: C.id('e'), nom: texte(a.nom, 'nom', 60), ville: a.ville ? texte(a.ville, 'ville', 60) : '' }; e.etablissements.push(x); journal(e, `Établissement ajouté : ${x.nom}`); return x; }).resultat },
  update_school: { description: 'Rename a school or change its town.', inputSchema: objet({ id: S('School id'), nom: S('Name', { maxLength: 60 }), ville: S('Town', { maxLength: 60 }) }, ['id']),
    run: a => modifier(e => { permis(e, 'classes'); const x = trouver(e.etablissements, a.id, 'school'); if (a.nom !== undefined) x.nom = texte(a.nom, 'nom', 60); if (a.ville !== undefined) x.ville = a.ville ? texte(a.ville, 'ville', 60) : ''; journal(e, `Établissement modifié : ${x.nom}`); return x; }).resultat },
  delete_school: { description: 'Delete a school that has no class.', destructive: true, inputSchema: objet({ id: S('School id') }, ['id']),
    run: a => modifier(e => { permis(e, 'classes'); const x = trouver(e.etablissements, a.id, 'school'); if (e.classes.some(c => c.etab === x.id)) erreur('This school still has classes.'); if (e.etablissements.length < 2) erreur('At least one school is needed.'); e.etablissements.splice(e.etablissements.indexOf(x), 1); journal(e, `Établissement supprimé : ${x.nom}`); return { deleted: a.id }; }).resultat },
  get_class: { description: 'One class: student ids, whether each has started, and its sessions.', readOnly: true, inputSchema: objet({ id: S('Class id') }, ['id']), run: a => { const e = lire(); return vueClasse(e, trouver(e.classes, a.id, 'class')); } },
  create_class: { description: 'Add a class, with its students if the teacher gave their first names. Students then join with the class code shown in the app.', inputSchema: objet({ nom: S('Name, e.g. "2de 4"', { maxLength: 40 }), schoolId: S('School id from get_overview. Optional when there is only one'), students: PRENOMS, designId: S('Design id') }, ['nom']),
    run: a => modifier(e => {
      permis(e, 'classes'); const etab = a.schoolId ? trouver(e.etablissements, a.schoolId, 'school') : e.etablissements.length === 1 ? e.etablissements[0] : erreur(`schoolId is needed: ${e.etablissements.map(x => `${x.id} (${x.nom})`).join(', ')}`);
      const nom = texte(a.nom, 'nom', 40); if (e.classes.some(c => c.etab === etab.id && c.nom.toLowerCase() === nom.toLowerCase())) erreur('This class already exists in this school.');
      const c = { id: C.id('c'), etab: etab.id, nom, design: a.designId ? trouver(e.designs, a.designId, 'design').id : e.designs[0].id, code: C.nouveauCodeClasse(e), eleves: a.students ? lesEleves(a.students) : [] };
      e.classes.push(c); journal(e, `Classe ajoutée : ${c.nom}`); return vueClasse(e, c);
    }).resultat },
  update_class: { description: 'Rename a class, move it, change its design, add or remove students. Students who already started can only be removed by the teacher.', inputSchema: objet({ id: S('Class id'), nom: S('Name', { maxLength: 40 }), schoolId: S('School id'), designId: S('Design id'), addStudents: PRENOMS, removeStudents: { type: 'array', items: { type: 'string' }, description: 'Student ids from get_class' } }, ['id']),
    run: a => modifier(e => {
      permis(e, 'classes'); const c = trouver(e.classes, a.id, 'class');
      if (a.nom !== undefined) c.nom = texte(a.nom, 'nom', 40); if (a.schoolId) c.etab = trouver(e.etablissements, a.schoolId, 'school').id; if (a.designId) c.design = trouver(e.designs, a.designId, 'design').id;
      if (a.removeStudents) { a.removeStudents.forEach(x => trouver(c.eleves, x, 'student')); oter(e, a.removeStudents); c.eleves = c.eleves.filter(x => !a.removeStudents.includes(x.id)); }
      if (a.addStudents) c.eleves.push(...lesEleves(a.addStudents));
      journal(e, `Classe modifiée : ${c.nom}`); return vueClasse(e, c);
    }).resultat },
  delete_class: { description: 'Delete a class where no student has started.', destructive: true, inputSchema: objet({ id: S('Class id') }, ['id']),
    run: a => modifier(e => { permis(e, 'classes'); const c = trouver(e.classes, a.id, 'class'); oter(e, c.eleves.map(x => x.id)); for (const s of e.seances) s.classes = s.classes.filter(x => x !== c.id); e.classes.splice(e.classes.indexOf(c), 1); journal(e, `Classe supprimée : ${c.nom}`); return { deleted: a.id }; }).resultat },
  create_exercise: { description: 'Add an exercise to the library when none fits. Check list_exercises first. All text in French.',
    inputSchema: objet({ module: S('Library', { enum: ['classique', 'circuit'] }), nom: S('Name', { maxLength: 60 }), zone: S('Zone (classique) or family (circuit) from get_overview'), muscles: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 4 }, realisation: { type: 'array', items: { type: 'string', maxLength: 160 }, minItems: 1, maxItems: 4, description: 'Short safe instructions' }, criteres: { type: 'array', items: { type: 'string', maxLength: 160 }, minItems: 5, maxItems: 5, description: 'classique only: posture, amplitude, rythme, respiration, symétrie' } }, ['module', 'nom', 'zone', 'muscles', 'realisation']),
    run: a => modifier(e => {
      permis(e, 'seances');
      const zones = a.module === 'classique' ? C.ZONES : a.module === 'circuit' ? C.FAMILLES : erreur('module must be classique or circuit');
      const textes = (l, n, min, max) => Array.isArray(l) && l.length >= min && l.length <= max && l.every(t => typeof t === 'string' && t.length <= 160) ? l : erreur(`${n}: ${min} to ${max} short texts`);
      if (!zones.includes(a.zone)) erreur(`zone must be one of: ${zones.join(', ')}`);
      if (typeof a.nom !== 'string' || !a.nom.trim() || a.nom.length > 60) erreur('nom: 1 to 60 characters');
      if (e.exercices.some(x => x.module === a.module && x.nom.toLowerCase() === a.nom.trim().toLowerCase())) erreur('This exercise already exists.');
      const x = { id: C.id('x'), module: a.module, zone: a.zone, nom: a.nom.trim(), dur: 0, muscles: textes(a.muscles, 'muscles', 1, 4), criteres: a.module === 'classique' ? textes(a.criteres, 'criteres', 5, 5) : ['', '', '', '', ''], rea: textes(a.realisation, 'realisation', 1, 4), img: '' };
      e.exercices.push(x); journal(e, `Exercice ajouté : ${x.nom}`); return x;
    }).resultat },
  get_design: { description: 'Read one booklet design: colours, fonts, layouts, visible parts.', readOnly: true, inputSchema: objet({ id: S('Design id') }, ['id']), run: a => trouver(lire().designs, a.id, 'design') },
  create_design: { description: 'Create a booklet design: the look students see. Text contrast is checked (4.5 minimum). Green, orange and red are already used for the endurance, volume and force themes.', inputSchema: objet(DESIGN, DE_BASE),
    run: a => modifier(e => { permis(e, 'design'); const d = { id: C.id('d'), auteur: 'ia', ...Object.fromEntries(Object.keys(DESIGN).filter(k => a[k] !== undefined).map(k => [k, a[k]])) }; d.couleurs = couleurs(d.couleurs); verifier(d); e.designs.push(d); journal(e, `Design créé : ${d.nom}`); return d; }).resultat },
  update_design: { description: 'Change a design. Classes using it see the change at once. Send only the fields to change.', inputSchema: objet({ id: S('Design id'), ...DESIGN }, ['id']),
    run: a => modifier(e => { permis(e, 'design'); const d = trouver(e.designs, a.id, 'design'); const n = copie(d); for (const k of Object.keys(DESIGN)) if (a[k] !== undefined) n[k] = k === 'couleurs' ? couleurs({ ...d.couleurs, ...a.couleurs }) : k === 'modules' ? { ...d.modules, ...a.modules } : a[k]; verifier(n); e.designs[e.designs.indexOf(d)] = n; journal(e, `Design modifié : ${n.nom}`); return n; }).resultat },
  update_interface: { description: "Change the teacher's own screen: its look (any design), how classes and students are shown, and the sort order.", inputSchema: objet({ designId: S('Design id, or "" for the default look'), classes: S('Classes page', { enum: Object.keys(C.PROF.classes) }), eleves: S('Students of a class', { enum: Object.keys(C.PROF.eleves) }), tri: S('Sort: class order, first name, least advanced first, best first', { enum: Object.keys(C.PROF.tri) }) }),
    run: a => modifier(e => { permis(e, 'design'); for (const k of Object.keys(C.PROF)) if (a[k] !== undefined) { if (!Object.hasOwn(C.PROF[k], a[k])) erreur(`${k} must be one of: ${Object.keys(C.PROF[k]).join(', ')}`); e.prof[k] = a[k]; } if (a.designId) e.prof.design = trouver(e.designs, a.designId, 'design').id; else if (a.designId === '') delete e.prof.design; journal(e, 'Écran du prof modifié'); return e.prof; }).resultat },
  list_images: { description: 'Images that can be placed with set_image: the ones added by the teacher or by you, and the exercise library.', readOnly: true, inputSchema: objet({}), run: () => { const e = lire(); return { added: Object.keys(e.images), library: CATALOGUE.filter(x => x.img).map(x => ({ image: x.img, shows: x.nom })), exercisesWithoutImage: e.exercices.filter(x => !x.img).map(x => ({ id: x.id, nom: x.nom })) }; } },
  add_image: { description: 'Add an image file from this computer (webp, jpg or png, 4 MB at most), then place it with set_image. Use only images the teacher may use. Look at the image first: an exercise image must show a safe, correct posture.', inputSchema: objet({ path: S('Absolute path of the file') }, ['path']),
    run: a => { const e = lire(); if (!e.ia.seances && !e.ia.design) permis(e, 'seances'); let b; try { if (fs.statSync(a.path).size > 4_000_000) erreur('Image refusée : 4 Mo au plus'); b = fs.readFileSync(a.path); } catch (x) { erreur(x.code ? `Cannot read this file: ${x.code}` : x.message); } const image = rangerImage(b); return modifier(f => { f.images[image] = 1; journal(f, 'Image ajoutée'); return { image }; }).resultat; } },
  set_image: { description: 'Place an image on an exercise, a session cover, one event of a session, or a design header. image "" removes it.', inputSchema: objet({ target: S('Where', { enum: ['exercise', 'session', 'event', 'design'] }), id: S('Id of the exercise, session or design'), eventId: S('Event id (epreuves[].id in get_session), only for "event"'), image: S('From list_images or add_image') }, ['target', 'id', 'image']),
    run: a => modifier(e => {
      permis(e, a.target === 'design' ? 'design' : 'seances'); if (a.image && !imageConnue(e, a.image)) erreur('Unknown image. Use list_images or add_image.');
      const o = a.target === 'exercise' ? trouver(e.exercices, a.id, 'exercise') : a.target === 'design' ? trouver(e.designs, a.id, 'design') : ['session', 'event'].includes(a.target) ? trouver(e.seances, a.id, 'session') : erreur('target must be exercise, session, event or design');
      const x = a.target === 'event' ? trouver(o.epreuves || [], a.eventId, 'event') : o, k = a.target === 'design' ? 'image' : 'img'; if (a.image) x[k] = a.image; else if (a.target === 'exercise') x[k] = ''; else delete x[k];
      journal(e, `Image ${a.image ? 'placée' : 'retirée'} : ${x.nom || x.titre}`); return { target: a.target, id: a.id, image: a.image };
    }).resultat },
  apply_design: { description: 'Use a design for a class. Students see it at once.', inputSchema: objet({ designId: S('Design id'), classId: S('Class id') }, ['designId', 'classId']),
    run: a => modifier(e => { permis(e, 'design'); const d = trouver(e.designs, a.designId, 'design'), c = trouver(e.classes, a.classId, 'class'); c.design = d.id; journal(e, `Design ${d.nom} appliqué : ${c.nom}`); return { classe: c.nom, design: d.nom }; }).resultat },
};
const couleurs = c => Object.fromEntries(['principale', 'accent', 'fond', 'surface', 'texte'].map(k => [k, c?.[k]]));
function verifier(d) { const v = C.validerDesign(d); if (v.length) erreur(`Nothing was saved. Fix all of these:\n- ${v.join('\n- ')}`); }

export function appeler(nom, args = {}) {
  const o = Object.hasOwn(OUTILS, nom) ? OUTILS[nom] : erreur(`Unknown tool: ${nom}`);
  for (const k of o.inputSchema.required) if (args[k] == null) erreur(`Missing argument: ${k}`);
  for (const k of Object.keys(args)) if (!o.inputSchema.properties[k]) erreur(`Unknown argument: ${k}`);
  return o.run(args);
}
export function repondre(m) {
  const { method, params = {} } = m;
  if (method === 'initialize') return { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'carnet-muscu', version: '0.1.0' },
    instructions: 'Carnet EPS: PE booklets for school classes, for every sport (students are minors). Strength training ("muscu") is one sport among the others: do not favour it. You can manage schools, classes, sports, sessions, exercises, images, designs and the teacher\'s own screen; the teacher can turn off each access. Flow: get_overview first, list_exercises for strength training, optionally get_class_results, then create_session. New sessions are drafts: publish only when the teacher asks. Marks and student access codes stay with the teacher. Keep loads and volumes inside the theme ranges. Write student-facing text in short, simple French.' };
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: Object.entries(OUTILS).map(([name, o]) => ({ name, description: o.description, inputSchema: o.inputSchema, annotations: { readOnlyHint: !!o.readOnly, destructiveHint: !!o.destructive, openWorldHint: false } })) };
  if (method === 'tools/call') { try { return { content: [{ type: 'text', text: JSON.stringify(appeler(params.name, params.arguments || {})) }] }; } catch (e) { return { content: [{ type: 'text', text: e.message }], isError: true }; } }
  throw Object.assign(new Error(`Method not found: ${method}`), { code: -32601 });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const ecrire = o => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...o }) + '\n');
  readline.createInterface({ input: process.stdin }).on('line', l => {
    if (!l.trim()) return;
    let m; try { m = JSON.parse(l); } catch { return ecrire({ id: null, error: { code: -32700, message: 'Parse error' } }); }
    if (m.id === undefined) return;
    try { ecrire({ id: m.id, result: repondre(m) }); } catch (e) { ecrire({ id: m.id, error: { code: e.code || -32603, message: e.message } }); }
  });
}
