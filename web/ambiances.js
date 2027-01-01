// The general mood: relaxation, night, bustle and heat, across the whole station.
// Read before studio.js: nothing is called at load time,
// everything happens in the module's functions (room frame, D: still scenery, V: what moves, as in salles.js).
'use strict';

{ // everything stays inside these braces: the other modules have their own names

// ───────────────────────── Gestures ─────────────────────────
// p.geste = 'name': the gesture's pose gradually covers the character's own, and fades the same way when p.geste becomes null again.
// o: left hand (x, y, z), right hand (x, y, z), torso leaning, head lowered, head turned (NaN: as it likes).
const o = new Float64Array(9), met = (a, b, c, d, e, f, g, h, i) => { o[0] = a; o[1] = b; o[2] = c; o[3] = d; o[4] = e; o[5] = f; o[6] = g; o[7] = h; o[8] = i; };
const S = Math.sin, TAU = Math.PI*2, ABS = Math.abs;
const HUMAIN = {
  leve: t => met(.36, 1.62+.05*S(t*13), .06, -.36, 1.62+.05*S(t*13+1), .06, -.06, -.12, NaN),
  desole: t => met(.17, 1.40, .10, -.17, 1.40, .10, .12, .30+.05*S(t*3), .3*S(t*2.2)),
  etire: t => met(.30+.10*S(t*1.6), 1.72, -.04, -.30-.10*S(t*1.6), 1.72, -.04, -.16, -.30, .35*S(t*1.1)),
  joueur: (t, p) => { const a = p.secousse || 0; met(.21, .80+.05*S(t*9+p.n)*(.3+a), .36+.05*S(t*3.1+p.n), -.21, .80+.05*S(t*8+2+p.n)*(.3+a), .36+.05*S(t*2.7+p.n+1), .20, .22, p.vise || 0); },
  attable: (t, p) => { const q = .012*S(t*1.25+p.n); met(.15, .80, .47, -.17, .80, .43, .80+q, .42, p.n%2 ? .85 : -.85); },
  assoupi: (t, p) => { const c = .5+.5*S(t*.55+p.n); met(.11, .66, .30, -.11, .66, .30, .10+.05*c, .30+.26*c, .18*S(t*.31+p.n)); },
  debout: (t, p) => { const c = .5+.5*S(t*.7+p.n); met(.24, .52, .06, -.24, .52, .06, .04+.09*c, .34+.24*c, .1*S(t*.4)); },
  allonge: t => met(.07, .84+.012*S(t*1.2), .20, -.25, 1.34, -.02, 0, .02, .30),
  reflechit: (t, p) => met(.10, 1.06, .30, -.14, .74, .34, .20, .34, .12*S(t*.7+p.n)),
  avance: t => met(.10, 1.02, .28, -.10+.05*S(t*3), .84, .62, .34, .36, 0),
  mitraille: (t, p) => { const r = S(t*.8+p.n) > -.85 ? 1 : .15; met(.13+.05*S(t*7), .74+.05*ABS(S(t*23))*r, .47, -.13+.05*S(t*6+1), .74+.05*ABS(S(t*21+1))*r, .47, .25+.02*S(t*11), .10, .10*S(t*5+p.n)); },
  eponge: t => met(.13, .72, .44, -.05+.13*S(t*7), 1.36, .27, .02, -.16, .10*S(t*7)),
  evente: t => met(.16, .70, .36, -.17+.05*S(t*17), 1.08+.07*S(t*17), .40, -.10, -.14, -.16)
};
const ROBOT = {
  leve: t => met(.34, 1.16+.07*S(t*12), .06, -.34, 1.16+.07*S(t*12+1), .06, 0, -.18, NaN),
  joueur: (t, p) => { const a = p.secousse || 0; met(.21, .80+.05*S(t*9)*(.3+a), .34, -.21, .80+.05*S(t*8+2)*(.3+a), .34, .10, .16, p.vise || 0); },
  desole: t => met(.17, .98, .16, -.17, .98, .16, .10, .30+.06*S(t*3), .4*S(t*2.4)),
  compte: () => met(.08, .95, .24, -.08, .95, .24, .08, .16, 0),
  balaie: t => met(.06, .84, .30+.05*S(t*4.2), -.10, .58, .30+.12*S(t*4.2), .10, .18, NaN),
  eclaire: (t, p) => met(.27, .52, .10, -.17, .74, .36, .04, .05, p.balaye || 0),
  repare: t => met(.17, .74, .34, -.12, .84+.20*ABS(S(t*9)), .36, .16, .16, 0),
  asperge: t => met(.10, .72, .38, -.10+.05*S(t*2.1), .74, .40, .02, .04, .16*S(t*2.1)),
  court: (t, p) => met(.32, .66+.12*S(p.ph*1.3), .12*S(p.ph*1.3), -.32, .66-.12*S(p.ph*1.3), -.12*S(p.ph*1.3), .26, -.05, 0),
  danse: (t, p) => { const b = temps*BPS, q = b*Math.PI, d = p.pas || 0, c = p.choree || 0;
    if (c === 0) met(.34, .86+.30*S(q+d), .14, -.34, .86-.30*S(q+d), .14, 0, .10*S(q), .28*S(q)); else if (c === 1) { const u = S(q/2) > 0 ? 1 : -1; met(.10+.30*u, .92, .18, -.10+.30*u, .74, .18, 0, 0, .55*u); }
    else if (c === 2) met(.28+.08*S(q*2), 1.18, .08, -.28-.08*S(q*2), 1.18, .08, -.04, -.16, 0); else { const u = S(q) > 0 ? 1 : -1; met(.34, u > 0 ? 1.04 : .56, .10, -.34, u > 0 ? .56 : 1.04, .10, .05*u, 0, .4*u); } }
};
const BPS = 1.85;                                    // the dance bar, in beats per second
const POSE = [['mg', 0], ['mg', 1], ['mg', 2], ['md', 0], ['md', 1], ['md', 2]];
function poseGestes(dt) {
  for (const p of persos) {
    if (!p.geste && !p.gk) continue; if (p.geste) p.dernier = p.geste; const f = (p.genre === 'humain' ? HUMAIN : ROBOT)[p.dernier]; if (!f) continue; const neuf = !p.gk; p.gk = borne((p.gk || 0)+(p.geste ? dt : -dt)/.35, 0, 1); if (!p.gk) continue; f(p.t, p);
    let a = p.am; if (!a) a = p.am = new Float64Array(9); if (neuf) { for (let i = 0; i < 6; i++) a[i] = p[POSE[i][0]][POSE[i][1]]; a[6] = p.incl; a[7] = p.tangage; a[8] = p.ry2; }
    const k = 1-Math.exp(-dt*20), w = doux(0, 1, p.gk); for (let i = 0; i < 9; i++) if (o[i] === o[i]) a[i] += (o[i]-a[i])*k; for (let i = 0; i < 6; i++) { const m = p[POSE[i][0]]; m[POSE[i][1]] += (a[i]-m[POSE[i][1]])*w; }
    p.incl += (a[6]-p.incl)*w; p.tangage += (a[7]-p.tangage)*w; if (o[8] === o[8]) p.ry2 += (a[8]-p.ry2)*w; if (p.yeux) p.cligne = .10;
  }
}
function libere(p) { p.geste = null; p.gk = 0; p.couche = 0; p.yeux = false; p.outil = null; p.y = 0; p.surcharge = p.veille = p.danse = p.souffle = false; p.eteint = false; if (p.genre === 'aspi') p.vue = true; }

// Go somewhere: at once if nobody was looking, otherwise walking
function* va(p, x, z, opt) { if (p.net) { p.net = false; p.x = x; p.z = z; p.v = 0; p.ox = p.oz = 0; return true; } return yield* aller(p, x, z, opt); }
function* assied(p, s, tant) { if (p.net) { p.net = false; poseEn(p, s); return true; } return yield* asseoir(p, s, tant); }
const reste = p => !p.part && !p.fini && !p.courses.length && veut(p) === 'cafe';           // this dev has nothing else to do
const cafe = () => salle('#cafe'), nuit = () => etat.pc.nuit, calme = () => etat.pc.regime === 'tranquille', rouge = () => !ALERTE.panne && (ALERTE.niveau === 2 || etat.pc.regime === 'fond');   // red alert: no more playing
const auCafe = l => { l.length = 0; for (const k in devs) { const p = devs[k]; if (p.lieu === 'cafe' && !p.scene && reste(p)) l.push(p); } return l; };
const actif = s => { const e = s.genre === 'session' && sess(s.id); return !!e && (e.etat === 'travail' || e.etat === 'calcul') && calculDe(e) >= 0; };
const LIB = [];

// ───────────────────────── Table football ─────────────────────────
// In the right half of the cafeteria, lengthwise. Two sides: the blues on the left (they attack towards us), the reds on the right. A real game:
// the ball goes from rod to rod, the rod that receives it lines up then strikes; five goals to win.
const BF = { x: 0, z: 0, phase: 'vide', t: 0, pause: 2, score: [0, 0], fete: 0, camp: 0, qui: [], sc: [], la: [], barres: [], x0: 0, z0: 0, x1: 0, z1: 0, bx: 0, bz: 0, c: 0, d: 1, a: 3, tir: 0, attend: 0 };
const NB = [1, 2, 3, 4, 4, 3, 2, 1], CAMP = [0, 0, 1, 0, 1, 0, 1, 1], EQ = [0x3f8be0, 0xe0504a], LARG = .78, PASZ = .205;
const placeBF = i => { const n = BF.qui.length, c = i%2, dz = n > 2 ? (i < 2 ? -.40 : .40) : 0; return { x: BF.x+(c ? 1.04 : -1.04), z: BF.z+dz, r: c ? -Math.PI/2 : Math.PI/2 }; };
function babyDecor(s) {
  const M = repere(s), x = s.l-1.86, z = 2.62, F = { fin: 1 }; BF.x = s.x+x; BF.z = s.z+z; const B = (X, y, Z, l, h, p, c, q, r = .03) => D.boite(M, x+X, y, z+Z, l, h, p, r, c, q), bois = 0x7a3527;
  D.cyl(M, x, 0, z, 1.42, .025, .01, 0x3f7f7a); D.cyl(M, x, .026, z, 1.28, .006, .002, 0x4d918b);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { B(a*.40, 0, b*.74, .11, .58, .11, 0x33404f); D.boule(M, x+a*.40, .06, z+b*.74, .075, 0x232c3a); }
  B(0, .52, 0, .92, .24, 1.72, bois, F, .05); B(0, .76, 0, .80, .03, 1.62, 0x3fa35a, { e: .12 }, .005); B(0, .791, 0, .80, .003, .02, 0xeaf6ea, 0, .001); D.cyl(M, x, .789, z, .13, .004, .001, 0xeaf6ea); D.cyl(M, x, .791, z, .11, .004, .001, 0x3fa35a); for (const b of [-1, 1]) { B(0, .791, b*.62, .36, .003, .015, 0xeaf6ea, 0, .001); for (const a of [-1, 1]) B(a*.18, .791, b*.71, .015, .003, .19, 0xeaf6ea, 0, .001); }
  for (const a of [-1, 1]) { B(a*.44, .72, 0, .09, .30, 1.74, bois, F, .035); B(a*.44, 1.005, 0, .07, .03, 1.70, 0xe8c07a, 0, .012); } for (const b of [-1, 1]) { B(0, .72, b*.85, .92, .30, .09, bois, F, .035); B(0, 1.005, b*.85, .86, .03, .07, 0xe8c07a, 0, .012); B(0, .80, b*.803, .30, .14, .02, 0x12181f, 0, .008); }
  s.baby = { x, z }; bloc(s, x-.50, z-.90, x+.50, z+.90, .2); BF.barres = NB.map(() => ({ dx: 0, k: 0, sens: 1 }));
}
function butBF(camp) {
  BF.score[camp]++; BF.fete = 2.6; BF.camp = camp; const fin = BF.score[camp] >= 5; for (let i = 0; i < BF.qui.length; i++) BF.qui[i].geste = i%2 === camp ? 'leve' : 'desole';
  bulle(BF.qui[camp], fin ? T`Won! ${BF.score[camp]} to ${BF.score[1-camp]}` : T('Goal!'), 'ok', fin ? 3 : 1.7); grains.jet('confetti', BF.x, 1.15, BF.z+(camp ? -.85 : .85), fin ? 90 : 34, fin ? .85 : .62, 0); if (fin) { BF.phase = 'fin'; BF.t = BF.fete = 3.6; }
}
function engageBF(a) { BF.a = a; BF.tir = 0; BF.attend = .5; BF.c = BF.d = 1; BF.x1 = BF.bx = (Math.random()-.5)*.3; BF.z1 = BF.bz = (a-3.5)*PASZ; }
function frappeBF() { // rod a sends the ball: to a team-mate, to an opponent who intercepts it, or at the goal
  const c = CAMP[BF.a], s = c ? -1 : 1, b = BF.barres[BF.a], but = c ? 0 : 7; b.k = 1; b.sens = s; BF.x0 = BF.bx; BF.z0 = BF.bz;
  if (ABS(but-BF.a) <= 3 && Math.random() < .42) { const arret = Math.random() < .5; BF.x1 = (Math.random()-.5)*(arret ? .30 : .22); if (arret) { BF.a = but; BF.z1 = (but-3.5)*PASZ; } else { BF.tir = 1; BF.z1 = s*.80; } BF.d = Math.max(.12, ABS(BF.z1-BF.z0)/3.0); }
  else { BF.a = borne(BF.a+s*(1+Math.floor(Math.random()*2.4))*(Math.random() < .12 ? -1 : 1), 0, 7); BF.x1 = (Math.random()-.5)*.62; BF.z1 = (BF.a-3.5)*PASZ; BF.d = Math.max(.14, Math.hypot(BF.z1-BF.z0, BF.x1-BF.x0)/1.9); }
  BF.c = 0; for (let i = 0; i < BF.qui.length; i++) if (i%2 === c) BF.qui[i].secousse = 1;
}
function finBF(pause) { for (const p of BF.qui) { p.geste = null; p.y = 0; } BF.phase = 'vide'; BF.pause = pause; BF.fete = 0; BF.qui = []; BF.la = []; BF.sc = []; }
function pasBF(dt) {
  if (BF.phase === 'vide') { if ((BF.pause -= dt) > 0) return; const n = auCafe(LIB).length; if (nuit() || rouge() || !calme() && n < 2) { BF.pause = 2; return; }
    LIB.sort((a, b) => (a.derniere || 0)-(b.derniere || 0)); const q = LIB.slice(0, n >= 6 ? 4 : 2); for (const p of equipe) if (q.length < 2 && p.role === 'libre' && p.v < .1 && p.vue) q.push(p); if (q.length < 2) { BF.pause = 1; return; }
    BF.qui = q; BF.la = q.map(() => false); BF.sc = q.map(() => null); BF.phase = 'vient'; BF.t = 25; BF.score = [0, 0]; q.forEach((p, i) => { p.derniere = temps+.01; if (p.genre === 'humain') { p.net = NET; confie(p, joue(p, i)); BF.sc[i] = p.scene; } }); return; }
  for (let i = 0; i < BF.qui.length; i++) { const p = BF.qui[i]; if (p.fini || !persos.includes(p) || (p.genre === 'humain' ? p.scene !== BF.sc[i] || !reste(p) : p.role !== 'libre')) { finBF(4); return; } p.secousse = Math.max(0, (p.secousse || 0)-dt*2.5); }
  if (nuit() || rouge()) { finBF(4); return; }
  if (BF.phase === 'vient') { if ((BF.t -= dt) < 0) finBF(5); else if (BF.la.every(Boolean)) { BF.phase = 'jeu'; engageBF(3+Math.floor(Math.random()*2)); } return; }
  if (BF.phase === 'fin') { BF.fete -= dt; if ((BF.t -= dt) < 0) { finBF(calme() ? 9 : 100+Math.random()*80); return; } }
  else if (BF.fete > 0) { if ((BF.fete -= dt) <= 0) { for (const p of BF.qui) p.geste = 'joueur'; engageBF(BF.camp ? 3 : 4); } }
  else if (BF.c >= 1) { if ((BF.attend -= dt) <= 0) { if (BF.tir) butBF(BF.z1 > 0 ? 0 : 1); else frappeBF(); } }
  else { BF.c = Math.min(1, BF.c+dt/BF.d); BF.bx = mel(BF.x0, BF.x1, BF.c); BF.bz = mel(BF.z0, BF.z1, BF.c); if (BF.c >= 1) BF.attend = BF.tir ? .01 : .10+Math.random()*Math.random()*.7; }
  for (let i = 0; i < 8; i++) { const b = BF.barres[i], n = NB[i], e = LARG/n, m = n%2 ? 0 : .5, vise = BF.a === i ? BF.x1 : BF.bx*.8, q = borne(Math.round(vise/e-m), -Math.floor(n/2), Math.floor((n-1)/2)), dx = borne(vise-(q+m)*e, -e*.45, e*.45); b.k = Math.max(0, b.k-dt/.32); b.dx += (dx-b.dx)*(1-Math.exp(-dt*(BF.a === i ? 16 : 5))); }
  for (let i = 0; i < BF.qui.length; i++) { const p = BF.qui[i]; p.y = p.geste === 'leve' ? ABS(S(p.t*8.5+i))*.15 : 0; p.vise = borne(angle(p.r, Math.atan2(BF.x+BF.bx-p.x, BF.z+BF.bz-p.z)), -.7, .7); }
}
function* joue(p, i) { // the life of a player, dev or service robot
  const q = placeBF(i), tant = () => BF.qui[i] === p; if (p.genre === 'humain') { if (p.siege && !p.net) yield* lever(p); p.siege = null; p.assis = 0; rendre(p); p.porte = null; p.mode = 'debout'; p.lieu = 'route'; }
  if (tant() && (yield* va(p, q.x, q.z, { tant }))) { yield* tourner(p, q.r); p.regard = 0; if (tant()) { BF.la[i] = true; p.geste = 'joueur'; } while (tant()) yield; } p.geste = null; p.y = 0; yield* attendre(p, .3);
}
function dessineBF() {
  if (!cafe().baby || !enVue([BF.x, .8, BF.z], 1.6)) return; const joue = BF.phase === 'jeu' || BF.phase === 'fin', B = TR(ID, BF.x, 0, BF.z), R = { rz: Math.PI/2 };
  for (let i = 0; i < 8; i++) { const b = BF.barres[i], c = CAMP[i], s = c ? 1 : -1, n = NB[i], e = LARG/n, u = b.k > 0 ? (1-b.k)*TAU*b.sens : joue ? .10*S(temps*3+i*2) : 0, m = RX(TR(B, b.dx, .915, (i-3.5)*PASZ), u);
    V.cyl(m, 0, -.60, 0, .013, 1.20, .004, 0xdfe6ec, R); V.cyl(m, s*.67, -.075, 0, .030, .15, .01, 0x1d242e, R); for (let k = 0; k < n; k++) { const x = (k-(n-1)/2)*e; V.boite(m, x, -.112, 0, .058, .155, .050, .015, EQ[c]); V.boule(m, x, .066, 0, .034, 0xf3d9bd); } }
  if (BF.phase === 'jeu' && !(BF.fete > 0)) { V.boule(B, BF.bx, .822, BF.bz, .033, 0xfff7d0, .9); halo([BF.x+BF.bx, .84, BF.z+BF.bz], .16, 0xfff0b0, .5); }
  for (const c of [0, 1]) for (let i = 0; i < 5; i++) V.boule(B, c ? .44 : -.44, 1.05, (c ? 1 : -1)*(.70-i*.075), .030, i < BF.score[c] ? EQ[c] : 0x55606f, i < BF.score[c] ? .7 : 0);   // the points, on each side
  if (BF.fete > 0) { const k = Math.min(1, BF.fete)*(.75+.25*S(temps*9)); lumiere(BF.x, BF.z, 2.3, EQ[BF.camp], .9*k); halo([BF.x, 1.05, BF.z+(BF.camp ? -.8 : .8)], 1.3, EQ[BF.camp], .55*k); }
}

// ───────────────────────── Chess ─────────────────────────
// Two devs facing each other, on the two opposite seats of the small table
const EC = { qui: [null, null], tour: 0, t: 0, pause: 6, coup: 0, main: 0, bouge: 0, pions: [], x: 0, z: 0, s: [null, null] };
const HAUTEURS = [.17, .12, .14, .21, .10, .10];
function echecsDecor(s) { // the board, turned towards the two side seats
  const L = s.places.filter(q => q.t === 1 && ABS(q.a) < 2); EC.s = [L.find(q => q.a < 0), L.find(q => q.a > 0)]; if (!EC.s[0] || !EC.s[1]) { EC.s = [null, null]; return; } EC.x = (EC.s[0].x+EC.s[1].x)/2; EC.z = EC.s[0].z; const M = TR(ID, EC.x, .757, EC.z), c = .095;
  D.boite(M, 0, 0, 0, .66, .035, .66, .012, 0x6b432b); for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) D.boite(M, (i-2.5)*c, .036, (j-2.5)*c, c-.003, .004, c-.003, .001, (i+j)%2 ? 0x3d2a20 : 0xf0dfc0); rangePions();
}
function rangePions() { EC.pions = []; for (const c of [0, 1]) for (let i = 0; i < 6; i++) { const x = c ? 5 : 0; EC.pions.push({ c, h: HAUTEURS[(i*5+c)%6], i: x, j: i, x, y: i, k: 1 }); if (i%2) EC.pions.push({ c, h: .085, i: c ? 4 : 1, j: i, x: c ? 4 : 1, y: i, k: 1 }); } }
function finEC(pause) { for (const p of EC.qui) if (p) p.geste = null; EC.qui = [null, null]; EC.pause = Math.max(EC.pause, pause); }
function pasEC(dt) {
  if (!EC.s[0]) return; const [a, b] = EC.qui;
  if (!a) { if ((EC.pause -= dt) > 0) return; EC.pause = 2; if (!calme() || nuit() || BF.phase === 'vide' && !NET || auCafe(LIB).length < 2) return; const pris = i => persos.find(p => p.genre === 'humain' && (p.siege === EC.s[i] || p.place && p.place.quoi === 'cafe' && cafe().places[p.place.i] === EC.s[i])), q = [pris(0), pris(1)]; if (q[0] && !LIB.includes(q[0]) || q[1] && !LIB.includes(q[1])) return;
    const autres = LIB.filter(p => !q.includes(p)); q[0] = q[0] || autres.shift(); q[1] = q[1] || autres.shift(); if (!q[0] || !q[1]) return; EC.qui = q; EC.t = 90; EC.coup = 3; EC.tour = 0; EC.main = 0; rangePions(); q.forEach((p, i) => { p.net = NET; p.place = { quoi: 'cafe', i: cafe().places.indexOf(EC.s[i]) }; confie(p, partie(p, i)); p.sceneEC = p.scene; }); return; }
  if (!a.scene || a.scene !== a.sceneEC || !b.scene || b.scene !== b.sceneEC) return finEC(6);
  for (const q of EC.pions) if (q.k < 1) q.k = Math.min(1, q.k+dt/.8); if (a.siege !== EC.s[0] || b.siege !== EC.s[1] || a.assis < 1 || b.assis < 1 || EC.t <= 0) return; EC.t -= dt;
  if ((EC.coup -= dt) < 0) { EC.coup = 3.4+Math.random()*2.6; const L = EC.pions.filter(q => q.c === EC.tour), q = L[Math.floor(Math.random()*L.length)], s = EC.tour ? -1 : 1, i = q.i+(q.i === (EC.tour ? 0 : 5) ? -s : s), j = borne(q.j+Math.floor(Math.random()*3)-1, 0, 5);
    if (!EC.pions.some(r => r.i === i && r.j === j && r.c === q.c)) { q.x = q.i; q.y = q.j; q.i = i; q.j = j; q.k = 0; const n = EC.pions.findIndex(r => r.c !== q.c && r.i === i && r.j === j); if (n >= 0 && EC.pions.length > 7) { EC.pions.splice(n, 1); if (Math.random() < .5) bulle(EC.qui[EC.tour], T('Check!'), 'ok', 1.6); } } EC.bouge = EC.tour; EC.main = 1; EC.tour = 1-EC.tour; }
  EC.main = Math.max(0, EC.main-dt); a.geste = EC.main > 0 && !EC.bouge ? 'avance' : 'reflechit'; b.geste = EC.main > 0 && EC.bouge ? 'avance' : 'reflechit';
}
function* partie(p, i) {
  const s = EC.s[i], tant = () => reste(p) && !nuit() && calme() && EC.t > 0 && EC.qui[i] === p; if (p.siege !== s) { p.porte = null; p.mode = 'debout'; if (p.siege && !p.net) yield* lever(p); p.siege = null; p.assis = 0; p.place = { quoi: 'cafe', i: cafe().places.indexOf(s) }; p.lieu = 'route'; if (!(yield* assied(p, s, tant))) { EC.t = 0; return; } p.lieu = 'cafe'; }
  p.net = false; p.mode = 'debout'; p.porte = null; p.regard = 0; while (tant()) yield; const gagne = EC.t <= 0 && i === EC.bouge && reste(p) && !nuit(); EC.t = 0; EC.pause = 25; p.geste = null; if (gagne) { bulle(p, T('Checkmate!'), 'ok', 2.4); p.geste = 'leve'; yield* attendre(p, 2); p.geste = null; } yield* attendre(p, .3);
}
function dessineEC() { if (!EC.s[0] || !enVue([EC.x, .8, EC.z], 1)) return; const M = TR(ID, EC.x, .797, EC.z); for (const q of EC.pions) { const k = doux(0, 1, q.k), x = (mel(q.x, q.i, k)-2.5)*.095, z = (mel(q.y, q.j, k)-2.5)*.095, y = q.k < 1 ? .16*S(Math.PI*k) : 0, c = q.c ? 0x35404f : 0xfaf4e4; V.cyl(M, x, y, z, .034, q.h*.75, .008, c, { tp: .5 }); V.boule(M, x, y+q.h*.82, z, .024, c); } }

