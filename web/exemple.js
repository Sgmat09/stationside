// An example state and scenario, for screenshots and tests (?exemple=1, or the file opened directly): the same contract as the
// real server (docs/PROTOCOL.md), without a server. The page reads EXEMPLE.lire(), and EXEMPLE.pas(dt) makes time pass.
// Switches, to add to the address and to combine:
//   regime=tranquille|normal|charge|fond   use of the PC (processor, graphics card, memory, disks and network follow)
//   nuit=1                                 nobody is working or in the cafeteria any more
//   absent=1 · retour=1                    the human is away · comes back after RETOUR_A seconds
//   genre=compile|essais|simule|jeu|images|envoi   every room at the same work; genre=tous: one per room
//   evenement=fini|fini-grand|rate|rate-grand|memoire|memoire-grand   after EVENEMENT_A seconds; several, separated by commas
//   annonce=1 (to all the other rooms) · annonce=3 (to three)   at the same moment, one drone to each
//   montre=rien|agents|attend|repond|reserve|message|fini|note|mot|escapade|ordinateur   a single little story, for the guide of the animations
//   scenario=tout                          everything, one after the other, in four minutes
//   amenagement=0 to 7                     every room furnished the same (0 office · 1 corner · 2 shared · 3 lounge · 4 workshop · 5 reading · 6 cockpit · 7 garden)
//   vitrine=<room>|*                       only that room, or the whole station, without the bars and buttons (the guide shows it so)
//   ordinateurs=1 to 4                     the other computers linked, moored behind the station
//   salles=0 to 12 · eteintes=0 (no sleeping session) · avance=seconds · fige=1 (a still picture) · fiche=%23machines
'use strict';
const ETAT_EXEMPLE = {
  version: 'exemple', heure: '23:43', enJeu: false, caches: 0, avis: '',
  pc: { reserve: false, jusqua: null, ralentis: 0, prochain: '20:00', processeur: 34, carte: 22, memoire: 41, disques: [{ nom: 'C:', part: 3, libre: 1.4e12, total: 2e12 }, { nom: 'D:', part: 18, libre: 5.5e11, total: 1e12 }], reseau: { recu: 12.4e6, envoye: 8e5 }, regime: 'normal', nuit: false, present: true, retour: null, moments: [{ id: 1, texte: 'every day, from 20:00 to 23:00' }] },
  sessions: [
    { id: 'analysis', nom: 'Sales data analysis', etat: 'calcul', depuis: '2 h 45', geste: 'Waits for the computation to end',
      agents: [], travaux: [
        { nom: 'forecast', titre: 'Forecast over three years', fraction: 0.71, fin: '01:01', annoncee: '00:13', coeurs: 8,
          mesure: '51 months computed out of 72 · one month every 3 min', pourquoi: 'The computation is moving, the session waits for it',
          couleur: 'bon', etapes: [['20:58', 'Computation started'], ['22:10', '24 months done'], ['23:31', '48 months done']],
          journal: ['Month 49: 18,060 orders, 163 regions', 'Month 50: 18,061 orders, 163 regions', 'Month 51: 18,062 orders, 163 regions'] } ] },
    { id: 'website', nom: 'Website redesign', etat: 'travail', depuis: '12 min', geste: 'Draws the mockups',
      agents: [ { id: 'a1', nom: 'flat mockup', geste: 'Draws the icons' }, { id: 'a2', nom: 'illustrated mockup', geste: 'Writes the code' },
                { id: 'a3', nom: 'mobile mockup', geste: 'Checks a picture' } ],
      travaux: [ { nom: 'mockups', titre: 'Three home page mockups', fraction: 0.4, fin: '00:20', coeurs: 1, mesure: '1 step out of 2',
          pourquoi: 'Three agents are working', couleur: 'bon', etapes: [['23:40', 'Brief written']], journal: [] } ] },
    { id: 'translation', nom: 'User guide translation', etat: 'attend', depuis: '2 h 10', geste: '', question: 'Should product names stay in English in the Spanish version?\n1. Keep them all\n2. Translate the descriptive ones', agents: [], travaux: [] },
    { id: 'mobile', nom: 'Mobile app', etat: 'travail', depuis: '35 min', geste: 'Runs the tests',
      agents: [ { id: 'b1', nom: 'review', geste: 'Reviews the changes' } ],
      travaux: [ { nom: 'app-tests', titre: 'Test suite', fraction: 0.18, fin: '00:25', coeurs: 6, mesure: '1,060 tests out of 5,892 · no failure',
          pourquoi: '5 programs computing', couleur: 'bon', etapes: [['23:35', 'Tests started']], journal: [] } ] },
    { id: 'research', nom: 'Research on solar batteries', etat: 'repos', depuis: '6 h 05', geste: '', agents: [], travaux: [] },
    { id: 'assistant', nom: 'General assistant', etat: 'repos', depuis: '12 min', geste: '', agents: [], travaux: [] },
    { id: 'release', nom: 'Desktop app release', etat: 'calcul', depuis: '1 h 20', geste: 'Builds the installer', agents: [],
      travaux: [ { nom: 'build', titre: 'Installer build', fraction: 0.55, fin: '23:40', depasse: true, coeurs: 0, mesure: 'Packaging: 55%',
          pourquoi: 'No computation for 22 min', couleur: 'alerte', etapes: [['22:50', 'Packaging started']], journal: ['[ 55% ] compressing files'] } ] }
  ],
  // Open sessions with nothing new for more than 24 h: they sleep in the dark sector.
  eteintes: ['Newsletter draft', '3D product renders', 'Payment page', 'Database migration', 'Video captions',
    'Customer survey', 'Logo and brand guide', 'Bug triage', 'Speed improvements', 'Disk cleanup', 'Settings screen', 'Server update'].map((nom, i) => ({ id: 'e' + i, nom, depuis: T`${i+1} d` })),
  finis: [
    { id: 'f4', quand: '20:57', jours: 0, session: 'analysis', titre: 'Full test suite', resultat: '5,892 tests passed, 0 failures', bon: true },
    { id: 'f3', quand: '19:38', jours: 0, session: 'analysis', titre: 'Full test suite', resultat: '2 failures, fixed right away', bon: false },
    { id: 'f2', quand: '17:29', jours: 0, session: 'analysis', titre: 'Forecast over 14 months', resultat: 'Error margin: 2.2%', bon: true },
    { id: 'f1', quand: '11:05', jours: 2, session: 'research', titre: 'Literature review', resultat: '24 sources compared', bon: true } ],
  notes: [{ id: 'assistant', nom: 'General assistant', date: 1, quand: '23:31', duree: '38 min', erreur: false, texte: 'The three posters are ready, in both languages.' }],
  messages: [], ordinateurs: []
};
// The other computer, only shown by ordinateurs=1 to 4 (or by the guide)
const ORDINATEURS_EXEMPLE = [{ nom: 'Tower', etat: 'ouvert', processeur: 12, memoire: 31, coeurs: 16, pris: 0, taches: [] },
  { nom: 'Old laptop', etat: 'eteint', processeur: null, memoire: null, coeurs: 0, pris: 0, pourquoi: 'No answer: off, asleep, or not on this network.', taches: [] },
  { nom: 'Server', etat: 'ouvert', processeur: 88, memoire: 64, coeurs: 32, pris: 24, taches: [{ id: 'forecast', titre: 'Forecast over three years', session: 'analysis', coeurs: 16, depuis: '2 h 45' }, { id: 'app-tests', titre: 'Test suite', session: 'mobile', coeurs: 8, depuis: '8 min' }] },
  { nom: 'Mini', etat: 'pause', processeur: null, memoire: null, coeurs: 0, pris: 0, taches: [] }];
