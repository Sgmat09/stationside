// Yellow alert and red alert (a nod to Star Trek). Yellow when the PC is busy, red
// when it is flat out: the two levels of docs/PROTOCOL.md ("busy" and "full"). The whole station takes the colour while it lasts. No sound.
// Read before studio.js: nothing is called at load time, everything happens in the module's functions.
//
// ALERTE.jaune and ALERTE.rouge go from 0 to 1; ALERTE.bat is their slow beat (one every two seconds at the fastest). The general light is
// tinted by majTeinte (studio.js), the beacons of the engine room by machines.js.
'use strict';

const ALERTE = (() => {
  const TAU = Math.PI*2, ABS = Math.abs;
  const TIENT = 10, ENCORE = 180, NOMS = ['', T('Yellow alert'), T('Red alert')], C = [0, 0xffc21f, 0xff2b1c], CLAIR = [0, 0xffe27a, 0xff6a55];   // seconds before stepping down; seconds before calling the crew again
  let voulu = 0, baisse = 0, phase = 0, appel = -1e9, appelFin = -1, dite = 0, crie = false, dit = [-1e9, -1e9, -1e9], souffle = 0, rampes = [], lettres = [], montre = -1, sol = 0, solN = 0, solT = 0; const appeles = new Set();
  const humains = f => Object.values(devs).filter(d => d.vue && !d.part && !d.arrive && !d.scene && !d.cours && !d.courses.length && f(d));

  // An idle dev runs to the desk, works there a while, then goes back to the break
  function* auPoste(p, rang) {
    const tant = () => !p.part && !!sess(p.id) && !!salle(p.id); p.etiq = null; p.v = 0; yield* attendre(p, .3+rang*.35, tant); p.porte = null; if (p.siege || p.couchette) yield* lever(p); while (p.assis > 0) { p.assis = Math.max(0, p.assis-p.dt*3); yield; } rendre(p); p.mode = 'debout'; p.lieu = 'route'; if (!tant()) return;
    if (rang < 3) bulle(p, [T('Back to my desk!'), T('Coming!'), T('Quick, quick!')][rang], 'ok', 2); const s = salle(p.id).siege; if (!(yield* aller(p, s.ax, s.az, { v: 3.3, tant })) || !salle(p.id)) return;
    if (yield* asseoir(p, salle(p.id).siege, tant)) { // stays as long as the alert is new; if it ends first, takes a breather with the others
      p.lieu = 'salle'; p.mode = 'tape'; const fin = temps+20+rang*2; while (temps < fin && voulu === 2 && tant() && !p.courses.length && sess(p.id).etat === 'repos') { if (!(p.ecoute > 0)) p.mode = 'tape'; p.regard = Math.sin(temps*.9+rang) > .8 ? .5 : 0; yield; } p.pauseA = voulu === 2 ? 0 : temps+9; }
  }
  function annonce(texte, genre, d) { const L = humains(q => q.lieu === 'salle' && !(q.ecoute > 0)), p = L.find(q => sess(q.id) && sess(q.id).etat === 'travail') || L[0] || (moi && moi.vue && moi.lieu !== 'lit' ? moi : null); if (!p) return; bulle(p, texte, genre, d); p.elan = 'hourra'; p.elanFin = temps+1.6; p.elanBond = 0; }
  function appelle() { // those finishing a game of table football come as soon as they let go of the handles
    if (temps > appelFin) return; for (const p of humains(q => (q.lieu === 'cafe' || q.lieu === 'lits' || q.lieu === 'route') && !appeles.has(q.id) && sess(q.id) && sess(q.id).etat === 'repos')) if (confie(p, auPoste(p, appeles.size))) appeles.add(p.id);
  }
  function change(avant, n) {
    if (n > avant) { if (temps-dit[n] > ENCORE) { raconte(n === 2 ? T('Red alert: the PC is flat out') : T('Yellow alert: the PC is busy')); dit[n] = temps; dite = n; } }
    else if (dite > n) { raconte(n ? T('Back to yellow alert') : T('Alert over: the PC can breathe')); dite = n; }   // the end is told only if the start was: the log has only three lines
    if (n === 2) { crie = temps-appel > ENCORE; if (crie) { annonce(T('Red alert! All to your stations!'), 'mot', 4.5); appelFin = temps+15; appeles.clear(); } appel = temps; souffle = 0; }
    else if (avant === 2) { appelFin = -1; if (crie) annonce(T('Red alert over'), 'ok', 3.5); souffle = temps+6; }   // time for the rush to settle
  }
  const lache = p => { p.ouf = 0; if (p.geste === 'eponge') p.geste = null; };
  function pasSouffle() { // everyone mops their brow
    if (souffle && temps > souffle) { souffle = 0; humains(q => q.lieu === 'salle' && q.siege && (q.surcharge || !q.geste)).forEach((p, i) => { p.geste = 'eponge'; p.ouf = temps+2.6; if (i < 2) bulle(p, i ? T('We held on.') : T('Phew!'), 'ok', 2.4); }); }
    for (const k in devs) { const p = devs[k]; if (!p.ouf) continue; if (temps > p.ouf || p.scene || p.lieu !== 'salle' || !p.siege || p.assis < .9) lache(p); else { p.geste = 'eponge'; p.mode = 'tape'; p.porte = null; p.regard = 0; } }   // no mug in hand
  }

  // The page: the panel of the top bar, and the one of the small window
  function affiche(n) {
    if (montre === n) return; montre = n; const a = $('alerte'), m = $('alertemini'); a.hidden = m.hidden = !n; if (n) { a.querySelector('b').textContent = m.textContent = NOMS[n]; a.className = m.className = n === 2 ? 'rouge' : 'jaune'; a.title = n === 2 ? T('The PC is flat out') : T('The PC is busy'); }
    document.body.classList.toggle('alerterouge', n === 2); document.body.classList.toggle('alertejaune', n === 1);
  }

  // Light strips at the foot of the back walls, with a wave running towards the middle of the station; a beacon now and then in the corridor
  function dessineRampes(k, c, clair, t) {
    for (const r of rampes) { const u = 1-ABS(r.x-PLAN.L/2)/(PLAN.L/2+3), w = Math.pow(.5+.5*Math.cos((phase-u*1.6)*TAU), 3), e = k*(.30+.95*w); V.boite(ID, r.x, r.y, r.z, r.l*mel(.2, 1, k), .075, .035, .012, w > .55 ? clair : c, { e }); if (w > .35) halo([r.x, r.y+.04, r.z+.1], .95, c, .42*k*w); }
  }
  // The name of the alert lights up on the corridor floor, stays a few seconds, then the plate closes; the lights stay
  const SOL_S = 6;
  function pasSol(dt) {
    if (voulu && voulu !== solN) { sol = Math.max(0, sol-dt/.5); if (!sol) { solN = voulu; solT = SOL_S; } }
    else if (voulu && solT > 0) { sol = Math.min(1, sol+dt/1.2); if (sol === 1) solT -= dt; } else sol = Math.max(0, sol-dt/1.2);
    if (!voulu && !sol) solN = 0;
  }
  function dessineSol(n, k, c) {
    const e = doux(.45, 1, k)*(.55+.55*ALERTE.bat), mots = n === 2 ? MACHINES.dessinable(T('RED ALERT'), 'RED ALERT') : MACHINES.dessinable(T('YELLOW ALERT'), 'YELLOW ALERT'), z = PLAN.zc-.50, q = doux(0, 1, k);
    for (const x of lettres) { V.boite(ID, x, .012, z, 10.4*q, .012, 1.0, .005, 0x120d12); if (k < .5) continue; MACHINES.ecrit(V, RX(TR(ID, x, .030, z), -Math.PI/2), mots, .155, c, e, .150, 7.4);   // the plate opens, then the word lights up
      for (const a of [-1, 1]) for (let i = 0; i < 3; i++) { const v = Math.pow(.5+.5*Math.cos((phase*2-i/3)*TAU), 2); V.boite(ID, x+a*(4.12+i*.36), .026, z, .20, .014, .75, .005, c, { e: k*(.25+.9*v) }); } }
  }

  const module = {
    nom: 'alerte', jaune: 0, rouge: 0, bat: 0, get niveau() { return voulu; },
    batis() {
      rampes = []; lettres = []; const pose = (x0, x1, y, z) => { const n = Math.max(1, Math.round((x1-x0)/.62)), l = (x1-x0)/n; for (let i = 0; i < n; i++) rampes.push({ x: x0+(i+.5)*l, y, z, l: l-.10 }); };
      for (const s of PLAN.salles) { if (s.pont) pose(s.x+.25, s.x+s.l-.25, s.hMur-.15, s.z+.11); else if (s.haut) pose(s.x+.2, (s.genre === 'bureau' ? salle('#quartiers').x : s.x+s.l)-.2, 2.21, .125); else for (const [a, b] of [[.12, s.porte-.85], [s.porte+.85, s.l-.12]]) if (b-a > .5) pose(s.x+a, s.x+b, 1.835, s.z+.08); }
      const L = PLAN.L-1, n = Math.max(1, Math.floor(L/13)); for (let i = 0; i < n; i++) lettres.push(.5+L*(i+.5)/n);
      for (const k in devs) if (devs[k].ouf) lache(devs[k]); appeles.clear();   // a runner stopped on the way by the new layout is called again
    },
    recu(av, n, direct) {
      const r = n.pc.regime, v = r === 'fond' ? 2 : r === 'charge' ? 1 : 0; if (direct) { voulu = v; baisse = souffle = 0; appelFin = -1; crie = false; dite = v; module.rouge = +(v === 2); module.jaune = +(v === 1); if (v) dit[v] = temps; if (v === 2) appel = temps; affiche(v); }
      else if (v > voulu) { const a = voulu; voulu = v; baisse = 0; change(a, v); affiche(v); }
    },
    pas(dt) {
      const r = etat.pc.regime, v = r === 'fond' ? 2 : r === 'charge' ? 1 : 0; if (v < voulu) { if ((baisse += dt) > TIENT) { const a = voulu; voulu = v; baisse = 0; change(a, v); affiche(v); } } else baisse = 0;   // a passing dip does not lift the alert
      module.rouge = borne(module.rouge+(voulu === 2 ? dt/.9 : -dt/2.5), 0, 1); module.jaune = borne(module.jaune+(voulu === 1 ? dt/1.4 : -dt/2.5), 0, 1);
      phase = (phase+dt/(voulu === 2 ? 2 : 3.2)) % 1; module.bat = .5-.5*Math.cos(phase*TAU); pasSouffle(); appelle(); pasSol(dt);
    },
    arret() { affiche(0); for (const k in devs) if (devs[k].ouf) lache(devs[k]); },   // set aside in the middle of an alert: nothing of it stays on screen
    dessine(t) {
      const { rouge: R, jaune: J } = module, k = Math.max(R, J); if (k < .01) return; const n = R >= J ? 2 : 1, c = C[n], clair = CLAIR[n]; dessineRampes(k, c, clair, t); if (sol > .01) dessineSol(solN, sol, C[solN]);
      const q = Math.max(2, Math.round(PLAN.L/(n === 2 ? 5 : 8))); for (let i = 0; i < q; i++) { const x = PLAN.L*(i+.5)/q, a = phase*TAU+i*1.9; lumiere(x+Math.sin(a)*1.5, PLAN.zc+Math.cos(a)*.7, 2.6, c, (n === 2 ? 1.15 : .55)*k*(.55+.45*module.bat)); }
    }
  };
  MODULES.push(module); return module;
})();