// ───────────────────────── Sleep ─────────────────────────
// A nap on the sofa when it is quiet; at night, everyone: one on the sofa, the others with their head on the table, or sitting and nodding off.
const dormeurs = new Set(), auCanape = p => !!p.place && p.place.quoi === 'cafe' && cafe().places[p.place.i].t === 9;   // they are there, or on their way
function* sieste(p) {
  const c = cafe(), i = c.places.findIndex(s => s.t === 9), q = c.sofa, tant = () => reste(p) && calme() && (nuit() || (p.somme -= p.dt) > 0) && !persos.some(a => a !== p && auCanape(a));
  let k = p.net ? 1 : 0; p.somme = 70+p.al()*60; if (!p.net && p.siege) yield* lever(p); p.siege = null; p.assis = 0; p.porte = null; p.mode = 'debout'; p.regard = 0; p.place = { quoi: 'cafe', i }; p.lieu = 'route'; if (!(yield* assied(p, q, tant))) { rendre(p); return; } p.lieu = 'cafe';
  const couche = () => { const u = doux(0, 1, k); p.couche = u; p.x = mel(q.x, q.x-.06, u); p.z = mel(q.z, q.z+.86, u); p.y = .55*u; p.r = mel(q.r, 0, u); p.assis = mel(1, .34, u); };
  p.geste = 'allonge'; while (tant()) { k = Math.min(1, k+p.dt/1.3); couche(); p.yeux = k > .8; if (k > .95) dormeurs.add(p); yield; } dormeurs.delete(p); p.yeux = false; while (k > 0) { k = Math.max(0, k-p.dt/1.0); couche(); yield; }
  p.couche = 0; p.y = 0; p.geste = 'etire'; const s = c.places[i]; for (let t = 0; t < 2.2; t += p.dt) { p.x = mel(q.x, s.x, doux(0, .8, t)); p.z = mel(q.z, s.z, doux(0, .8, t)); yield; } p.siege = s; p.x = s.x; p.z = s.z; p.geste = null; yield* attendre(p, .4);   // they end up in a real seat of the sofa, and leave the other one
}
function* dodo(p) { // in their seat
  const s = p.siege, tant = () => reste(p) && nuit() && p.siege === s, debut = p.net ? 0 : .5+p.al()*7; p.net = false; if (debut) { p.mode = 'debout'; p.porte = null; p.geste = 'etire'; yield* attendre(p, 2, tant); p.geste = null; yield* attendre(p, debut, tant); } p.mode = 'debout'; p.porte = null; p.regard = 0;
  if (tant()) { p.geste = s.tete ? 'attable' : 'assoupi'; let t = debut ? 1.2 : .01; while (tant()) { if (t > 0 && (t -= p.dt) <= 0) { p.yeux = true; dormeurs.add(p); } yield; } } dormeurs.delete(p); p.yeux = false; if (!p.part) { yield* attendre(p, p.al()*1.6); p.geste = 'etire'; yield* attendre(p, 2.2); } p.geste = null;
}
const face = (x, y, z) => [...cam.R, ...cam.U, ...cam.E, x, y, z];      // a small frame always facing us
function lettreZ(m, a, c, e) { const h = a*.15; for (const k of [-1, 1]) V.b.met(TR(m, 0, k*a*.36, 0), a*.36, h/2, a*.05, a*.03, c, e); V.b.met(RZ(m, .80), a*.40, h/2, a*.05, a*.03, c, e); }
function dessineSommeil(t) {
  const nb = dormeurs.size > 6 ? 2 : 3; for (const p of dormeurs) { if (p.fini || !persos.includes(p)) { dormeurs.delete(p); continue; } const cou = p.couche > .5, tab = p.dernier === 'attable' && !cou ? .45 : 0, x0 = p.x+S(p.r)*tab, z0 = p.z+Math.cos(p.r)*tab-(cou ? 1.5 : 0), y0 = cou ? 1.05 : p.genre === 'robot' ? 1.45 : tab ? 1.45 : p.assis > .5 ? 1.75 : 1.95;
    for (let i = 0; i < nb; i++) { const c = (t*.26+i/nb+p.n*.37) % 1, k = Math.min(1, c*5)*Math.min(1, (1-c)*4), d = .12+c*.38+.05*S(c*9); lettreZ(RZ(face(x0+cam.R[0]*d, y0+c*.95, z0+cam.R[2]*d), .22*S(c*7+i)), (.17+.20*c)*k, 0xcfe4ff, .95); }
    if (cou) { const q = cafe().sofa, r = .012*S(p.t*1.2), M = TR(ID, q.x-.06, 0, q.z); V.boite(M, 0, .56, .22, .62, .24+r, .84, .11, 0x5a7fc0, { fin: 1 }); V.boite(M, 0, .58, -.20, .64, .235+r, .14, .07, 0xe8edf4, { fin: 1 }); } }
}