// What the example makes happen, in a loop (seconds), to show every movement.
const SCENARIO = { duree: 90, faits: [
  { a: 4,  fait: 'message', de: 'mobile', vers: 'analysis', texte: 'Are your sales figures final?' },
  { a: 14, fait: 'agent_arrive', session: 'mobile', agent: { id: 'b2', nom: 'tests', geste: 'Runs the tests' } },
  { a: 19, fait: 'annonce', de: 'mobile', texte: 'The API has changed: pull the latest version' },   // to everybody: one drone each
  { a: 24, fait: 'attend', session: 'website' },         // the dev goes to wait in front of the human's desk
  { a: 36, fait: 'repond', session: 'translation' },     // the human has answered: the dev goes back to work in his room
  { a: 44, fait: 'fini', session: 'mobile', titre: 'Test suite', resultat: '5,892 tests passed' },     // crate carried to the archives
  { a: 52, fait: 'agent_part', session: 'mobile', agent: 'b1' },
  { a: 58, fait: 'pc_reserve', oui: true },               // the human takes the PC: computations slow down
  { a: 70, fait: 'pc_reserve', oui: false },
  { a: 74, fait: 'repond', session: 'website' },
  { a: 80, fait: 'repos', session: 'mobile', note: 'All tests pass. The start screen now opens twice as fast.' } ] };       // goes to the cafeteria; the loop then restores the starting state
