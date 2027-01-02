// The moments: tasks finished or failed, memory almost full, and the user: at their desk, in their quarters, coming back.
// Read before studio.js: nothing is called at load time,
// everything happens in the module's functions (room frame, D: still scenery, V: what moves, as in salles.js).
//
// Two simple ideas hold it together. A scene never keeps a room or a seat: only a session id, read again at every step.
// Those it brings in (firefighters, summary carrier) have a "mission" that resumes where it was when the studio is rebuilt.
'use strict';

MODULES.push((() => {
  // ───────────── Gestures: arms laid over each one's life, without taking it over; they stop by themselves ─────────────
  const bG = [0, 0, 0], bD = [0, 0, 0], met3 = (q, x, y, z) => { q[0] = x; q[1] = y; q[2] = z; };
  const GESTES = { // t: the time; h: true for a human; e: shoulder height
    hourra(p, t, h, e) { const w = Math.sin(t*8.5+p.n*1.7), y = e+.45; met3(bG, .47-.05*w, y+.05*w, .05); met3(bD, -.47-.05*w, y-.05*w, .05); },   // in a V: the head is wide
    applaudit(p, t, h, e) { const c = Math.abs(Math.sin(t*8+p.n)); met3(bG, .03+.13*c, e+.02, .36); met3(bD, -.03-.13*c, e+.02, .36); },
    danse(p, t, h, e) { const w = Math.sin(t*Math.PI*2+p.n*.8); met3(bG, .40, e+.02+.42*w, .10); met3(bD, -.40, e+.02-.42*w, .10); },
    panique(p, t, h, e) { const w = .03*Math.sin(t*11); met3(bG, .33, e+.34+w, .10); met3(bD, -.33, e+.34-w, .10); },
    extincteur(p, t, h, e) { met3(bG, .15, e-.04, .33); met3(bD, -.13, e+.05, .36); }
  };
  const fait = (p, geste, s, bond = 0) => { p.elan = geste; p.elanFin = temps+s; p.elanBond = bond; };
  function pasGestes(dt) {
    for (const p of persos) { if (!p.elan) continue; if (p.couchette) { p.elan = null; continue; } const h = p.genre === 'humain';
      if (p.elanFin < temps) { p.y = Math.max(0, p.y-dt*1.2); if (!p.y) p.elan = null; continue; }
      if (p.porte === 'caisse' || p.porte === 'dossier' || p.lieu === 'lit') { p.y = 0; continue; }
      GESTES[p.elan](p, temps, h, h ? (p.hS || .6)+.36 : .66); for (let i = 0; i < 3; i++) { p.mg[i] += (bG[i]-p.mg[i])*.7; p.md[i] += (bD[i]-p.md[i])*.7; }
      if (p.elan === 'hourra' && p.v < .05) p.tangage += (-.26-p.tangage)*.25; p.y += ((p.elanBond && !p.siege ? p.elanBond*Math.abs(Math.sin(temps*Math.PI*2+p.n*.8)) : 0)-p.y)*.6; }
  }
  const corps = p => { const M = RY(TR(ID, p.x+p.ox+p.ex, p.y, p.z+p.oz+p.ez), p.r); for (let i = 0; i < 9; i++) M[i] *= p.echelle; return M; };

  // ───────────── Their quarters ─────────────
  let lit = null, chevet = null, socle = null, panneau = null;
  function meubleQuartiers() {
    const s = salle('#quartiers'), M = repere(s), F = { fin: 1 }, nuit = 0x2f4b86, or = 0xd9b45a;
    // the bed, head against the left wall, under the porthole
    D.boite(M, 1.36, .06, .84, 2.42, .26, 1.34, .05, COUL.boisFonce); D.boite(M, 1.38, .30, .84, 2.28, .20, 1.22, .08, 0xf3efe6, F); D.boite(M, .19, .06, .84, .12, 1.08, 1.42, .05, COUL.boisFonce); D.boite(M, .255, .44, .84, .07, .60, 1.26, .035, 0x46578c, F); for (const z of [.44, .84, 1.24]) D.boite(M, .285, .52, z, .04, .44, .36, .02, 0x5a6ca6, F);
    D.boite(M, .43, .48, .84, .20, .44, .92, .09, 0xe8dcc6, { fin: 1, rz: .30 }); D.boite(M, .68, .47, .84, .42, .15, .86, .07, 0xfdfbf5, F); D.boite(M, 1.80, .33, .84, 1.46, .215, 1.36, .07, nuit, F); D.boite(M, 1.14, .36, .84, .24, .205, 1.37, .07, 0xf3efe6, F); D.boite(M, 2.26, .34, .84, .13, .215, 1.365, .03, or, F);
    bloc(s, .12, .1, 2.60, 1.52); lit = { x: s.x, z: s.z+.84, bord: { x: s.x+1.40, z: s.z+1.40, r: 0, ax: s.x+1.40, az: s.z+1.97 } };
    // bedside table and night light
    D.boite(M, .43, 0, 1.84, .46, .46, .42, .04, COUL.bois); D.boite(M, .43, .46, 1.84, .50, .04, .46, .015, COUL.boisClair); D.boite(M, .665, .24, 1.84, .012, .14, .30, .005, COUL.boisClair); D.boule(M, .68, .31, 1.84, .02, or); D.cyl(M, .40, .50, 1.80, .085, .03, .01, or); D.cyl(M, .40, .53, 1.80, .025, .13, .008, or); livres(M, .50, .50, 1.95, 2, 31); bloc(s, .18, 1.60, .70, 2.08); chevet = TR(M, .40, .64, 1.80);
    // low bookcase at the back, right of the porthole, with its keepsakes
    rayonnage(M, 4.00, .30, 1.14, 1.02, 0, 7); D.boule(M, 3.66, 1.21, .30, .14, 0x4f86b8); D.cyl(M, 3.66, 1.05, .30, .09, .04, .01, or); D.boite(M, 4.02, 1.06, .30, .26, .20, .03, .01, or); D.boite(M, 4.02, 1.08, .318, .21, .15, .012, .004, 0x8fd0e8); D.cyl(M, 4.36, 1.06, .30, .07, .10, .02, COUL.terre, { tp: -.2 }); for (const [x, y] of [[-.05, 1.22], [.05, 1.24], [0, 1.30]]) D.boule(M, 4.36+x, y, .30, .075, COUL.vert3); bloc(s, 3.40, .1, 4.60, .50);
    cadre(M, .62, .84, .10, .52, .40, 0); guirlande(s, M, .25, s.l-.25, 2.20, .14);
    // the lounge corner: sofa, coffee table, armchair, floor lamp
    canape(M, .56, 3.52, Math.PI/2, 1.62, 0xc9694a); D.boite(M, .60, .44, 3.06, .15, .30, .32, .07, or, { fin: 1, rz: .3 }); bloc(s, .12, 2.68, .98, 4.36); D.cyl(M, 1.70, 0, 3.52, .23, .03, .01, 0x3d4a5b); D.cyl(M, 1.70, .03, 3.52, .04, .34, .01, 0x3d4a5b); D.cyl(M, 1.70, .36, 3.52, .40, .05, .02, COUL.bois); blocRond(s, 1.70, 3.52, .40, .2); tasseChaude(s, M, 1.58, .41, 3.40, or); livres(M, 1.82, .41, 3.62, 2, 5);
    fauteuil(M, 2.80, 3.74, -2.0, 0x3f7f7a); bloc(s, 2.40, 3.34, 3.20, 4.14); lampadaire(s, M, .36, 2.40, 0xf0d9a8, .52); plante(M, 1.72, 4.40, .9, 1); bloc(s, 1.54, 4.22, 1.90, 4.58);
    // the model of their ship, on a lit stand, near the porthole
    const xm = s.l-.80; D.cyl(M, xm, 0, 1.62, .46, .06, .02, COUL.boisFonce); D.cyl(M, xm, .06, 1.62, .34, .40, .03, 0x33456e); D.cyl(M, xm, .46, 1.62, .40, .05, .02, COUL.boisFonce); D.cyl(M, xm, .505, 1.62, .31, .012, .004, 0x8fd8ff, { e: .85 }); blocRond(s, xm, 1.62, .46, .2); socle = TR(M, xm, .96, 1.62);
  }
  function maquette(t) { // it turns slowly above its stand
    const m = RZ(RY(TR(socle, 0, .03*Math.sin(t*.9), 0), t*.22), .07), b = 0xeef1f4, F = { fin: 1 }; V.boite(m, 0, -.09, .02, .20, .17, .86, .07, b, F); V.boite(m, 0, -.05, .52, .13, .11, .34, .05, b, F); V.boite(m, 0, .05, .22, .11, .09, .26, .04, 0x1d3a5e, F); V.boite(m, 0, .07, -.18, .13, .08, .34, .03, 0x2f4b86, F);
    for (const a of [-1, 1]) { V.boite(m, a*.25, -.035, -.12, .36, .035, .40, .015, 0x2f4b86, { ry: a*.30 }); V.boite(m, a*.43, -.06, -.14, .07, .09, .46, .03, 0xd9b45a, F); V.cyl(m, a*.09, -.06, -.45, .055, .12, .015, 0x33404f, { rx: Math.PI/2 }); halo(pt(m, a*.09, 0, -.52), .20, 0x6fc4ff, .7); }
    halo([m[9], .56, m[11]], .75, 0x8fd8ff, .22);
  }

  // ───────────── The user, in bed: sitting on the edge (a = 0), then lying down (a = 1); s: asleep; their arms hold a book when reading ─────────────
  function dessAuLit(p) {
    const { a, s } = p.lit, L = p.look, h = L.haut, pe = L.peau, u = doux(0, .62, a), v = doux(.30, 1, a), th = mel(mel(-.02, .78, v), mel(-.02, 1.33, v), s), res = Math.sin(p.t*mel(2, 1.15, s)), hx = lit.x+mel(1.40, mel(1.18, 1.44, s), u), hy = mel(.55, .665, u)+.05*Math.sin(Math.PI*u), hz = mel(lit.bord.z, lit.z, u);
    const M = RY(TR(ID, hx, hy, hz), Math.PI/2*u); for (let i = 0; i < 9; i++) M[i] *= p.echelle; const I = RX(ID, -th), B = RX(M, -th), j = doux(.12, .72, a);
    for (const k of [1, -1]) { const [ge, c] = coude([k*.10, 0, .02], [k*mel(.13, .11, j), mel(-.42, -.03, j)+.14*Math.sin(Math.PI*j), mel(.27, .54, j)], .275, [k*.12*(1-j), .1+j, 1-j]); V.membre(M, [k*.10, 0, .02], ge, .088, L.bas); V.membre(M, ge, c, .078, L.bas, .07); V.boite(M, c[0], c[1]-.105*(1-j)-.05*j, c[2]+.05, .15, .11, .25, .05, 0x2a2f3a, { fin: 1, rx: -1.35*j }); }
    V.s.met(TR(B, 0, 0, 0), .185, .11, .14, .10, L.bas); V.s.met(TR(B, 0, .22, .006*res), .215, .235, .155+.007*res, .13, h, 0, .10); V.s.met(TR(B, 0, .045, 0), .20, .035, .15, .03, nuance(h, .72)); for (const k of [1, -1]) V.boite(B, k*.19, .37, 0, .13, .04, .18, .015, 0xe5c25f); V.boite(B, 0, .12, .148, .03, .28, .02, .008, 0xe5c25f);
    const lire = v*(1-s);
    for (const k of [1, -1]) { const m = pt(I, k*mel(.16, mel(.15, k > 0 ? .05 : .13, s), v), mel(.19, mel(.27, k > 0 ? .13 : .20, s), v), mel(.25, mel(.37, .185, s), v)), q = pt(I, k*.235, .365, 0), [c, f] = coude(q, m, .245, [k*.9, -.6, -.45]); V.membre(M, q, c, .073, h); V.membre(M, c, f, .064, h, .056); V.s.met(TR(M, f[0], f[1], f[2]), .068, .068, .068, .068, pe); }
    V.s.met(TR(B, 0, .47, 0), .07, .07, .07, .06, pe); p.cligne = s > .5 ? .10 : (p.t+p.n) % 3.7 < .13 ? .12 : 1; const H = RX(RY(TR(B, 0, .50, 0), mel(.05*Math.sin(p.t*.4), -.42, s)), mel(mel(0, .42, v), .04, s)); tete(H, L, p, pe, L.cheveu);
    if (lire > .3) { const m = RX(TR(B, 0, mel(.10, .20, lire), .42), -.42), w = doux(.90, 1, (p.t*.16) % 1); for (const k of [1, -1]) { const q = RY(m, k*.30); V.boite(q, k*.095, 0, .012, .19, .27, .018, .006, 0xb8483e); V.boite(q, k*.092, .012, -.006, .17, .245, .022, .006, 0xfaf6ea); } if (w > 0 && w < 1) V.boite(RY(m, mel(.3, Math.PI-.3, w)), .09, .015, -.006, .17, .24, .006, .002, 0xfffdf4); V.boite(RY(m, .30), .095, .09, .026, .09, .09, .006, .002, 0xe5c25f); }
    const c = doux(.62, 1, a); if (c > .02) { const n = 0x35549a, F = { fin: 1 }; V.boite(ID, lit.x+1.46, .46, lit.z, .74, .06+.37*c+.008*res, .92, .15, n, F); V.boite(ID, lit.x+2.02, .46, lit.z, .84, .06+.27*c, .74, .13, n, F); V.boite(ID, lit.x+1.13, .46, lit.z, .17, .06+.36*c+.008*res, .95, .08, 0xf3efe6, F); }
    if (s > .6) { const q = pt(H, 0, .30, .1), { R, U, E } = cam; for (let i = 0; i < 3; i++) { const c = (p.t*.24+i/3) % 1, k = (.075+.11*c)*Math.min(1, c*6)*(1-doux(.80, 1, c))*doux(.6, 1, s); if (k < .01) continue; const x = .30+.42*c+.06*Math.sin(p.t*1.6+i*2), y = .16+.95*c, m = [R[0], R[1], R[2], U[0], U[1], U[2], E[0], E[1], E[2], q[0]+R[0]*x+U[0]*y, q[1]+R[1]*x+U[1]*y, q[2]+R[2]*x+U[2]*y], o = { e: .85 }; V.boite(m, 0, k*.62, 0, k*1.5, k*.34, k*.3, k*.12, 0xcfe2ff, o); V.boite(m, 0, -k*.96, 0, k*1.5, k*.34, k*.3, k*.12, 0xcfe2ff, o); V.boite(m, 0, -k*.95, 0, k*.34, k*1.9, k*.28, k*.12, 0xcfe2ff, { e: .85, rz: -.66 }); } }
  }
  const dodo = p => etat.pc.nuit || p.lit.t > 1200;     // at night, or after twenty minutes of reading
  function borde(p) { // their place in bed: their label follows them above the pillow
    const q = p.lit; p.x = lit.x+mel(1.40, .62, q.a); p.z = mel(lit.bord.z, lit.z, q.a); p.r = Math.PI/2*q.a; p.v = p.y = p.ox = p.oz = p.ex = p.ez = 0; p.assis = 1; p.siege = null; p.lieu = 'lit'; p.mode = 'debout'; p.porte = null; p.dessin = dessAuLit; p.haut = mel(1.68, mel(1.80, 1.28, q.s), q.a);
  }
  function* absence(p) {
    const parti = () => !etat.pc.present;
    if (p.lieu !== 'lit') { yield* lever(p); while (p.assis > 0) { p.assis = Math.max(0, p.assis-p.dt*3); yield; } p.lieu = 'route'; p.mode = 'debout'; p.porte = null; if (!(yield* asseoir(p, lit.bord, parti))) return; yield* attendre(p, .5); p.lit = { a: 0, s: 0, t: 0 }; }
    const q = p.lit; while (parti()) { q.t += p.dt; q.a = Math.min(1, q.a+p.dt/1.7); q.s = borne(q.s+(q.a === 1 && dodo(p) ? p.dt/2.2 : -p.dt/1.2), 0, 1); borde(p); yield; }
    while (q.a > 0) { q.s = Math.max(0, q.s-p.dt/.8); if (!q.s) q.a = Math.max(0, q.a-p.dt/1.4); borde(p); yield; }
    p.dessin = null; p.haut = undefined; p.lit = null; p.siege = lit.bord; p.x = lit.bord.x; p.z = lit.bord.z; p.r = 0; p.lieu = 'route'; yield* lever(p);
  }

  // ───────────── Those we bring in: they come out of the airlock, do their job and leave ─────────────
  const SERVICE = '#service';
  function recrute(mission, look, o) { const p = new Perso('robot', SAS-1.5, PLAN.zc, Math.PI/2, look); p.id = SERVICE; p.lieu = 'route'; Object.assign(p, o); p.mission = mission; ajoute(p); confie(p, mission(p)); return p; }

  // The return: a robot brings the summary of the break, only once
  let raconteId = '', ditId = '', dossierFin = 0;
  const phrase = r => { const q = []; if (r.finis) q.push(r.finis > 1 ? T`${r.finis} tasks done` : T`${r.finis} task done`); if (r.rates) q.push(r.rates > 1 ? T`${r.rates} tasks failed` : T`${r.rates} task failed`); if (r.attendent) q.push(r.attendent > 1 ? T`${r.attendent} sessions are waiting for you` : T`${r.attendent} session is waiting for you`); const d = r.absence && r.absence.replace(/ /g, '\u00a0'), l = q.join(', '); return q.length ? d ? T`While you were away (${d}): ${l}.` : T`While you were away: ${l}.` : d ? T`Nothing new while you were away (${d}).` : T('Nothing new while you were away.'); };
  const dejaDit = id => id === ditId || !FICTIF && garde.lit('retour') === id;
  function* messager(p) {
    const utile = () => etat.pc.present && !!moi; p.porte = p.dit ? null : 'dossier'; p.etiq = p.dit ? null : ['port', T('Summary')]; if (!p.sorti) { yield* sortirDuSas(p, 2); p.sorti = true; }
    if (!p.dit) { const s = salle('#bureau'); if (yield* aller(p, s.x+s.l-1.14, s.z+.78, { v: 2.1, tant: utile })) { yield* tourner(p, .35); for (let t = 0; utile() && (moi.lieu !== 'poste' && t < 40 || reduit && t < 170); t += p.dt) yield; // window shrunk: it waits until it can be read
        if (utile()) { p.dit = true; ditId = p.retour.id; if (!FICTIF) garde.ecrit('retour', ditId); p.etiq = null; p.mode = 'parle'; bulle(p, phrase(p.retour), 'mot', 10); moi.ecoute = 5; moi.vu = p; yield* attendre(p, 1.4); p.porte = null; dossierFin = temps+90; yield* attendre(p, 8.8); } } }
    p.porte = null; p.etiq = null; p.mode = 'debout'; yield* rentrerAuSas(p); p.fini = true;
  }
  function accueille(r) { if (r.id === raconteId && persos.some(p => p.mission === messager) || dejaDit(r.id)) return; if (r.id !== raconteId) { raconteId = r.id; raconte(phrase(r), true); } recrute(messager, { haut: 0xd9b45a, corps: 0xf6f1e4, oeil: 0xffe08a }, { retour: r, noeud: true }); }

  // The firefighters
  function* pompier(p) {
    const c = p.cas; if (!p.sorti) { yield* attendre(p, .2+p.rang*.55); p.x = SAS-1.5; p.z = PLAN.zc; yield* aller(p, SAS+1.2, PLAN.zc, { v: 2.6 }); p.sorti = true; }
    if (!p.agi) { const s = salle(c.id), q = s && !c.fini && devantFoyer(s, p.rang); if (q && (yield* aller(p, q.x, q.z, { v: 3.5, tant: () => !c.fini }))) { yield* tourner(p, Math.atan2(q.fx-p.x, q.fz-p.z), 14); p.arrose = { x: q.fx, y: q.fy, z: q.fz }; yield* attendre(p, c.grand ? 4.4 : 3.2); p.arrose = null; c.eteint = true; yield* attendre(p, .5); if (!p.rang) bulle(p, T('Fire is out!'), 'ok', 2.6); p.enMain = null; fait(p, 'hourra', 1.6, .08); yield* attendre(p, 1.9); p.enMain = 'extincteur'; } p.agi = true; p.arrose = null; }
    yield* rentrerAuSas(p); p.fini = true;
  }
  // Where it burns: the top of the compute cabinets, otherwise the dev's screen, otherwise the middle of the room
  function foyers(s) { if (s.armoires) return s.armoires.map(a => a.haut); const e = ecrans.find(q => q.salle === s && q.poste === 'dev'); return [e && e.c[1] ? e.c : [s.cx, .8, s.cz]]; }
  function devantFoyer(s, rang) { const F = foyers(s), f = F[[0, F.length-1, F.length >> 1][rang]], b = s.armoires && s.devant || s.visite || s.passage; let x = b.x+[0, .85, -.85][rang], z = b.z+[0, .10, .10][rang]; if (!libre(x, z)) { const [i, j] = procheLibre(x, z); x = G.x+(i+.5)*G.c; z = G.z+(j+.5)*G.c; } return { x, z, fx: f[0], fy: f[1], fz: f[2] }; }

  // ───────────── The scenes: one big one at a time, three waiting; the small ones together, one per room ─────────────
  let petites = [], file = [], grande = null; const connus = new Set(), alertesVues = new Map(); let mem90 = false, mem96 = false;
  const OR = 0xffcf4a, FETE = [0xff5a6e, 0x4fc3ff, 0xffd24a, 0x7be08a, 0xc88bff];
  function lance(sc) { sc.t = 0; if (sc.grand) { file.push(sc); while (file.length > 3) file.shift(); } else { const la = petites.filter(q => q.id === sc.id); if (la.length < 3 && !la.some(q => q.genre === sc.genre && !q.parti)) petites.push(sc); } }
  const finit = sc => { sc.fini = true; if (sc.genre === 'memoire' && sc.parti) MACHINES.tremble = MACHINES.alerte = 0; };
  function oublie() { for (const sc of petites) finit(sc); if (grande) finit(grande); petites = []; file = []; grande = null; fusees.length = eclairs.length = 0; }
  // The place of a party: the room, or the corridor in front of the archives when the session has just closed
  function lieuDe(sc) { const s = salle(sc.id); if (s) return s; const a = salle('#archives'), x = a.x+a.porte; return { cx: x, cz: PLAN.zc, x: x-1.6, z: PLAN.zc-1, l: 3.2, p: 2, couloir: true }; }
  const enveloppe = (t, d, m = .6, r = .8) => doux(0, m, t)*(1-doux(d-r, d, t));
  function cerne(s, k) { if (k < .02) return; const M = repere(s), o = { e: k }; for (const [x, z, a, b] of [[s.l/2, .15, s.l-.2, .08], [s.l/2, s.p-.24, s.l-.2, .08], [.15, s.p/2, .08, s.p-.3], [s.l-.15, s.p/2, .08, s.p-.3]]) V.boite(M, x, .03, z, a, .014, b, .004, 0xff3020, o); }   // a red edge on the floor, around the room

  // The party: a golden star bursts out in the middle of the room, confetti, coloured spotlights, and the crew dances
  const rappele = p => { const e = sess(p.id); return p.part || !e || e.etat === 'attend'; };   // their session is leaving or waits for an answer: the party stops there
  function* danseur(p, sc) { const r0 = p.r; let t = -.12*(p.n%5); p.mode = 'debout'; while (!sc.fini && !p.part && t < sc.duree-.6) { t += p.dt; if (t > 0) { fait(p, 'danse', .25, .12); const q = t % 4; p.r = r0+(q > 2.8 ? Math.PI*2*doux(2.8, 3.9, q) : .42*Math.sin(q*Math.PI*2/1.4)); } yield; } p.r = r0; }
  function* heureux(p, sc) { yield* lever(p); p.lieu = 'route'; p.mode = 'debout'; p.porte = null; bulle(p, sc.grand ? T('We did it!') : T('Done!'), 'ok', sc.grand ? 5 : 3); yield* tourner(p, .45); while (!sc.fini && !rappele(p) && sc.t < sc.duree-1.1) { fait(p, 'hourra', .25, .15); yield; } }
  function pluie(x, y, z, vx, vy, vz, n, ecart) { for (let i = 0; i < n; i++) { const a = Math.random()*6.283, r = Math.sqrt(Math.random())*ecart; grains.met('confetti', x, y, z, vx+Math.sin(a)*r, vy*(.65+.6*Math.random()), vz+Math.cos(a)*r, 0, .082); } }   // confetti large enough to be seen from far away
  const SALVES = [.45, 1.5, 2.5, 3.5, 4.5];
  function pasFete(sc) {
    const s = lieuDe(sc), k = sc.t; if (!sc.parti) { sc.parti = true; sc.duree = (PC.nuit > .5 ? 4 : 7)+(sc.grand ? 5 : 0); sc.n = 0; const d = devs[sc.id]; if (d && d.lieu === 'salle' && !d.cours) confie(d, heureux(d, sc)); for (const r in robots) if (robots[r].id === sc.id && robots[r].lieu === 'poste') confie(robots[r], danseur(robots[r], sc)); }
    while (sc.n < (sc.grand ? 9 : SALVES.length) && k > (SALVES[sc.n] ?? 4.5+(sc.n-4)*1.1) && k < sc.duree-.8) { const n = sc.n++; if (!n) { pluie(s.cx, 1.8, s.cz, 0, 4.4, 0, sc.grand ? 120 : 90, 2.6); grains.jet('etincelle', s.cx, 1.6, s.cz, 34, 1.5, OR); } else { const c = n % 2 ? 1 : -1; pluie(s.cx-c*s.l*.42, .9, s.cz+(n%3-1)*.7, c*3.0, 5.2, 0, 36, 1.5); } }
    return k > sc.duree;
  }
  function etoile(m, r, hex, e) { const o = { tp: .86, e, fin: 1 }; for (let i = 0; i < 5; i++) V.boite(RZ(m, i*Math.PI*.4), 0, -.02*r, 0, .80*r, 1.02*r, .30*r, .10*r, hex, o); V.cyl(m, 0, -.16*r, 0, .46*r, .32*r, .08*r, hex, { rx: Math.PI/2, e }); }   // five chubby points
  function montreFete(sc) {
    const s = lieuDe(sc), k = sc.t, d = sc.duree, a = enveloppe(k, d, .55, .6), saut = 1+.35*Math.sin(borne(k/.55, 0, 1)*Math.PI), R = (sc.grand ? .95 : .74)*(s.couloir ? .75 : 1)*a*saut, y = mel(.5, 1.95, doux(0, .6, k))+.07*Math.sin(k*2.4), nb = sc.grand ? 8 : 6; if (a < .01) return;
    const m = RY(TR(ID, s.cx, y, s.cz), .5+.55*Math.sin(k*1.7)); etoile(m, R, 0xffc02a, .34); halo([s.cx, y, s.cz], R*3.4, OR, .42*a);
    for (let i = 0; i < nb; i++) { const w = k*1.5+i*6.283/nb, q = R*1.75; etoile(RY(TR(ID, s.cx+Math.sin(w)*q, y+.18*Math.sin(w*2+k), s.cz+Math.cos(w)*q), .5+k*2), R*.24, FETE[i%5], .7); }
    for (let i = 0; i < 3; i++) { const w = k*1.35+i*2.094; lumiere(s.cx+Math.sin(w)*s.l*.27, s.cz+Math.cos(w)*s.p*.27, 2.0, FETE[i], 1.25*a); } lumiere(s.cx, s.cz, 2.6, OR, .22*a);
  }

  // The failure: a cabinet smokes, a robot arrives with the extinguisher; when big, rotating beacons and three firefighters from the airlock
  function pasPanne(sc, dt) {
    const s = salle(sc.id); if (!s) return true; if (!sc.parti) { sc.parti = true; sc.feu = sc.mousse = sc.gyro = sc.apres = 0; for (let i = 0; i < (sc.grand ? 3 : 1); i++) recrute(pompier, { haut: 0xe0463c, corps: 0xf6f3ee, oeil: 0xffd070 }, { cas: sc, rang: i, enMain: 'extincteur', casque: true }); const d = devs[sc.id]; if (d && d.lieu === 'salle' && !d.cours) confie(d, affole(d)); }
    if (sc.t > 45) sc.eteint = true; let jet = false; for (const p of persos) if (p.cas === sc && p.arrose) jet = true; if (jet) sc.mousse = Math.min(1, sc.mousse+dt/2.6);
    sc.feu = sc.eteint ? Math.max(0, sc.feu-dt/1.2) : jet ? Math.max(.12, sc.feu-dt/3.4) : Math.min(1, sc.feu+dt/1.8); if (sc.eteint) { sc.apres += dt; if (sc.apres > 4) sc.mousse = Math.max(0, sc.mousse-dt/4); } sc.gyro = borne(sc.gyro+(sc.grand && sc.apres < 1.5 ? dt/.8 : -dt/1.2), 0, 1);
    const F = foyers(s), n = sc.grand ? F.length : 1; for (let i = 0; i < n; i++) { const [x, y, z] = F[i]; if (sc.feu > .05) { for (let q = Math.floor((sc.grand ? 20 : 30)*sc.feu*dt+Math.random()); q > 0; q--) grains.met('fumee', x+(Math.random()-.5)*.3, y+.25, z, (Math.random()-.3)*.55, .9+.8*Math.random(), (Math.random()-.5)*.5, q%2 ? 0x737985 : 0x4a4f59, .22); grains.flux('braise', x, y, z, (sc.grand ? 16 : 12)*sc.feu, dt, 1.5); const w = temps*.9+i*.37; if (Math.floor(w) !== Math.floor(w-dt*.9)) grains.jet('etincelle', x, y, z+.2, 16, .9*sc.feu+.4); } if (jet || sc.eteint && sc.apres < 2.2) grains.flux('vapeur', x, y, z, 13, dt, 1); }
    return sc.apres > 8.2;
  }
  function* affole(p) { const s = salle(p.id), f = s && foyers(s)[0]; p.mode = 'debout'; p.porte = null; for (let t = 0; t < 3.2; t += p.dt) { fait(p, 'panique', .2); if (f) p.regard = vers(p, f[0], f[2]); yield; } p.regard = 0; }   // the dev, hands on their head
  function gyrophare(x, y, z, t, k, dephase = 0, r = 1) { // a rotating light: one flash per turn, less than one turn per second
    const w = t*5.2+dephase, f = Math.max(0, Math.cos(w-cam.az)); V.cyl(ID, x, y, z, .15*k*r, .05*k*r, .015, 0x2b3645); V.cyl(ID, x, y+.05*k*r, z, .11*k*r, .17*k*r, .05*k*r, 0xff3524, { e: .55+.4*f }); halo([x, y+.12, z], (.55+.75*f*f)*r, 0xff4530, (.35+.65*f*f)*k); return w; }
  function montrePanne(sc, t) {
    const s = salle(sc.id); if (!s) return; const F = foyers(s), n = sc.grand ? F.length : 1, v = .78+.22*Math.sin(t*10)*Math.sin(t*7.3); if (sc.feu > .02) { for (let i = 0; i < n; i++) { const f = F[i]; halo([f[0], f[1]+.2, f[2]], 1.6, 0xff7a24, .8*sc.feu*v); for (let j = 0; j < 7; j++) { const c = (t*1.3+j/7+i*.4) % 1, r = (.21-.17*c)*Math.min(1, c*7)*sc.feu; if (r > .01) V.boule(ID, f[0]+Math.sin(j*2.4+t*2.2)*.17*(1-.6*c), f[1]+.04+c*.85*sc.feu, f[2]+Math.cos(j*2.4+t*1.7)*.13, r, c < .35 ? 0xffd45a : c < .7 ? 0xff9a2e : 0xf0561c, 1.05); } } lumiere(F[0][0], F[0][2]+.9, 3.2, 0xff6a20, 1.3*sc.feu*v); }
    if (sc.mousse > .01) for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) { const k = borne(sc.mousse*1.9-j*.1, 0, 1), a = j*2.4, r = .05+.17*Math.sqrt(j/9); if (k > 0) V.boule(ID, F[i][0]+Math.sin(a)*r*1.5, F[i][1]+.02+.11*(1-r*4)*k, F[i][2]+Math.cos(a)*r*1.4, (.10+.035*(j%3))*k, 0xf6fafd); }
    if (sc.gyro > .01) { const k = sc.gyro, px = s.x+s.porte, w = gyrophare(px, 2.12, s.p2.z, t, k); gyrophare(SAS+.05, 2.32, PLAN.zc, t, k, 1.6, 1.2); cerne(s, (.55+.35*Math.sin(w))*k);
      for (let i = 0; i < 2; i++) { const a = w+i*Math.PI; lumiere(s.cx+Math.sin(a)*s.l*.28, s.cz+Math.cos(a)*s.p*.30, 2.2, 0xff2a18, 1.15*k); } const x0 = SAS+1, q = Math.max(1, Math.round(Math.abs(px-x0)/4.2)); for (let i = 0; i <= q; i++) lumiere(mel(x0, px, i/q)+Math.sin(w+i*1.3)*1.3, PLAN.zc+Math.cos(w+i*1.3)*.7, 2.1, 0xff3a20, 1.5*k); }
  }

  // Memory: the stack rises to the ceiling, a mechanic holds it up; beyond that, the whole crew and the rotating beacons
  function* retient(p, i, sc) { const q = MACHINES.retenir[i] || MACHINES.retenir[0]; if (!q) return; if (!i) bulle(p, sc.grand ? T('Everyone to the stack!') : T('It is going to fall…'), 'ok', 3); yield* aller(p, q.x, q.z, { v: sc.grand ? 3.2 : 2.4, tant: () => !sc.fini }); yield* tourner(p, q.r); p.pose = 'retient'; while (!sc.fini && sc.t < sc.duree-1.4) yield; p.pose = null; if (!i) bulle(p, T('Phew, it holds!'), 'ok', 2.6); yield* attendre(p, 1.2); }
  function pasMemoire(sc, dt) {
    if (!sc.parti) { sc.parti = sc.appel = true; sc.duree = sc.grand ? 16 : 12; } if (sc.appel) { sc.appel = false; if (sc.t < sc.duree-4) MACHINES.occupe(sc.grand ? 3 : 1, (p, i) => retient(p, i, sc)); }
    const k = enveloppe(sc.t, sc.duree, 1.2, 1.6), P = MACHINES.pile; MACHINES.tremble = (sc.grand ? 1 : .62)*k; if (sc.grand) MACHINES.alerte = k; if (k > .5) { grains.flux('etincelle', P.x, P.haut+.1, P.z, sc.grand ? 20 : 9, dt, .8); if (sc.grand) grains.flux('vapeur', P.x, P.haut, P.z, 14, dt, 1.2); } return sc.t > sc.duree;
  }
  function montreMemoire(sc, t) { const P = MACHINES.pile, k = enveloppe(sc.t, sc.duree, 1, 1.4), b = .6+.4*Math.sin(t*(sc.grand ? 7 : 5)), c = sc.grand ? 0xff3020 : 0xffa030; lumiere(P.x, P.z, sc.grand ? 3.4 : 2.4, c, (sc.grand ? 1.1 : .9)*k*b); halo([P.x, P.haut+.15, P.z], 1.5, c, .6*k*b); if (sc.grand) cerne(salle('#machines'), b*k); }

  // Never more than three flashes per second: the rockets of one bunch burst together.
  // The fireworks: rockets rise behind and in front of the station; their bursts colour it, and everyone raises their arms
  const fusees = [], eclairs = []; const CIEL = [[.30, .13, 1], [.60, .16, 0], [.86, .15, 1], [.13, .40, 0], [.47, .10, 1], [.90, .42, 0], [.21, .22, 1], [.72, .09, 1], [.09, .66, 0], [.40, .20, 0], [.92, .72, 1], [.55, .93, 0], [.33, .07, 0], [.96, .26, 1]]; // fraction of the screen; 1: in front of the station
  const FEUX = [[0xff4f5e, 0xffd9a0], [0x4fb4ff, 0xe8f6ff], [0xffc23a, 0xfff0c0], [0x5fe08a, 0xf2ffd0], [0xc07bff, 0xffc0f0], [0xff8a3a, 0xfff0b0], [0x3fe0d8, 0xffffff]];
  function reglages() { // three particle types of its own: long falling streaks, the weeping willow and glitter
    GRAINS.artifice = { forme: 2, poids: 1.7, frein: 1.45, croit: 0, alpha: 1, add: 1, vie: [1.15, 1.9], t: .05, teinte: 0xffd070, haut: 1, large: 1, rebond: .1 }; GRAINS.saule = { ...GRAINS.artifice, poids: 2.3, frein: 1.1, vie: [2.0, 2.9] }; GRAINS.paillette = { forme: 0, poids: .9, frein: 1.1, croit: 0, alpha: 1, add: 1, vie: [.6, 1.3], t: .09, teinte: 0xffe0a0, haut: 1, large: 1, rebond: .1 };
  }
  function tire(i, retard = 0) {
    const c = camBase; if (reduit || c.x === undefined) return; const [ex, ey, devant] = CIEL[i % CIEL.length], az = c.az ?? cam.az, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(cam.el), se = Math.sin(cam.el), R = [ca, 0, -sa], E = [sa*ce, se, ca*ce], U = [-sa*se, ce, -ca*se], u = cam.l/c.k, h = cam.h/c.k, lieu = (x, y) => [c.x, c.y, c.z].map((v, k) => v+R[k]*(x-.5)*u+U[k]*(.5-y)*h+E[k]*(devant ? 14 : -26));
    fusees.push({ a: lieu(ex+(i%2 ? .035 : -.035), Math.min(1.05, ey+.42)), b: lieu(ex, ey), p: null, t: -retard, d: .95, R: h*(.150+.040*(i*7%3)), h, c: FEUX[(i*3+1) % FEUX.length], forme: i % 4, x: PLAN.L*ex, z: PLAN.D*borne(ey, .1, 1) });
  }
  function eclate(f) {
    const [X, Y, Z] = f.b, v = f.R*1.62, k = f.h/25.7, [c1, c2] = f.c, h = Math.random, un = (genre, x, y, z, s, teinte, t = .082, vie = 0) => grains.met(genre, X, Y, Z, x*s, y*s, z*s, teinte, t*k, vie); eclairs.push({ p: f.b, t: 0, c: c1, R: f.R, x: f.x, z: f.z });
    const boule = (n, s, c, genre, t) => { for (let i = 0; i < n; i++) { const y = 1-2*(i+.5)/n, r = Math.sqrt(1-y*y), a = i*2.39996; un(genre || 'artifice', Math.sin(a)*r, y, Math.cos(a)*r, s*(.92+.16*h()), c, t); } };
    if (f.forme === 0) { boule(88, v, c1); boule(34, v*.55, c2); } else if (f.forme === 1) { for (let i = 0; i < 52; i++) { const a = i/52*6.283; un('artifice', Math.sin(a), Math.cos(a)*.62, Math.cos(a)*.78, v*1.12, c2, .09); } boule(56, v*.60, c1); } else if (f.forme === 2) boule(84, v*.92, c1, 'saule', .088); else { boule(58, v*1.05, c1); boule(46, v*.68, c2); }
    for (let i = 0; i < 22; i++) { const a = h()*6.283, b = Math.acos(2*h()-1); un('paillette', Math.sin(b)*Math.cos(a), Math.cos(b), Math.sin(b)*Math.sin(a), v*(.3+.6*h()), c2, .16, 1.3+.9*h()); }
  }
  function pasCiel(dt) {
    for (let i = fusees.length-1; i >= 0; i--) { const f = fusees[i]; f.t += dt; if (f.t < 0) continue; const u = Math.min(1, f.t/f.d), q = 1-(1-u)*(1-u); f.p = f.p || [0, 0, 0]; for (let j = 0; j < 3; j++) f.p[j] = mel(f.a[j], f.b[j], q); grains.met('paillette', f.p[0], f.p[1], f.p[2], (Math.random()-.5)*.8, -.6, (Math.random()-.5)*.8, 0xffd9a0, .07*f.h/25.7, .55); if (u >= 1) { eclate(f); fusees.splice(i, 1); } }
    for (let i = eclairs.length-1; i >= 0; i--) if ((eclairs[i].t += dt) > 1.5) eclairs.splice(i, 1);
  }
  function montreCiel() {
    for (const f of fusees) if (f.p) halo(f.p, .42*f.h/25.7, 0xffe2b0, .95);
    for (const e of eclairs) { const k = Math.exp(-e.t*3.2); if (e.t < .7) { halo(e.p, e.R*(1.1+1.2*e.t), e.c, .85*k); halo(e.p, e.R*.55, 0xffffff, .9*k*k); } lumiere(e.x, e.z, 8.5, e.c, .85*doux(0, .08, e.t)*Math.exp(-e.t*2.1)*(1-doux(1.1, 1.5, e.t))); }
  }
  function pasFeu(sc) {
    const fini = pasFete(sc), d = sc.duree; if (sc.tir === undefined) { sc.tir = 0; sc.quand = .3; sc.i0 = Math.floor(Math.random()*CIEL.length); }
    while (sc.t > sc.quand && sc.quand < d-2.6) { tire(sc.i0+sc.tir++); if (sc.tir % 3 === 0) tire(sc.i0+sc.tir++); sc.quand += PC.nuit > .5 ? .62 : .46; } if (!sc.bouquet && sc.t > d-2.3) { sc.bouquet = true; for (let i = 0; i < 6; i++) tire(sc.i0+sc.tir++, (i >> 1)*.40); }
    if (sc.t > .9 && sc.t < d+1.2) { const quoi = sc.t % 5 > 3.4 ? 'applaudit' : 'hourra'; for (const p of persos) if (p.vue && !p.part && p.genre !== 'aspi' && !p.mission && !p.outil && !p.pose && !p.couche && !p.yeux && !p.eteint && p.elan !== 'danse') fait(p, quoi, .3, p.genre === 'robot' && p.v < .05 ? .09 : 0); }
    return fini && sc.t > d+1.6;
  }

  const PAS = { fete: pasFete, panne: pasPanne, memoire: pasMemoire }, MONTRE = { fete: montreFete, panne: montrePanne, memoire: montreMemoire };
  function pasScenes(dt) {
    if (!grande && file.length) grande = file.shift();
    if (grande) { const sc = grande; sc.t += dt; if (sc.genre === 'fete' ? pasFeu(sc) : PAS[sc.genre](sc, dt)) { finit(sc); grande = null; } }
    for (let i = 0; i < petites.length; i++) { const sc = petites[i]; if (!sc.parti && (grande && grande.id === sc.id || petites.some((q, j) => j < i && q.id === sc.id))) continue; sc.t += dt; if (PAS[sc.genre](sc, dt)) { finit(sc); petites.splice(i--, 1); } }
  }

  // What has just happened, from two successive readings
  function guette(av, n, direct) {
    const m = vuM('memory') ? n.pc.memoire : null, joue = !!av && !direct, neufs = new Map(); for (const f of n.finis) { if (connus.has(f.id)) continue; connus.add(f.id); if (!joue || f.date !== null && n.maintenant-f.date > 900) continue; const g = f.duree >= 3600, id = f.session || '#sans', q = neufs.get(id); if (!q || g && !q.grand) neufs.set(id, { genre: f.bon ? 'fete' : 'panne', id, grand: g }); }
    for (const e of n.sessions) { const a = av && av.par.get(e.id); for (const t of e.travaux) { if (!bloqueT(t)) continue; const cle = e.id+'/'+t.nom, vu = alertesVues.get(cle); alertesVues.set(cle, temps); if (!joue || !a || neufs.has(e.id) || vu !== undefined && temps-vu < 600) continue; if (a.travaux.some(q => q.nom === t.nom && !bloqueT(q))) neufs.set(e.id, { genre: 'panne', id: e.id, grand: false }); } }
    for (const sc of neufs.values()) if (sc.genre === 'fete' || salle(sc.id)) lance(sc);
    const haut = m >= 96 && !mem96, plein = m >= 90 && !mem90; if (m === null) { /* no measurement */ } else { if (m >= 96) mem96 = true; else if (m < 91) mem96 = false; if (m >= 90) mem90 = true; else if (m < 85) mem90 = false; } if (joue && (haut || plein)) lance({ genre: 'memoire', id: '#machines', grand: haut });
    if (joue) pasScenes(0);   // at once: the dev celebrates before carrying their crate away
  }

  // ───────────── The "busy" sign, which rises behind the back wall, above their quarters, when the computer is reserved ─────────────
  let occupe = 0;
  function montreOccupe(t) {
    if (occupe < .01) return; const M = TR(panneau, 0, mel(1.60, 2.40, doux(0, 1, occupe)), 0), v = doux(.7, 1, occupe)*(.86+.14*Math.sin(t*2.2)), c = 0xff4a38; V.boite(M, 0, 0, 0, 2.36, .74, .10, .05, 0x1b222e, { fin: 1 }); for (const y of [.035, .655]) V.boite(M, 0, y, .045, 2.22, .045, .03, .015, c, { e: v }); for (const x of [-1.11, 1.11]) V.boite(M, x, .035, .045, .045, .665, .03, .015, c, { e: v }); for (const x of [-.8, .8]) V.boite(M, x, -.9, -.02, .09, .92, .06, .02, 0x5c6c80);
    MACHINES.ecrit(V, TR(M, 0, .34, .06), MACHINES.dessinable(T('BUSY'), 'BUSY'), .068, 0xffd9cf, v*1.1, .068, 1.9); for (let i = 0; i < 4; i++) halo([M[9]+(i-1.5)*.58, M[10]+.36, M[11]+.15], .95, c, .26*v);
    lumiere(panneau[9], PLAN.N+1.3, 2.3, 0xff5a40, .55*v);
  }

  // What those brought in wear: helmet and rotating light, extinguisher, bow tie
  function equipe(p, t) {
    const M = corps(p); if (p.noeud) { const m = TR(M, 0, .72, .19); for (const k of [-1, 1]) V.boite(RZ(m, k*1.57), 0, .005, 0, .09, .10, .05, .015, 0xb8332c, { tp: -.6 }); V.boule(m, 0, 0, .01, .025, 0x7c1f1a); }
    if (p.casque) { V.c.met(TR(M, 0, 1.13, 0), .27, .05, .24, .03, 0xe0463c); V.s.met(TR(M, 0, 1.17, 0), .20, .07, .18, .07, 0xe0463c); V.s.met(TR(M, 0, 1.13, .22), .15, .016, .10, .014, 0xf2c14e); if (p.cas.grand) { const w = t*5.2+p.rang*2, f = Math.max(0, Math.cos(w)); V.c.met(TR(M, 0, 1.28, 0), .055, .055, .055, .02, 0xff9a2a, .5+.5*f); halo(pt(M, 0, 1.31, 0), .35+.55*f, 0xff8a2a, .25+.65*f); lumiere(p.x+Math.sin(w)*.5, p.z+Math.cos(w)*.5, 1.2, 0xff7a20, .7); } }
    if (p.enMain && p.mainG) { const g = p.mainG, d = p.mainD, m = RX(TR(M, (g[0]+d[0])/2, (g[1]+d[1])/2, (g[2]+d[2])/2+.02), .35); V.cyl(m, 0, -.24, 0, .10, .38, .05, 0xd4281e); V.cyl(m, 0, -.10, 0, .103, .10, .01, 0xf4f1ea); V.cyl(m, 0, .14, 0, .045, .07, .015, 0x2b3645); V.membre(m, [0, .19, 0], [0, .20, .22], .028, 0x2b3645); V.cyl(m, 0, .17, .26, .055, .12, .01, 0x1a2029, { rx: Math.PI/2, tp: -.5 }); }
  }

  return {
    nom: 'moments',
    batis() { moiToujours = true; reglages(); meubleQuartiers(); const b = salle('#bureau'); panneau = TR(ID, b.x+b.l-1.5, 0, PLAN.N-.17); if (!vuM('memory')) { const m = q => q.genre === 'memoire'; petites.filter(m).forEach(finit); petites = petites.filter(q => !m(q)); file = file.filter(q => !m(q)); if (grande && m(grande)) { finit(grande); grande = null; } }   // the stack has just been hidden
      for (const sc of [...petites, grande]) if (sc && sc.genre === 'memoire' && sc.parti) sc.appel = true; },
    recu(av, n, direct) {
      if (direct) { oublie(); occupe = pcPris ? 1 : 0; dossierFin = 0; if (moi && !n.pc.present) { moi.lit = { a: 1, s: n.pc.nuit ? 1 : 0, t: 0 }; borde(moi); confie(moi, absence(moi)); } }
      guette(av, n, direct); if (n.pc.retour && n.pc.present) accueille(n.pc.retour);
    },
    pas(dt) {
      occupe = borne(occupe+(pcPris ? dt : -dt)/1.1, 0, 1); if (moi && !moi.scene && (!etat.pc.present || moi.lieu === 'lit')) confie(moi, absence(moi));
      for (const p of persos) { if (p.mission) { if (!p.scene && !p.fini) confie(p, p.mission(p)); if (p.enMain) fait(p, 'extincteur', .2); if (p.arrose) { const a = p.arrose, x = p.x+Math.sin(p.r)*.62, z = p.z+Math.cos(p.r)*.62, y = .86, k = 3.4; grains.vers('mousse', x, y, z, (a.x-x)*k, (a.y-y)*k+1.6, (a.z-z)*k, 3, .13); } } }
      pasScenes(dt); if (fusees.length || eclairs.length) pasCiel(dt); pasGestes(dt);
    },
    dessine(t) {
      maquette(t); const c = moi && moi.lit ? doux(.5, 1, moi.lit.a)*mel(1, .42, moi.lit.s) : 0, k = Math.max(.22, c); V.boule(chevet, 0, .06, 0, .115, 0xffd9a0, .35+.65*k); halo(pt(chevet, 0, .08, 0), .75, 0xffb866, .22+.45*k); if (c > .01) lumiere(lit.x+.75, lit.z+.55, 2.7, 0xffae62, .95*c);
      montreOccupe(t); if (dossierFin > temps) { const s = salle('#bureau'), m = RY(TR(repere(s), s.l-1.72, .815, 2.05), 1.35); V.boite(m, 0, 0, 0, .36, .03, .27, .008, 0xf0c54c); V.boite(m, .01, .03, 0, .30, .008, .22, .003, 0xfaf7ee); }
      for (const p of persos) if (p.mission && p.vue) equipe(p, t);
      for (const sc of petites) if (sc.parti) MONTRE[sc.genre](sc, t); if (grande && grande.parti) MONTRE[grande.genre](grande, t); if (fusees.length || eclairs.length) montreCiel();
    }
  };
})());