// The vacuum cleaner's cat: at night, it reaches its little dock, beside the corridor, and curls up
const NICHE = { x: 0, z: 0, k: 0, la: null };
function* nuitDuChat(p) { const tant = () => nuit(), net = p.net; if (!(yield* va(p, NICHE.x, NICHE.z+.02, { v: .7, tant }))) return; if (net) p.r = .5; yield* tourner(p, .5, 4); p.vue = false; NICHE.la = p; NICHE.k = net ? 1 : 0; while (tant()) { NICHE.k = Math.min(1, NICHE.k+p.dt/1.2); yield; } while (NICHE.k > 0) { NICHE.k = Math.max(0, NICHE.k-p.dt/.9); yield; } NICHE.la = null; p.vue = true; yield* attendre(p, .6); }
function dessineChat(t) {
  const p = NICHE.la; if (!p || p.vue) return; const k = doux(0, 1, NICHE.k), M = RY(TR(ID, p.x, 0, p.z), p.r), c = 0xe89a4c, c2 = 0xc9742e, b = 0xfbeedd, q = 1+.05*S(t*1.5)*k, m3 = (a, d) => mel(a, d, k); taches.push([p.x, p.z, .034, .36]);
  V.c.met(TR(M, 0, .075, 0), .21, .055, .21, .03, 0x33404f); V.c.met(TR(M, 0, .135, 0), .17, .012, .17, .008, 0xe3e8ed); V.boite(M, 0, .13, .06, .06, .035, .05, .012, 0xffb45a, { e: .9 });
  V.s.met(TR(M, 0, m3(.26, .225)*q, -.03), m3(.115, .175), m3(.115, .085), .15, .085, c); V.s.met(TR(M, 0, m3(.30, .20), m3(.07, .09)), .085, m3(.12, .055), .075, .05, b); for (const z of [-.10, -.03]) V.s.met(TR(M, m3(0, -.03), m3(.345, .30)*q, z), .08, .03, .02, .018, c2);
  const H = RZ(TR(M, m3(0, .11), m3(.50, .225), m3(.10, .12)), -.35*k); V.s.met(H, .125, .105, .11, .095, c); V.s.met(TR(H, 0, -.03, .085), .055, .038, .04, .035, b); V.s.met(TR(H, 0, -.012, .122), .014, .01, .01, .009, 0xd9707a); for (const a of [-1, 1]) { V.s.met(TR(H, a*.05, .025, .104), .018, m3(.022, .003), .008, .003, 0x1b1e27); V.boite(RZ(TR(H, a*.075, .07, 0), -a*.25), 0, 0, 0, .07, .095, .04, .01, c, { tp: .8 }); }
  V.membre(M, [0, .20, -.16], [m3(0, -.20), m3(.30, .18), m3(-.27, -.06)], .028, c); V.membre(M, [m3(0, -.20), m3(.30, .18), m3(-.27, -.06)], [m3(0, -.10), m3(.46, .17), m3(-.27, .17)], .026, c2);
  if (NICHE.k > .95) for (let i = 0; i < 2; i++) { const u = (t*.22+i*.5) % 1, d = .12+u*.2; lettreZ(face(p.x+cam.R[0]*d, .55+u*.6, p.z+cam.R[2]*d), (.10+.10*u)*Math.min(1, u*5)*Math.min(1, (1-u)*4), 0xffe0b0, .9); }
}