// Everything the use of the PC changes, one after the other (?scenario=tout)
const SCENARIO_TOUT = { duree: 240, faits: [
  { a: 6,   fait: 'genres' },                              // one kind of work per room
  { a: 18,  fait: 'annonce', texte: 'The API has changed: pull the latest version' },
  { a: 34,  fait: 'regime', regime: 'charge' },
  { a: 50,  fait: 'regime', regime: 'fond' },
  { a: 66,  fait: 'evenement', quoi: 'memoire' },
  { a: 80,  fait: 'evenement', quoi: 'rate' },
  { a: 96,  fait: 'evenement', quoi: 'rate-grand' },
  { a: 116, fait: 'regime', regime: 'normal' },
  { a: 122, fait: 'evenement', quoi: 'fini' },
  { a: 136, fait: 'evenement', quoi: 'fini-grand' },
  { a: 156, fait: 'absent' },                              // the human leaves; the sessions stop one after the other
  { a: 162, fait: 'regime', regime: 'tranquille' },
  { a: 188, fait: 'nuit', oui: true },
  { a: 212, fait: 'retour' } ] };                          // the night ends, a robot brings the summary
const USAGES = { tranquille: [8, 4, 38, 0, 1, 4e4, 1e4], normal: [34, 22, 41, 3, 18, 12.4e6, 8e5], charge: [69, 46, 63, 36, 58, 45e6, 6e6], fond: [97, 91, 82, 74, 96, 118e6, 32e6] };   // processor, graphics card, memory, disks C: and D:, received and sent per second
const GENRES_EXEMPLE = [['compile', 'Builds the app'], ['simule', 'Simulates the traffic'], ['essais', 'Runs the tests'], ['jeu', 'Tries it out'], ['images', 'Looks at a picture'], ['envoi', 'Publishes the site']];
// A single little story, for the guide of the animations (montre=…); "rien": ordinary life
const DEMONSTRATIONS = {
  note: [{ a: 1, fait: 'repos', session: 'website', note: 'The three mockups are ready. The third one is the easiest to read.' }],
  mot: [{ a: 2, fait: 'nuit', oui: true }], rien: [], escapade: [], agents: [1, 4, 8].map((a, i) => ({ a, fait: 'agent_arrive', session: 'analysis', agent: { id: 'g' + i, nom: 'helper', geste: 'Writes the code' } })).concat({ a: 34, fait: 'agent_part', session: 'analysis', agent: 'g0' }),
  attend: [{ a: 1, fait: 'attend', session: 'website' }], repond: [{ a: 4, fait: 'repond', session: 'translation' }], ordinateur: [{ a: 1.5, fait: 'envoie', session: 'website' }, { a: 17, fait: 'revient', session: 'website' }], reserve: [{ a: 2, fait: 'pc_reserve', oui: true }],
  message: [{ a: 1, fait: 'message', de: 'mobile', vers: 'analysis', texte: 'Are your sales figures final?' }], fini: [{ a: 1, fait: 'fini', session: 'website', titre: 'Three home page mockups', resultat: 'Chosen: the third one' }] };