// ───────────────────────── The service crew ─────────────────────────
// Separate robots, stocky and turquoise, on tracks, a single big eye under a dome: not to be mistaken for an agent or a mechanic.
// They do not count as any agent. They come in and go out through the airlock.
const SERVICE = { haut: 0x16877d, corps: 0x22b3a3, oeil: 0xffd35c };
let equipe = [], NET = false;                        // NET: nobody was looking, each one is put in place at once
function voulu() {
  const p = etat.pc, L = []; if (p.nuit) return ['ronde'];
  if (p.regime === 'tranquille') { L.push('fete', 'fete', 'fete', 'balai'); let n = 0; for (const e of etat.sessions) if (e.etat === 'repos' && !e.sansDev) n++; for (; n < 2; n++) L.push('libre'); }
  else if (p.regime === 'fond' || p.regime === 'charge') { let a = 0; for (const s of PLAN.salles) if (actif(s)) a++; const n = p.regime === 'fond' ? Math.min(10, 4+a*2) : Math.min(5, 2+a); for (let i = 0; i < (p.reserve ? Math.ceil(n/3) : n); i++) L.push('porteur'); }
  return L;
}
function accordeEquipe() { // who stays, who arrives, who leaves
  equipe = equipe.filter(p => !p.fini && persos.includes(p)); const L = voulu(), garde = []; for (const p of equipe) { const i = L.indexOf(p.role); if (i >= 0) { L.splice(i, 1); garde.push(p); } }
  for (const p of equipe) if (!garde.includes(p)) p.role = L.length ? L.shift() : 'part';   // call back those who were leaving before bringing in others
  for (const p of equipe) if (p.role === 'part' && p.x < SAS-.9) p.fini = true;              // still behind the airlock: nobody saw them
  for (const role of L) { const p = new Perso('robot', SAS-1.5, PLAN.zc, Math.PI/2, SERVICE); p.id = '#service'; p.role = role; p.lieu = 'route'; p.neuf = !NET; p.net = NET; p.echelle = 1.08; p.dessin = dessService; p.haut = 1.22; if (NET) p.x = 1.5+p.al()*(PLAN.L-3); p.rang = equipe.length; ajoute(p); equipe.push(p); }
}
function* service(p) {
  if (p.neuf) { p.neuf = false; yield* sortirDuSas(p, 1.9); }
  for (;;) { p.geste = null; p.outil = null; p.y = 0; p.mode = 'debout'; p.danse = p.souffle = false; if (p.role === 'part') { p.porte = null; if (yield* rentrerAuSas(p, () => p.role === 'part')) return; yield; continue; }
    const i = BF.qui.indexOf(p); if (i >= 0) { yield* joue(p, i); yield; continue; } const r = p.role; yield* ROLES[r](p, () => p.role === r && BF.qui.indexOf(p) < 0); yield; }
}
const jonction = () => (PLAN.pont.xp+PLAN.pont.xq)/2;

// The corridor party: dancing, then hide-and-seek, and so on
const FETE = { quoi: 'danse', t: 0, n: 0, k: 0, cache: [], trouve: 0, x: 0, c: 0, e: 1, fini: false };
function pasFete(dt) {
  const oui = calme() && !nuit(), la = oui && FETE.quoi === 'danse' && equipe.some(p => p.danse); FETE.k = borne(FETE.k+(la ? dt : -dt)/1.2, 0, 1); if (!oui) { FETE.t = 0; FETE.quoi = 'danse'; return; }
  FETE.t += dt; if (FETE.t > (FETE.quoi === 'danse' ? 42 : 60) || FETE.fini) { FETE.fini = false; FETE.t = 0; FETE.n++; FETE.quoi = FETE.quoi === 'danse' ? 'cache' : 'danse'; FETE.cache = []; FETE.trouve = 0; }
}
function cachettes() { // the closest ones: sleeping rooms, archives, behind the vending machine
  const x = FETE.c, L = []; for (const s of PLAN.salles) { if (s.genre === 'session') { const e = sess(s.id); if (e && e.etat === 'repos') L.push(s.visite); } else if (s.genre === 'archives') L.push(s.rond[2]); else if (s.genre === 'cafe') L.push({ x: s.x+s.l-1.35, z: s.z+1.15 }); } return L.sort((a, b) => ABS(a.x-x)-ABS(b.x-x)).slice(0, 5); }
// Where the robot on its rounds inspects a room from: two good steps from the door, clear of furniture and sleepers, with nothing to step over on the way
function guet(s) {
  const po = s.p2, x1 = s.cx+(s.cx-po.x)*.4, z1 = s.cz+(s.cz-po.z)*.4, [i0, j0] = procheLibre(s.passage.x, s.passage.z), vus = new Set([j0*G.l+i0]), file = [[i0, j0]], gens = persos.filter(p => p.vue && p.role !== 'ronde' && p.x > s.x && p.x < s.x+s.l && p.z > s.z && p.z < s.z+s.p); let note = 1e9, ou = s.passage;
  for (let n = 0; n < file.length; n++) {
    const [i, j] = file[n], x = G.x+(i+.5)*G.c, z = G.z+(j+.5)*G.c, k = j*G.l+i; let v = ABS(Math.hypot(x-po.x, z-po.z)-2.1)+cout[k]*.35+.15*Math.hypot(x-s.cx, z-s.cz); for (const p of gens) v += 3*Math.max(0, 1.25-Math.hypot(p.x-x, p.z-z)); if (v < note) { note = v; ou = { x, z }; }
    for (const [a, b] of [[i+1, j], [i-1, j], [i, j+1], [i, j-1]]) { const q = b*G.l+a, u = G.x+(a+.5)*G.c, w = G.z+(b+.5)*G.c; if (vus.has(q) || bloque[q] || u < s.x+.2 || u > s.x+s.l-.2 || w < s.z+.2 || w > s.z+s.p-.2) continue; vus.add(q); file.push([a, b]); }
  }
  return { x: ou.x, z: ou.z, r: Math.atan2(x1-ou.x, z1-ou.z) };
}
const ROLES = {
  *fete(p, tant) {
    const F = equipe.filter(q => q.role === 'fete'), i = Math.max(0, F.indexOf(p)), xm = FETE.c, n0 = FETE.n, oui = () => tant() && FETE.n === n0;
    if (FETE.quoi === 'danse') { const c = [[0, .32], [-1, -.42], [1, -.42]][i%3]; if (!(yield* va(p, xm+c[0]*FETE.e, PLAN.zc+c[1], { v: 1.7, tant: oui }))) return; p.geste = 'danse'; p.danse = true; p.pas = i*2.09;
      while (oui()) { const b = temps*BPS, u = b % 8, q = Math.floor(b/8) % 4; p.choree = q; let r = cam.az+(q === 3 ? .5*(S(b*Math.PI/2) > 0 ? 1 : -1) : .22*S(b*Math.PI/2)); if (q !== 1 && u > 6) r += TAU*doux(6, 7.6, u); p.r = r; p.y = ABS(S(b*Math.PI))*(q === 2 ? .20 : .09); p.regard = 0; yield; } p.danse = false; p.y = 0; p.r = angle(0, p.r); p.geste = null; return; }
    // hide-and-seek: one counts against the wall, the others hide
    if (i === n0%Math.max(1, F.length)) {
      if (!(yield* va(p, xm-1.6, PROF+.62, { v: 1.5, tant: oui }))) return; yield* tourner(p, Math.PI); p.geste = 'compte'; for (const n of ['5…', '4…', '3…', '2…', '1…']) if (oui()) { bulle(p, n, 'ok', .9); yield* attendre(p, 1.05, oui); } p.geste = null; if (oui()) bulle(p, T('Here I come!'), 'ok', 1.6); yield* attendre(p, .8, oui);
      for (let k = 0; k < FETE.cache.length && oui(); k++) { const q = FETE.cache[k], a = q.p && (aCote(q, p) || q); if (!a || !(yield* aller(p, a.x, a.z, { v: 1.9, tant: oui }))) { FETE.trouve = k+1; continue; } yield* tourner(p, Math.atan2(q.x-p.x, q.z-p.z)); p.geste = 'leve'; bulle(p, T('Found you!'), 'ok', 1.8); FETE.trouve = k+1; yield* attendre(p, 1.9, oui); p.geste = null; } if (oui()) FETE.fini = true; return; }
    const L = cachettes(), n = FETE.cache.length, q = L[(n*2+n0)%Math.max(1, L.length)]; if (!q) { yield* attendre(p, 1); return; } const ici = { x: q.x, z: q.z, p: null }; FETE.cache.push(ici); if (!(yield* va(p, q.x, q.z, { v: 2.3, tant: oui }))) return; yield* tourner(p, .4); ici.p = p; p.geste = 'compte'; while (oui() && FETE.trouve <= n) yield;
    if (oui()) { p.geste = 'leve'; for (let t = 0; t < 1.8; t += p.dt) { p.y = ABS(S(t*8))*.16; yield; } } p.y = 0; p.geste = null; while (oui()) yield;
  },
  *balai(p, tant) { let k = Math.floor(p.al()*20); p.outil = 'balai'; while (tant()) { k++; const n = Math.max(3, Math.floor(PLAN.L/2.4)), u = k%(2*n), x = .9+(u < n ? u : 2*n-u)*(PLAN.L-2.6)/n, z = PLAN.zc+(k%2 ? -.75 : .80); p.geste = 'balaie'; if (!(yield* va(p, x, z, { v: .95, tant }))) break;
    if (k%5 === 0) { const r = p.r; for (let t = 0; t < 2.4 && tant(); t += p.dt) { p.r = r+TAU*2*doux(0, 2.4, t); p.y = ABS(S(t*7))*.08; yield; } p.y = 0; p.r = r; } else yield* attendre(p, .5, tant); } p.geste = null; p.outil = null; },
  *libre(p, tant) { if (yield* va(p, BF.x+(p.rang%2 ? .45 : -.45), BF.z+1.40, { v: 1.6, tant })) { yield* tourner(p, Math.PI); while (tant()) { p.geste = BF.fete > 0 ? 'leve' : null; yield; } } },
  // The night round: from door to door; he lights each one, opens it, goes in, sweeps the room with his torch and comes out. At the end, the lower deck.
  *ronde(p, tant) {
    p.outil = 'lampe'; p.geste = 'eclaire'; p.balaye = 0; const devant = s => s.pont ? { s, x: jonction(), z: s.entree.z, r: s.entree.r } : { s, x: s.x+s.porte, z: s.haut ? PROF+1.75 : PROF+COULOIR-1.35, r: s.haut ? Math.PI : 0 };
    const P = PLAN.salles.filter(s => !s.pont).map(devant).sort((a, b) => a.x-b.x), bas = [salle('#quartiers'), salle('#machines')].map(devant); let i = p.net ? Math.floor(P.length*.45) : 0, sens = 1;
    const regarde = function* (d, a) { for (let t = 0; t < d && tant(); t += p.dt) { p.balaye = a*S(t/d*TAU)*doux(0, .4, t)*(1-doux(d-.3, d, t)); yield; } p.balaye = 0; };
    const inspecte = function* (q) {
      const net = p.net; if (!(yield* va(p, q.x, q.z, { v: 1.05, tant }))) return false; if (net) p.r = q.r; yield* tourner(p, q.r, 4); yield* regarde(1.1, .22); const ou = guet(q.s);
      if (!(yield* aller(p, ou.x, ou.z, { v: 1.15, tant }))) return false; yield* tourner(p, ou.r, 4); yield* regarde(3, .75); return yield* aller(p, q.x, q.z, { v: 1.15, tant });
    };
    while (tant()) { if (!(yield* inspecte(P[i]))) break; i += sens; if (i >= P.length || i < 0) { sens = -sens; i = borne(i, 0, P.length-1); for (const q of bas) if (!(yield* inspecte(q))) break; } } p.geste = null; p.outil = null;
  },
  // The bustle: crates and tools between the engine room and the rooms at work
  *porteur(p, tant) {
    const v = () => mel(2.0, 3.1, PC.fond), pris = s => equipe.reduce((n, q) => n+(q !== p && q.chez === s.id), 0), m = salle('#machines').passage, L = PLAN.salles.filter(actif); if (p.net) { p.net = false; p.x = 1.5+(p.rang+.5)/Math.max(1, equipe.length)*(PLAN.L-3); p.z = PLAN.zc+(p.rang%2 ? .6 : -.6); if (p.rang%2) { p.teinteCaisse = CAISSES[p.rang%4]; p.porte = 'caisse'; } }
    p.chez = null; L.sort((a, b) => pris(a)-pris(b)); if (!p.porte && (p.al() < .65 || !L.length)) { p.geste = 'court'; const la = yield* aller(p, m.x+p.al()*.3, m.z+(p.al()-.5)*.3, { v: v(), tant }); p.geste = null; if (!la) return; p.mode = 'pose'; yield* attendre(p, .35); p.teinteCaisse = CAISSES[Math.floor(p.al()*4)]; p.porte = 'caisse'; p.mode = 'debout'; }
    let k = 0; while (k+1 < L.length && pris(L[k+1]) === pris(L[0])) k++; const s = L[Math.floor(p.al()*(k+1))]; if (!s) { if (yield* aller(p, SAS+1.3, PLAN.zc+(p.al()-.5)*.8, { v: v(), tant })) { p.mode = 'pose'; yield* attendre(p, .4); p.porte = null; p.mode = 'debout'; } return; }
    p.chez = s.id; p.geste = p.porte ? null : 'court'; const d = p.al() < .75 && s.devant, q = d ? { x: d.x+p.al()*d.dx, z: d.z+p.al()*.2, r: d.r } : p.al() < .5 ? { x: s.tableau.bx, z: s.tableau.bz, r: s.tableau.r } : s.visite; if (p.al() < .18) bulle(p, [T('Quick!'), T('Coming through!'), T('Sorry, sorry!'), T('Coming!')][Math.floor(p.al()*4)], 'ok', 1.6);
    const la = yield* aller(p, q.x, q.z, { v: v(), tant: () => tant() && !!salle(s.id) && actif(salle(s.id)) }); p.geste = null; if (!la) return; yield* tourner(p, q.r); if (p.porte) { p.mode = 'pose'; yield* attendre(p, .4); p.porte = null; p.mode = 'debout'; }
    if (d) { const froid = PC.fond > .4 && p.al() < .5, n = froid ? 2.6 : 2.2; p.outil = froid ? 'froid' : 'cle'; p.geste = froid ? 'asperge' : 'repare'; for (let t = 0; t < n && tant(); t += p.dt) { if (froid) p.souffle = t > .3 && t < n-.3; else if (t*2.9 % 1 < p.dt*2.9) p.frappe = true; yield; } p.souffle = false; p.outil = null; p.geste = null; } else { p.mode = 'parle'; yield* attendre(p, .8, tant); p.mode = 'debout'; }
    if (p.al() < .4) { p.porte = 'dossier'; yield* aller(p, m.x, m.z, { v: v(), tant }); p.porte = null; } p.chez = null;
  }
};
const CAISSES = [0x4fc3ff, 0xffa02a, 0xe0574e, 0xffd24a];
const corps = p => { const M = RY(TR(ID, p.x+p.ox+p.ex, p.y, p.z+p.oz+p.ez), p.r), e = p.echelle; for (let i = 0; i < 9; i++) M[i] *= e; return M; };
function dessService(p) { // same gestures and same hands as the other robots, a completely different look
  const M = corps(p), A = p.look.haut, c = p.look.corps, bob = S(p.t*3.2+p.n*2)*.010, B = RX(TR(M, 0, .16+bob, 0), p.incl), noir = 0x263241;
  for (const k of [-1, 1]) { V.boite(M, k*.205, 0, 0, .125, .19, .46, .085, noir); V.boite(M, k*.205, .065, 0, .135, .06, .30, .03, 0x55667a); for (let i = 0; i < 4; i++) { const u = ((i/4+p.ph*.12) % 1+1) % 1-.5; V.boite(M, k*.205, .182, u*.36, .118, .018, .035, .005, 0x55667a); } }   // the tracks roll
  V.cyl(B, 0, 0, 0, .215, .50, .04, c); V.cyl(B, 0, .07, 0, .221, .045, .01, noir); V.cyl(B, 0, .41, 0, .222, .055, .01, 0xf6f3ea); for (let i = 0; i < 3; i++) V.boite(B, (i-1)*.075, .22, .205, .045, .09+.05*ABS(S(p.t*(2+i*.7)+i*2+p.n)), .03, .008, i === 1 ? 0xffd070 : 0x9ff5ea, { e: .8 });
  for (const [k, m] of [[1, p.mg], [-1, p.md]]) { const a = pt(RX(TR(ID, 0, .30+bob, 0), p.incl), k*.245, .27, 0), [q, f] = coude(a, m, .235, [k, -.4, -.4]); V.s.met(TR(M, ...a), .066, .066, .066, .066, A); V.membre(M, a, q, .036, 0x8fa0b2); V.s.met(TR(M, ...q), .046, .046, .046, .046, noir); V.membre(M, q, f, .038, c); V.s.met(TR(M, ...f), .064, .056, .064, .055, noir); if (k > 0) p.mainG = f; else p.mainD = f; }
  // the head: a dome set straight on the body, a single eye that looks around
  const H = RX(RY(TR(B, 0, .52, 0), p.ry2), p.tangage*.8); V.cyl(H, 0, -.02, 0, .205, .05, .012, noir); V.s.met(TR(H, 0, .06, 0), .205, .175, .205, .17, c); const O = RX(TR(H, 0, .105, .135), Math.PI/2-.30); V.c.met(O, .118, .062, .118, .02, 0xf6f3ea); V.c.met(TR(O, 0, .035, 0), .095, .032, .095, .01, 0x121926);
  if (!p.eteint) { V.c.met(TR(O, 0, .062, 0), .062, .012, .062*p.cligne, .008, p.look.oeil, 1.25); if (p.cligne > .5) V.s.met(TR(O, .018, .072, -.018), .016, .006, .016, .006, 0xffffff, 1.3); halo(pt(O, 0, .10, 0), .34, p.look.oeil, .32); }
  V.cyl(H, 0, .225, -.03, .055, .05, .015, 0xff8a2a, { e: .45 });
  const g = p.mainG, d = p.mainD; if (p.porte === 'caisse') caisseEn(V, TR(M, (g[0]+d[0])/2, (g[1]+d[1])/2-.15, (g[2]+d[2])/2+.12), p.teinteCaisse || 0x5b8cc0, .9); else if (p.porte === 'dossier') V.boite(TR(M, (g[0]+d[0])/2, (g[1]+d[1])/2-.05, (g[2]+d[2])/2+.04), 0, 0, 0, .34, .26, .03, .008, 0xf0c54c);
}
function dessineEquipe(t) {
  for (const p of equipe) { if (!p.vue || p.fini || p.x < SAS-1 || !p.outil || !p.mainD) continue; const M = corps(p), d = p.mainD, g = p.mainG;
    if (p.outil === 'balai') { const x = .16*S(p.t*4.2), m = RY(TR(M, x-.02, 0, .64), .2*S(p.t*4.2)); V.membre(M, [mel(g[0], d[0], -.4), 1.10, g[2]-.06], [x-.02, .09, .62], .020, 0xc99a5c); V.boite(m, 0, .05, 0, .40, .07, .11, .03, 0xd9574e, { fin: 1 }); V.boite(m, 0, 0, .01, .38, .06, .09, .01, 0xf2d79a); }
    else if (p.outil === 'cle') { const m = RX(TR(M, d[0], d[1], d[2]), .5-1.1*ABS(S(p.t*9))); V.boite(m, 0, -.04, .02, .045, .34, .035, .015, 0xdfe6ec); for (const k of [-1, 1]) V.boite(m, k*.045, .28, .02, .04, .10, .04, .012, 0xdfe6ec); V.boite(m, 0, .25, .02, .12, .05, .04, .012, 0xdfe6ec); }
    else if (p.outil === 'froid') { V.cyl(M, 0, .42, -.30, .11, .42, .04, 0x8fdcff); V.cyl(M, 0, .84, -.30, .04, .06, .01, 0x33404f); V.boite(M, d[0], d[1]-.02, d[2]+.10, .07, .07, .22, .02, 0x33404f); V.membre(M, [.08, .80, -.28], d, .018, 0x33404f); if (p.souffle) halo(pt(M, d[0], d[1]+.02, d[2]+.12), .5, 0xaee6ff, .5); }
    else if (p.outil === 'lampe') faisceau(p, M, d, t); }
}
function faisceau(p, M, d, t) { // the torch: a cone of light, and pools that really light the floor
  const k = Math.max(.25, PC.nuit), a = p.r+p.balaye*1.25+(p.v > .05 ? .22*S(t*1.4) : 0), dx = S(a), dz = Math.cos(a), h = pt(M, d[0], d[1]+.02, d[2]+.10), m = RY(TR(ID, h[0], h[1], h[2]), a); V.boite(m, 0, -.045, -.08, .085, .085, .26, .03, 0x232c3a); V.boite(m, 0, -.06, .05, .125, .125, .07, .03, 0xffc93a); V.boite(m, 0, -.045, .088, .095, .095, .02, .008, 0xfffbe6, { e: 1.2 });
  // stopped by the walls and the closed doors: the cone ends there, without spilling over, and the pools gather in front, smoothly; a door barely open lets nothing through
  const L = 5.2, C = 0xffedbe, P = paroisPres(p.x, p.z, L+.8), vu = eclaire(P, p.x, p.z), R = Math.min(...[-.06, 0, .06].map(e => portee(P, p.x, p.z, S(a+e), Math.cos(a+e), L+.6))), bout = R-(h[0]-p.x)*dx-(h[2]-p.z)*dz; halo([h[0]+dx*.12, h[1], h[2]+dz*.12], .55, C, .95*k);
  for (let i = 1; i <= 16; i++) { const u = i/16, q = u*L*.86, x = h[0]+dx*q, z = h[2]+dz*q; if (q > bout-.04 || !vu(x, z)) break; halo([x, h[1]*(1-u)+.10, z], Math.min(.18+u*1.0, ecart(P, x, z)+.10), C, .40*k*(1-u*.78)); }
  p.loin = p.loin === undefined ? R : p.loin+(R-p.loin)*(1-Math.exp(-dtVu*6)); for (const [d, r, f] of [[1, .55, .5], [1.9, .85, .95], [3, 1.2, 1.25], [4.2, 1.45, 1.15]]) { const q = Math.min(d, Math.max(.2, p.loin-.15)); lumiere(p.x+dx*q, p.z+dz*q, r, C, f*k*q/d, vu); }
}