const RETOUR_A = 4, EVENEMENT_A = 3;
// The texts above stay in English here; those of web/lang/<code>.json take their place when the page reads them
const traduit = v => typeof v === 'string' ? LANG.words[v] ?? v : Array.isArray(v) ? v.map(traduit) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, /^(id|session|de|vers|etat|genre|couleur|regime)$/.test(k) ? x : traduit(x)])) : v;
const EXEMPLE = (() => {
  const Q = new URLSearchParams(location.search), tout = Q.get('scenario') === 'tout', scenario = tout ? SCENARIO_TOUT : SCENARIO, depart = structuredClone(ETAT_EXEMPLE), n = parseInt(Q.get('salles')), maintenant = new Date().setHours(23, 43, 0, 0) / 1000;   // the hour shown by the demo
  if (n >= 0) depart.sessions = Array.from({ length: Math.min(n, 12) }, (_, i) => { const b = ETAT_EXEMPLE.sessions, c = structuredClone(b[i % b.length]); if (i >= b.length) c.id += '-' + Math.floor(i / b.length + 1); return c; });
  for (const f of depart.finis) { f.date = new Date((maintenant - f.jours * 86400) * 1000).setHours(...f.quand.split(':'), 0, 0) / 1000; f.sessionNom = (ETAT_EXEMPLE.sessions.find(s => s.id === f.session) || {}).nom || ''; }
  for (const s of depart.sessions) s.pose = maintenant - (s.depuis.startsWith('6 h') ? 21900 : 720);   // only the session idle for six hours is in bed
  if (AMENAGEMENTS[Q.get('amenagement')]) AMENAGEMENTS.splice(0, AMENAGEMENTS.length, AMENAGEMENTS[Q.get('amenagement')]);   // a single one chosen: every room has it
  depart.ordinateurs = structuredClone(ORDINATEURS_EXEMPLE.slice(0, parseInt(Q.get('ordinateurs')) || 0));
  if (Q.get('eteintes') === '0') depart.eteintes = [];
  const usage = (e, r) => { e.pc.regime = r; const [p, c, m, C, D, recu, envoye] = USAGES[r]; Object.assign(e.pc, { processeur: p, carte: c, memoire: m, disques: e.pc.disques.map((d, i) => ({ ...d, part: i ? D : C })), reseau: { recu, envoye } }); }, dorment = e => { for (const s of e.sessions) if (s.etat !== 'attend') Object.assign(s, { etat: 'repos', geste: '', genre: '', agents: [], travaux: [] }); };
  const auTravail = (e, quoi) => e.sessions.forEach((s, i) => { const [genre, geste] = GENRES_EXEMPLE.find(g => g[0] === quoi) || GENRES_EXEMPLE[i % GENRES_EXEMPLE.length], vite = genre === 'images' || genre === 'envoi'; Object.assign(s, { genre, geste, question: '', etat: vite ? 'travail' : 'calcul' });
    if (vite) s.travaux = []; else s.travaux = [{ nom: 'genre-' + i, titre: geste, fraction: .08 + (i * .37) % .85, fin: '00:40', coeurs: [8, 3, 5, 1][i % 4], mesure: '', pourquoi: 'The computation is moving, the session waits for it', couleur: 'bon', etapes: [], journal: [] }]; if (!s.agents.length) s.agents = [{ id: 'g' + i, nom: 'helper', geste }]; });
  const calme = Q.get('regime') === 'tranquille' || Q.has('nuit') && Q.get('nuit') !== '0'; // nothing runs: no comings and goings either
  if (calme) { dorment(depart); usage(depart, 'tranquille'); depart.pc.nuit = Q.has('nuit') && Q.get('nuit') !== '0'; } else if (USAGES[Q.get('regime')]) usage(depart, Q.get('regime'));
  if (Q.has('genre')) auTravail(depart, Q.get('genre')); if (Q.has('absent') || Q.has('retour')) depart.pc.present = false;
  const seuls = calme || Q.has('annonce') || Q.has('genre') || Q.has('evenement') || Q.has('retour') || Q.has('absent') || Q.has('montre'), faits = seuls && !tout ? structuredClone(DEMONSTRATIONS[Q.get('montre')] || []) : scenario.faits.slice();   // a switch that tells something: nothing else gets mixed in
  if (!tout) { if (Q.has('retour')) faits.push({ a: RETOUR_A, fait: 'retour' }); (Q.get('evenement') || '').split(',').filter(Boolean).forEach((quoi, i) => faits.push({ a: EVENEMENT_A + i * 2, fait: 'evenement', quoi }));
    if (Q.has('annonce')) faits.push({ a: EVENEMENT_A, fait: 'annonce', texte: 'The API has changed: pull the latest version', combien: Math.max(0, parseInt(Q.get('annonce'))-1) && parseInt(Q.get('annonce')) }); }
  let e = structuredClone(depart), t = 0, fait = 0, tour = 0, vu = 0, main = false;
  // Progress of the tasks, as a fraction per second: the test suite ends when the scenario says so
  const vitesse = (s, w) => { const f = faits.find(q => q.fait === 'fini' && q.session === s.id && q.titre === w.titre); return w.couleur === 'alerte' ? 0 : f ? .8 / f.a : s.etat === 'calcul' ? .00012 : .0005; };
  const reserver = (oui, jusqua) => { e.pc.reserve = oui; e.pc.jusqua = oui ? jusqua || null : null; e.pc.ralentis = oui ? 2 : 0; e.pc.processeur = oui ? 18 : USAGES[e.pc.regime][0]; };
  const evenement = quoi => { const [genre, grand] = quoi.split('-'), rate = genre === 'rate', s = e.sessions.find(q => q.etat === 'travail' || q.etat === 'calcul') || e.sessions[0]; if (genre === 'memoire') { e.pc.memoire = grand ? 97 : 92; return; } if (!s) return;
    s.travaux = s.travaux.slice(1); e.finis.unshift({ id: 'ev' + tour + '-' + t.toFixed(1), quand: e.heure, date: maintenant + t, session: s.id, sessionNom: s.nom, titre: grand ? 'Forecast over 14 months' : 'Test suite', resultat: rate ? '3 failures' : 'Everything passed', bon: !rate, duree: grand ? 5 * 3600 : 14 * 60 }); };
  const joue = f => {
    if (f.fait === 'regime') { usage(e, f.regime); if (f.regime === 'tranquille') dorment(e); return; }
    if (f.fait === 'annonce') { // as in real life: three seconds from one message to the next
      const de = e.sessions.find(q => q.id === f.de) || e.sessions.find(q => q.etat === 'travail') || e.sessions[0], a = e.sessions.filter(q => q !== de).slice(0, f.combien || 11); if (f.rang === undefined) f = { ...f, rang: 0 }; if (!de || !a[f.rang]) return;
      e.messages.push({ id: 'a' + tour + '-' + f.a, de: de.id, vers: a[f.rang].id, texte: f.texte, date: maintenant + t }); const suite = { ...f, a: f.a + 3, rang: f.rang + 1 }; let i = fait; while (i < faits.length && faits[i].a <= suite.a) i++; faits.splice(i, 0, suite); return; }
    if (f.fait === 'genres') return auTravail(e, 'tous');
    if (f.fait === 'evenement') return evenement(f.quoi);
    if (f.fait === 'nuit') { e.pc.nuit = f.oui; return; }
    if (f.fait === 'absent') { e.pc.present = false; return; }
    if (f.fait === 'retour') { Object.assign(e.pc, { present: true, nuit: false, retour: { id: 'r' + tour, absence: '1 h 20', finis: 2, rates: 0, attendent: 1 } }); return; }
    const s = e.sessions.find(q => q.id === (f.session || f.de)), regle = (etat, geste) => Object.assign(s, { etat, geste, depuis: '1 min', pose: maintenant + t, question: '' });
    if (f.fait === 'pc_reserve') { if (!main) reserver(f.oui, '01:00'); return; }
    if (!s) return; const tour0 = e.ordinateurs[0];
    if (f.fait === 'envoie' && tour0) { s.travaux.unshift({ nom: 'loin', titre: 'Every screen size', fraction: .05, fin: '00:10', coeurs: 0, ailleurs: tour0.nom, mesure: '', pourquoi: '', couleur: 'bon', etapes: [], journal: [] }); Object.assign(tour0, { processeur: 82, pris: 16, taches: [{ id: 'loin', titre: 'Every screen size', session: s.id, coeurs: 16, depuis: '1 min' }] }); return; }
    if (f.fait === 'revient' && tour0) { s.travaux = s.travaux.filter(w => w.nom !== 'loin'); Object.assign(tour0, { processeur: 9, pris: 0, taches: [] }); return; }
    if (f.fait === 'message') e.messages.push({ id: 'm' + tour + '-' + f.a, de: f.de, vers: f.vers, texte: f.texte, date: maintenant + t });
    else if (f.fait === 'agent_arrive') s.agents.push({ ...f.agent });
    else if (f.fait === 'agent_part') s.agents = s.agents.filter(a => a.id !== f.agent);
    else if (f.fait === 'attend') { regle('attend', ''); s.question = 'Which mockup do you prefer?'; }
    else if (f.fait === 'repond') regle('travail', 'Back to work');
    else if (f.fait === 'repos') { regle('repos', ''); s.genre = ''; s.agents = []; if (f.note) { s.travaux = []; e.notes = [{ id: s.id, nom: s.nom, date: maintenant + t, quand: e.heure, duree: '40 min', erreur: false, texte: f.note }, ...e.notes.filter(n => n.id !== s.id)]; } }
    else if (f.fait === 'fini') { s.travaux = s.travaux.filter(w => w.titre !== f.titre); e.finis.unshift({ id: 'fini' + tour, quand: e.heure, date: maintenant + t, session: s.id, sessionNom: s.nom, titre: f.titre, resultat: f.resultat, bon: true, duree: 40 * 60 }); }
  };
  return {
    lire: () => { e.maintenant = maintenant + t; e.heure = `23:${43 + Math.min(16, Math.floor(t / 60))}`; const parts = s => { const n = s.travaux.reduce((a, w) => a + w.coeurs, 0); return { processeur: Math.min(100, Math.round(n * 4.2)), carte: s.genre === 'jeu' ? 28 : 0, memoire: Math.round(1 + n * .6) }; };
      for (const s of e.sessions) s.prend = parts(s); const fort = s => Math.max(...Object.values(s.prend)), tete = [...e.sessions].sort((a, b) => fort(b) - fort(a))[0]; e.pc.gourmande = tete && fort(tete) >= 5 ? tete.id : null; return traduit(structuredClone(e)); },
    pas(dt) { // returns true when there is something new to read
      t += dt; let neuf = false; const allure = e.pc.reserve ? .4 : 1;
      for (const s of e.sessions) for (const w of s.travaux) if (w.fraction !== null) w.fraction = Math.min(.99, w.fraction + vitesse(s, w) * dt * allure);
      while (fait < faits.length && faits[fait].a <= t - tour * scenario.duree) { joue(faits[fait++]); neuf = true; }
      if (!seuls && t - tour * scenario.duree >= scenario.duree) { tour++; fait = 0; for (let i = faits.length-1; i >= 0; i--) if (faits[i].rang) faits.splice(i, 1); const pc = e.pc; e = structuredClone(depart); if (main) e.pc = pc; neuf = true; }
      if (t - vu >= 1) { vu = t; neuf = true; } return neuf;
    },
    agir(o) { // what the real server would do
      if (o.quoi === 'prendre') { main = true; reserver(true, o.duree ? `0${o.duree / 3600 - 1}:45` : null); }
      else if (o.quoi === 'rendre') { main = false; reserver(false); }
      else if (o.quoi === 'prevoir') { if (o.de === o.a) return { ok: false, erreur: T('the start and the end are at the same time') }; e.pc.moments.push({ id: Date.now(), texte: T`${o.jours.length ? o.jours.map(j => JOURS[j]()).join(', ') : T('next time')}, from ${o.de} to ${o.a}` }); }
      else if (o.quoi === 'oublier') e.pc.moments = e.pc.moments.filter(m => m.id !== o.id);
      else if (o.quoi === 'vu') e.notes = e.notes.filter(n => !(o.notes[n.id] >= n.date));
      return { ok: true, erreur: '' };
    }
  };
})();