// The dance floor: three lights turn, a speaker keeps the beat, notes fly up
function dessineFete(t) {
  const k = doux(0, 1, FETE.k); if (k < .01) return; const x = FETE.c, z = PLAN.zc, b = t*BPS, coup = Math.pow(1-(b % 1), 3), C = [0x35c8ff, 0xff4fa8, 0xffc23a], c0 = C[Math.floor(b) % 3];
  for (let i = 0; i < 3; i++) { const a = t*.9+i*TAU/3, X = x+S(a)*(FETE.e+.25), Z = z+Math.cos(a)*.62; lumiere(X, Z, 1.45, C[i], (1.35+.45*coup)*k); halo([X, .10, Z], 1.05, C[i], .55*k); }
  const m = RY(TR(ID, FETE.x, 0, PROF+.36), .25), q = k*(1+.05*coup); for (let i = 0; i < 9; i++) m[i] *= q; V.boite(m, 0, 0, 0, .62, .86, .40, .06, 0x2a3140); for (const [y, r] of [[.27, .20], [.62, .12]]) { V.cyl(m, 0, y-.02, .20, r, .04, .01, 0x55606f, { rx: Math.PI/2 }); V.cyl(m, 0, y-.02, .215+.02*coup, r*.72, .04, .012, c0, { rx: Math.PI/2, e: .35+.6*coup }); } halo(pt(m, 0, .4, .4), .8, c0, .30*coup*k);
  for (let i = 0; i < 6; i++) { const c = (t*.30+i/6) % 1, u = Math.min(1, c*5)*Math.min(1, (1-c)*4)*k, X = mel(FETE.x, x, .25+.75*c)+.35*S(c*8+i*2.4)+(i%3-1)*.5*c, a = .22*u, m = RZ(face(X, .85+c*1.25, PROF+.45+c*.6), .3*S(t*2+i)), h = C[i%3]; V.s.met(TR(m, -a*.24, -a*.42, 0), a*.28, a*.21, a*.12, a*.12, h, .9); V.b.met(TR(m, 0, a*.08, 0), a*.055, a*.52, a*.05, a*.02, h, .9); V.b.met(RZ(TR(m, a*.18, a*.48, 0), -.45), a*.22, a*.09, a*.05, a*.02, h, .9); }
}

// ───────────────────────── Night ─────────────────────────
let lampes = [], veilleuses = [], reveil = 9, filante = 2;
const etoiles = [];
function nuitDecor() { // lamps at floor level in the corridor, one night light per room: off during the day
  lampes = []; veilleuses = []; const P = PLAN.salles.filter(s => s.haut).map(s => s.x+s.porte), lampe = (x, z, r) => { const m = RY(TR(ID, x, 0, z), r); D.boite(m, 0, .235, 0, .26, .055, .035, .012, 0x55677d); lampes.push({ m: TR(m, 0, .245, .021), x: x+S(r)*.42, z: z+Math.cos(r)*.42, p: [x+S(r)*.09, .22, z+Math.cos(r)*.09], u: x }); };
  for (let x = 1.0; x < PLAN.L-.9; x += 1.75) if (!P.some(q => ABS(q-x) < 1.0)) lampe(x, PROF+.018, 0); for (let z = PROF+COULOIR+.9; z < PLAN.D; z += 1.75) lampe(PLAN.pont.xp+MUR/2+.018, z, Math.PI/2);
  for (const s of PLAN.salles) { if (s.pont || s.genre === 'eteint') continue; const c = s.porte > s.l/2 ? -1 : 1, x = s.porte+c*1.02, z = s.haut ? PROF-.26 : .26, M = repere(s); D.boite(M, x, .30, s.haut ? PROF-MUR-.02 : MUR+.03, .15, .19, .04, .015, 0x9fb0c2); const m = TR(M, x, .40, z-(s.haut ? .02 : -.02)); veilleuses.push({ m, p: pt(m, 0, 0, .1), x: s.x+x, z: s.z+z+(s.haut ? -.35 : .35) }); }
}
function dessineNuit(t) {
  const n = PC.nuit; if (n < .01) return;
  if (!reduit) for (const e of etoiles) { const u = e.t/e.d, K = ratio/cam.k, s = doux(0, .12, u)*(1-doux(.6, 1, u)); if (s > 0) for (let i = 0; i < 30; i++) { const q = 1-i/30, X = ((e.x-.5)*cam.l+(e.vx*u-e.dx*i*5)*ratio)/cam.k, Y = ((.5-e.y)*cam.h-(e.vy*u-e.dy*i*5)*ratio)/cam.k; halo([cam.x+cam.R[0]*X+cam.U[0]*Y-cam.E[0]*30, cam.y+cam.U[1]*Y-cam.E[1]*30, cam.z+cam.R[2]*X+cam.U[2]*Y-cam.E[2]*30], (i ? 3+5*q : 13)*K*e.k, i < 6 ? 0xffffff : 0x9fd0ff, (i ? 1.0*q*q : 1.3)*s); } }
  for (const l of lampes) { const k = doux(0, .35, n*1.35-.35*l.u/PLAN.L); if (k < .02) continue; V.boite(l.m, 0, 0, 0, .21, .032, .012, .004, 0xffc06a, { e: k }); halo(l.p, .40, 0xffa84a, .55*k); lumiere(l.x, l.z, 1.15, 0xffa040, .62*k); }
  for (const v of veilleuses) { const k = n*(.9+.1*S(t*.8+v.x)); V.s.met(v.m, .058, .075, .05, .045, 0xffcf8a, k); halo(v.p, .75, 0xffa850, .42*k); lumiere(v.x, v.z, 1.75, 0xff9a40, .58*k); }
  if (reveil < 6) for (const s of PLAN.salles) { if (s.pont) continue; const u = reveil-.2-s.cx/PLAN.L*2.6, a = doux(0, .35, u); if (a < .01) continue; const c = s.genre === 'session' && !actif(s) ? .45 : 1; for (const q of [-.25, .25]) lumiere(s.cx+q*s.l, s.cz, 3.1, 0xfff0d8, 1.5*a*n*c); halo([s.cx, 1.7, s.cz], 3.0, 0xfff0d0, .30*n*c*(1-doux(.3, 1.2, u))*a); }   // on waking, the rooms light up again one after another
}
function pasNuit(dt) {
  if (reveil < 9) reveil += dt; for (let i = etoiles.length-1; i >= 0; i--) if ((etoiles[i].t += dt) > etoiles[i].d) etoiles.splice(i, 1); if (PC.nuit < .7 || reduit || (filante -= dt) > 0) return; const nb = Math.random() < .22 ? 4 : 1; filante = 3+Math.random()*4.5;
  for (let i = 0; i < nb; i++) { // above the roofs, along the station; sometimes on the left, in the empty sky
    const g = Math.random() < .25, a = g ? .5+Math.random()*.25 : .17+Math.random()*.07, v = 560+Math.random()*320, x = g ? -.02+Math.random()*.08 : .06+Math.random()*.36; etoiles.push({ t: -i*.35, d: 1.15+Math.random()*.5, x, y: g ? .36+Math.random()*.16 : Math.max(.012, x*.373-.012-Math.random()*.05), vx: Math.cos(a)*v, vy: S(a)*v, dx: Math.cos(a), dy: S(a), k: .8+Math.random()*.5 }); }
}

// ───────────────────────── Load and heat ─────────────────────────
let tuyaux = [], jets = 0, jetT = null;
function tube(d, x0, y, z0, x1, z1, r, c, e = 0) { const enX = ABS(x1-x0) > ABS(z1-z0), l = Math.hypot(x1-x0, z1-z0); d.cyl(ID, (x0+x1)/2, y-l/2, (z0+z1)/2, r, l, .012, c, { e, rz: enX ? Math.PI/2 : 0, rx: enX ? 0 : Math.PI/2 }); }
function tuyauxDecor() { // two pipes at the foot of the corridor wall, dipping under the floor at each door, then along the gangway to the machines
  tuyaux = []; const P = PLAN.salles.filter(s => s.haut).map(s => s.x+s.porte).sort((a, b) => a-b), L0 = [], bout = PLAN.L-.55; let x = .25; for (const q of [...P, bout]) { const f = q === bout ? q : q-.80; if (f-x > .5) L0.push([x, PROF+.075, f, PROF+.075]); x = q+.80; }
  const X = PLAN.pont.xp+MUR/2+.075; L0.push([X, PROF+COULOIR+.38, X, PLAN.pont.z0+1.2]);
  for (const [x0, z0, x1, z1] of L0) { const enX = x1 > x0, L = enX ? x1-x0 : z1-z0, n = Math.max(1, Math.round(L/1.7)); for (const [y, c] of [[.075, 0x8a6a55], [.17, 0x7b8796]]) { tube(D, x0, y, z0, x1, z1, .040, c); for (const [a, b] of [[x0, z0], [x1, z1]]) { D.boule(ID, a, y, b, .047, c); D.cyl(ID, a, -.02, b, .036, y+.02, .008, c); } } for (let i = 0; i < n; i++) { const u = (i+.5)/n; D.boite(ID, mel(x0, x1, u), .02, mel(z0, z1, u), enX ? .05 : .11, .21, enX ? .11 : .05, .012, 0x3d4a5b); } tuyaux.push({ x0, z0, x1, z1, enX, L }); }
}
const PALIERS = new Map(), entre = (a, b, k) => { k = Math.round(borne(k, 0, 1)*24); const c = (a*65536+b%65536)*32+k; let v = PALIERS.get(c); if (v === undefined) { const f = d => Math.round(mel(a >> d & 255, b >> d & 255, k/24)) << d; v = f(16)|f(8)|f(0); PALIERS.set(c, v); } return v; };   // a colour between two, in steps
function dessineTuyaux(t) {
  const k = PC.chaud*(1-PC.nuit), c = Math.max(k, .30*PC.charge); if (c < .02) return; const b = c*(.85+.15*S(t*2.4)), H = [entre(0x7a2414, 0xd93a12, k), entre(0x7a2414, 0xff8226, k)];
  for (const s of tuyaux) { const a = s.enX ? 0 : .10, d = s.enX ? .10 : 0; for (let i = 0; i < 2; i++) tube(V, s.x0, i ? .17 : .075, s.z0, s.x1, s.z1, .0435, H[i], (i ? .78 : .42)*b); const n = Math.max(1, Math.round(s.L/1.05)); for (let i = 0; i < n; i++) { const u = (i+.5)/n; halo([mel(s.x0, s.x1, u)+a, .16, mel(s.z0, s.z1, u)+d], .55, 0xff5a1c, .30*c*(.8+.2*S(t*3+i))); }
    if (k > .1) { const m = Math.max(1, Math.round(s.L/2.6)); for (let i = 0; i < m; i++) { const u = (t*.85/s.L+i/m) % 1, w = (i+.5)/m; halo([mel(s.x0, s.x1, u)+a, .13, mel(s.z0, s.z1, u)+d], .34, 0xffd27a, .95*k); lumiere(mel(s.x0, s.x1, w)+a*4, mel(s.z0, s.z1, w)+d*4, 1.5, 0xff5a20, .5*k); } } }
}
function ventilosDecor() { // a floor hatch per session room: the fan comes out of it when it is hot
  for (const s of PLAN.salles) { s.ventilo = null; if (s.genre !== 'session') continue; const sx = s.siege.x-s.x, sz = s.siege.z-s.z, q = placeLibre(s, .44, .44, { x: sx+(sx < s.l/2 ? 1.35 : -1.35), z: sz+.5, marge: .18 }); if (!q) continue; const M = repere(s); D.cyl(M, q.x, 0, q.z, .23, .014, .005, 0x5a6878); D.cyl(M, q.x, .010, q.z, .18, .008, .003, 0x3d4a5b); bloc(s, q.x-.2, q.z-.2, q.x+.2, q.z+.2, .1); s.ventilo = { x: s.x+q.x, z: s.z+q.z, r: Math.atan2(sx-q.x, sz-q.z), k: 0, a: 0 }; }
}
function vapeurDe(a, q, fond) { for (let n = Math.floor(q+Math.random()); n > 0; n--) grains.met('vapeur', a.haut[0]+(Math.random()-.5)*.5, a.haut[1]+.08, a.haut[2]+(Math.random()-.5)*.35, (Math.random()-.5)*.35, .75+.75*fond+Math.random()*.5, (Math.random()-.5)*.25, fond > .5 ? 0xfff0e4 : 0, .15+.07*fond, 1.6+Math.random()*1.1); }
const ardeur = () => PC.charge*.4+PC.fond*.6;
function pasChaleur(dt) {
  const fond = PC.fond, ch = ardeur(), lent = 1-.62*pcDoux; let nA = 0; for (const s of PLAN.salles) { if (s.genre !== 'session') continue; const v = (actif(s) ? 1 : 0)*lent; s.fievre = s.fievre === undefined || NET ? v : s.fievre+(v-s.fievre)*(1-Math.exp(-dt*1.2)); if (s.fievre > .1 && s.armoires) nA += s.armoires.length; }
  if (ch > .001 || pasChaleur.reste) { pasChaleur.reste = ch > .001; for (const s of PLAN.salles) { if (s.genre !== 'session') continue; const f = s.fievre*ch, d = devs[s.id], q = s.ventilo; if (q) { q.k = NET ? +(f > .28) : borne(q.k+(f > .28 ? dt : -dt)/1.1, 0, 1); q.a = (q.a+dt*(6+22*f)*q.k) % TAU; if (q.k > 0 && f <= .28) pasChaleur.reste = true; }
    if (f > .05 && s.armoires) for (const a of s.armoires) vapeurDe(a, Math.min(4*PC.charge+28*fond, 300/nA)*s.fievre*dt, fond);
    // the dev: types much faster, wipes their forehead, fans themselves
    if (!(d && d.lieu === 'salle' && d.siege && d.assis > .9 && !d.scene && !d.ouf && !(d.ecoute > 0) && f > .12 && pcDoux < .5)) { if (d && d.surcharge) { d.surcharge = false; d.geste = null; } continue; }
    const c = (temps+d.n*4.3) % 15; d.surcharge = true; d.t += dt*.7*f; d.mode = 'tape'; d.porte = null; d.regard = 0; d.geste = c < 8.6 ? 'mitraille' : c < 11.2 ? f > .4 ? 'eponge' : 'mitraille' : f > .5 ? 'evente' : 'mitraille'; if (fond > .4) grains.flux('vapeur', d.x, 1.85, d.z, 3.5*f, dt, .5); }
    for (const k in robots) { const r = robots[k], s = salle(r.id); if (s && s.fievre > .1 && r.lieu === 'poste') r.t += dt*1.1*ch*s.fievre; } }
  // the pipes spit steam, one at a time; the broom raises a little dust; tools and cold sprays
  if (fond > .3 && tuyaux.length) { if ((jets -= dt) < 0) { const s = tuyaux[Math.floor(Math.random()*tuyaux.length)], u = Math.random(); jetT = [mel(s.x0, s.x1, u), mel(s.z0, s.z1, u), s.enX ? 0 : 1, s.enX ? 1 : 0]; jets = 1.4+Math.random()*2.2; } if (jetT && jets > .7) grains.vers('vapeur', jetT[0], .24, jetT[1], jetT[2], 1.5, jetT[3], 1, .22); }
  for (const p of equipe) { if (!p.mainD) continue; if (p.souffle) { const a = pt(corps(p), p.mainD[0], p.mainD[1]+.03, p.mainD[2]+.26), w = p.r+p.ry2*.8; grains.vers('vapeur', a[0], a[1], a[2], S(w)*1.9, .30, Math.cos(w)*1.9, 1, .16, 0xbfeaff); } if (p.frappe) { p.frappe = false; const a = pt(corps(p), p.mainD[0], p.mainD[1]+.1, p.mainD[2]+.22); grains.jet('etincelle', a[0], a[1], a[2], 9, .9); } if (p.outil === 'balai' && p.v > .2 && Math.random() < dt*9) { const a = pt(corps(p), 0, .05, .7); grains.met('vapeur', a[0], a[1], a[2], S(p.r)*.5, .12, Math.cos(p.r)*.5, 0xd8c8a8, .05, .9); } }
}
function dessineChaleur(t) {
  const ch = ardeur(); dessineTuyaux(t);
  for (const s of PLAN.salles) { if (s.genre !== 'session') continue; const f = (s.fievre || 0)*ch;
    if (s.armoires) for (const a of s.armoires) { // the cabinets swell, shake and hop
      if (f < .02) { if (a.pose) { a.m = a.pose; a.haut = a.repos; a.pose = null; } continue; } if (!a.pose) { a.pose = a.m; a.repos = a.haut; }
      const n = a.k*1.9+s.x, w = a.l+.14, h = a.h+.2, u = (t*.62+a.k*.29+s.cx*.13) % 1, saut = f > .5 && u < .25 ? .10*f*ABS(S(u*4*TAU)) : 0, g = 1+.03*f+.025*f*S(t*5.2+n), R = RX(RZ(TR(a.pose, 0, -(.12+a.h/2)+saut, -.315), .022*f*S(t*31+n)), .012*f*S(t*37+n*2)); for (let i = 0; i < 3; i++) { R[i] *= g; R[6+i] *= g; }
      V.boite(R, 0, .005, 0, w+.03, h+.02+.05*f, .65, .05, entre(0x323d4c, 0x7a3426, f), { e: .22*f }); for (const y of [h-.06, .055]) V.boite(R, 0, y, .30, w-.10, .035, .06, .01, entre(0x55606f, 0xffa03a, f), { e: f });
      a.m = TR(R, 0, .13+a.h/2, .325); a.haut = pt(R, 0, h+.02+.05*f, 0); halo(a.dev, 1.25, entre(0x4dffb0, 0xff8a3a, f*1.2), .34*f*(.75+.25*S(t*6+n))); halo([a.haut[0], a.haut[1]+.05, a.haut[2]], .8, 0xff7a2a, .38*f); }
    if (s.armoires && f > .05) { const a = s.armoires[s.armoires.length >> 1]; lumiere(a.dev[0], a.dev[2], 2.1, 0xff6a24, .75*f*(.85+.15*S(t*4+s.x))); }
    const q = s.ventilo, d = devs[s.id]; if (!(q && q.k > .01) && f < .3 && !(d && d.ouf) || !enVue([s.cx, .5, s.cz], 5)) continue; if (q && q.k > .01) ventilateur(s, q, t, f); if (d && (d.ouf || d.surcharge && f > .3)) sueur(d, t, Math.max(f, .3)); }
}
function ventilateur(s, q, t, f) { // it rises from its hatch, sweeps left to right and blows the papers
  const k = doux(0, 1, q.k), y = .28+1.0*k, r = q.r+.55*S(t*.9+s.x), M = TR(ID, q.x, 0, q.z), H = RY(TR(M, 0, y, 0), r), g = .35+.65*k; V.cyl(M, 0, .012, 0, .17, .04, .012, 0x33404f); V.cyl(M, 0, .02, 0, .026, y-.05, .006, 0xb9c3cd); for (let i = 0; i < 9; i++) H[i] *= g; V.boite(H, 0, -.08, -.14, .16, .16, .20, .06, 0x33404f, { fin: 1 }); V.c.met(RX(TR(H, 0, 0, .04), Math.PI/2), .36, .035, .36, .012, 0xdfe6ec); for (const z of [-.002, .066]) V.c.met(RX(TR(H, 0, 0, z), Math.PI/2), .305, .012, .305, .004, 0x26313f); for (let i = 0; i < 3; i++) V.boite(RZ(TR(H, 0, 0, -.02), i*Math.PI/3), 0, -.30, 0, .022, .60, .012, .004, 0xb9c3cd);
  for (let i = 0; i < 3; i++) V.boite(RX(RY(RX(TR(H, 0, 0, .092), Math.PI/2), q.a+i*TAU/3), 0), .155, -.006, 0, .25, .012, .13, .005, s.accent); V.boule(H, 0, 0, .10, .055, 0xffc93a); if (k < .9) return;
  const dx = S(r), dz = Math.cos(r), n = f > .5 ? 9 : 4; for (let i = 0; i < n; i++) { const u = (t*(.30+.03*(i%4))+i*.618) % 1, a = i*2.4+s.x, e = Math.min(1, u*8)*Math.min(1, (1-u)*5), l = .35+u*2.7, c = (.2+.75*u)*S(a+u*4.5), X = borne(q.x+dx*l+dz*c, s.x+.3, s.x+s.l-.3), Z = borne(q.z+dz*l-dx*c, s.z+.35, s.z+s.p-.35), Y = 1.15+.75*S(u*Math.PI)*(.5+.5*ABS(S(a*1.7)))-u*.75; V.boite(RZ(RX(RY(TR(ID, X, Y, Z), a+t*2.1), t*3.7+a), t*2.9+a*2), 0, 0, 0, .25*e, .008, .33*e, .003, i%4 ? 0xfaf7ee : 0xffe48a, { e: .15 }); }
  for (let i = 0; i < 4; i++) { const u = (t*1.5+i*.27) % 1, c = (i-1.5)*.16*(1+u), l = .3+u*1.9; V.boite(RY(TR(ID, q.x+dx*l+dz*c, y+(i%2 ? .10 : -.08), q.z+dz*l-dx*c), r), 0, 0, 0, .012, .012, .34*S(u*Math.PI), .005, 0xe6f4ff, { e: .5 }); }
}
function sueur(d, t, f) { // big drops, as in comics; the fan and the towel
  const M = corps(d), H = pt(M, 0, 1.30, .12); for (let i = 0; i < 4; i++) { const u = (t*.95+i*.25) % 1, k = i%2 ? 1 : -1, e = Math.min(1, u*6)*Math.min(1, (1-u)*4)*f, x = k*(.30+.34*u), y = .22+.42*u-.95*u*u+(i > 1 ? .06 : 0); V.s.met(RZ(face(H[0]+cam.R[0]*x, H[1]+y, H[2]+cam.R[2]*x), -k*(.9-1.6*u)), .040*e, .072*e, .040*e, .038*e, 0x7fd4ff, .75, .5); }
  if (!d.mainD || d.gk < .5) return; const p = d.mainD; if (d.geste === 'evente') { const m = RX(RZ(TR(M, p[0]+.02, p[1]+.02, p[2]+.02), .5+.35*S(d.t*17)), -.2); V.boite(m, 0, 0, 0, .30, .36, .018, .008, 0xf0c54c); V.boite(m, 0, .05, .012, .24, .26, .01, .004, 0xfaf7ee); } else if (d.geste === 'eponge') V.boite(TR(M, p[0], p[1]-.06, p[2]+.05), 0, 0, 0, .24, .15, .05, .025, 0xf4f8fb, { fin: 1 });
}

// ───────────────────────── The module ─────────────────────────
let revue = 0;
function distribue(dt) { // who does what, twice a second
  if ((revue -= dt) > 0 && !NET) return; revue = .5; accordeEquipe(); for (const p of equipe) if (!p.scene && !p.fini && !p.part) confie(p, service(p));
  if (nuit() && aspi && !aspi.scene) { aspi.net = NET; confie(aspi, nuitDuChat(aspi)); }
  if (calme()) { const c = cafe(), n = auCafe(LIB).length; let total = 0, pris = !c.sofa; const la = persos.filter(auCanape), qui = la[0] || LIB[n-1]; if (la.length > 1 || la.length && !LIB.includes(qui)) pris = true; for (const k in devs) { const p = devs[k]; if (p.place && p.place.quoi === 'cafe' || p.scene) total++; if (p.scene && p.scene === p.sieste) pris = true; }
    if (!pris && total < 12 && n && (nuit() || n >= (BF.qui.length ? 1 : 3))) { const p = qui; p.net = NET; p.place = { quoi: 'cafe', i: c.places.findIndex(s => s.t === 9) }; if (confie(p, sieste(p))) p.sieste = p.scene; } if (nuit()) for (const p of auCafe(LIB)) if (p.siege) { p.net = NET; confie(p, dodo(p)); } }
  // whoever waits for an answer in the middle of the night dozes off standing
  for (const k in devs) { const p = devs[k], d = nuit() && p.lieu === 'bureau' && !p.scene && !p.part && !p.courses.length; if (d && !p.veille) { p.geste = 'debout'; p.veille = true; } else if (!d && p.veille) { p.veille = p.yeux = false; p.geste = null; dormeurs.delete(p); } if (p.veille && (p.gk >= 1 || NET)) { p.yeux = true; dormeurs.add(p); } }
  if (archiviste && nuit() && !archiviste.scene && !salle('#archives').colis && archiviste.porte !== 'caisse') { archiviste.net = NET; confie(archiviste, veilleArchives(archiviste)); }
}
function* veilleArchives(p) { const q = salle('#archives').rond[3], tant = () => nuit() && !salle('#archives').colis; if (yield* va(p, q.x, q.z, { v: .9, tant })) { yield* tourner(p, q.r, 5); p.regard = 0; p.mode = 'debout'; p.eteint = true; dormeurs.add(p); while (tant()) yield; dormeurs.delete(p); p.eteint = false; } }

MODULES.push({
  nom: 'ambiances',
  batis() { // the still scenery; what each one was doing starts over, in place
    for (const p of persos) if (p.id !== '#moi') libere(p); dormeurs.clear(); BF.phase = 'vide'; BF.pause = 1.5; BF.qui = []; BF.la = []; BF.sc = []; BF.fete = 0; EC.qui = [null, null]; EC.pause = 4; NICHE.la = null; NICHE.k = 0; FETE.cache = []; FETE.n++; revue = 0; jetT = null;
    const c = cafe(), L = c.places.filter(q => q.t === 9); babyDecor(c); echecsDecor(c); c.sofa = L.length > 1 ? { x: L[0].x, z: (L[0].z+L[1].z)/2, r: L[0].r, ax: L[0].ax, az: (L[0].az+L[1].az)/2, t: 10 } : null; for (const q of c.places) q.tete = q.t === 1 ? ABS(q.a) < 2 : q.t === 0 && (q.a === 0 || q.a === 2.513);
    nuitDecor(); tuyauxDecor(); ventilosDecor();
    // the party speaker and the cat's dock: against the corridor wall, away from the doors
    const P = PLAN.salles.filter(s => s.haut).map(s => s.x+s.porte), loin = x => Math.min(9, ...P.map(q => ABS(q-x))), G = [jonction(), ...PLAN.salles.filter(s => !s.haut && !s.pont).map(s => s.x+s.porte)].sort((a, b) => a-b), d0 = Math.tan(cam.az)*1.3; let b = -9, n = null; FETE.c = jonction(); FETE.e = .9; for (let i = 1; i < G.length; i++) { const e = G[i]-G[i-1], q = Math.min(e, 3.6)*2-ABS((G[i]+G[i-1])/2-jonction())*.5; if (e > 1.8 && q > b) { b = q; FETE.c = borne((G[i]+G[i-1])/2-d0, 1.6, PLAN.L-1.6); FETE.e = borne(e/2-.55, .75, 1.15); } }   // the dance floor, between two arches, in plain view
    const xm = FETE.c; b = -9; FETE.x = xm; for (let x = Math.max(.6, xm-2.6); x < Math.min(PLAN.L-.8, xm+2.6); x += .2) { const d = Math.min(1.15, loin(x))*3-ABS(x-xm); if (d > b) { b = d; FETE.x = x; } }
    for (let x = 1.0; x < PLAN.L-1.4; x += .25) if (loin(x) > 1.05 && ABS(x-FETE.x) > 1.2 && (n === null || ABS(x-PLAN.L*.62) < ABS(n-PLAN.L*.62))) n = x; NICHE.x = n ?? PLAN.L-1.5; NICHE.z = PROF+.44; D.cyl(ID, NICHE.x, 0, NICHE.z, .30, .016, .005, 0x4a5a6d); D.cyl(ID, NICHE.x, .012, NICHE.z, .25, .010, .003, 0xe0954a);
  },
  recu(avant, apres, direct) {
    if (!direct) { if (avant && avant.pc.nuit && !apres.pc.nuit) reveil = 0; return; }
    equipe = []; dormeurs.clear(); BF.phase = 'vide'; BF.pause = EC.pause = 0; BF.fete = 0; BF.qui = []; EC.qui = [null, null]; NICHE.la = null; NICHE.k = 0; FETE.t = FETE.k = 0; FETE.quoi = 'danse'; reveil = 9; etoiles.length = 0; NET = true;
    for (let tour = 0; tour < 2; tour++) { distribue(0); pasBF(0); pasEC(0); for (const p of persos) if (p.scene && p.id !== '#moi') { p.dt = 1/30; vis(p); } }
    for (let i = 0; i < 24; i++) { for (const k in devs) poseHumain(devs[k], .05); poseGestes(.05); } pasChaleur(0); NET = false; for (const p of persos) p.net = false;
  },
  pas(dt) { pasFete(dt); distribue(dt); pasBF(dt); pasEC(dt); pasNuit(dt); PC.file = etoiles.length > 0; pasChaleur(dt); poseGestes(dt); },
  dessine(t) { dessineBF(); dessineEC(); dessineSommeil(t); dessineChat(t); dessineEquipe(t); dessineFete(t); dessineNuit(t); dessineChaleur(t); }
});
}
