// One scene per kind of work, in the session's room: forge, star map, firing range, flight simulator, photo set, launch pad.
// Read before studio.js: nothing is called at load time,
// everything happens in the module's functions (frame of a room, D: fixed scenery, V: what moves, as in salles.js).
// The scene plays on the round platform of the room (plateau(s, x, z, r) in salles.js). Its frame S: middle of the platform, on top, z towards
// us. It comes out of it and goes back in: what is below the floor is not seen.
'use strict';

(() => {
const HAUT = .212;                                   // top of the platform
const TEINTES_G = { compile: 0xff9a3c, simule: 0x4fc3ff, essais: 0x5fe08a, jeu: 0xa58bff, images: 0xffe2b0, envoi: 0xffc83c };
const FACE = { compile: .5, simule: .5, essais: .42, jeu: .02, images: .40, envoi: .5 };   // where the scene faces: the camera is at .5
const PARAIT = 1.6, RENTRE = 1.2;                    // seconds to set up, to put away
const ETATS_G = Object.create(null);                 // per session: what is playing there
const TAU = Math.PI*2, FIN = { fin: 1 };
const grand = (M, k) => { const m = M.slice(); for (let i = 0; i < 9; i++) m[i] *= k; return m; };
const lie = (v, but, k) => { for (let i = 0; i < 3; i++) v[i] += (but[i]-v[i])*k; };
const rejoint = (v, but, vite, dt) => { const a = but[0]-v[0], b = but[1]-v[1], c = but[2]-v[2], d = Math.hypot(a, b, c), q = Math.min(1, vite*dt/(d || 1), 7*dt); v[0] += a*q; v[1] += b*q; v[2] += c*q; return d; };
const lisse = (a, b, v) => doux(a, b, v);

// ───────────────────────── Shared by several scenes ─────────────────────────
const segment = (M, a, b, r, hex) => V.membre(M, a, b, r, hex);
// A robot arm placed at (x, z), reaching its claw to c (frame S); q: 0 retracted into the platform, 1 out
function bras(S, x, z, c, hex, q, outil) {
  if (q < .02) return; const B = TR(S, x, -2.1*(1-q), z), a = [0, .72, 0], [e, f] = coude(a, [c[0]-x, c[1], c[2]-z], .66, [0, 1, 0]), n = 0x344052;
  V.cyl(B, 0, 0, 0, .19, .13, .03, n); V.cyl(B, 0, .13, 0, .135, .50, .03, hex, { tp: .18 }); V.boule(B, 0, .72, 0, .13, n); segment(B, a, e, .098, hex); V.boule(B, e[0], e[1], e[2], .115, n); segment(B, e, f, .074, hex); V.boule(B, f[0], f[1], f[2], .075, n);
  if (outil) { V.cyl(B, f[0], f[1]-.15, f[2], .026, .12, .008, 0xdfe6ec); V.boule(B, f[0], f[1]-.15, f[2], .026, 0xbfe6ff, .9); } else for (const k of [-1, 1]) V.boite(B, f[0]+k*.045, f[1]-.13, f[2], .026, .11, .05, .008, 0xdfe6ec);
}
// The small fighter, piece by piece, in assembly order: place, size, rounding, colour (0: the session's), angle. Nose towards x
const CHASSEUR = [[0, 0, 0, .70, .20, .30, .09, 0xe8edf2], [-.40, .01, 0, .34, .26, .42, .11, 0x8fa0b2], [.46, -.01, 0, .46, .15, .22, .07, 0xe8edf2], [-.16, -.02, .44, .46, .06, .58, .028, 0, -.34], [-.16, -.02, -.44, .46, .06, .58, .028, 0, .34], [-.60, .03, .15, .24, .18, .18, .08, 0x46566a], [-.60, .03, -.15, .24, .18, .18, .08, 0x46566a], [.20, .115, 0, .36, .15, .19, .07, 0x3f9fe0],
  [.74, -.01, 0, .20, .10, .14, .05, 0], [.02, -.03, .70, .64, .08, .08, .038, 0xf0b93a], [.02, -.03, -.70, .64, .08, .08, .038, 0xf0b93a], [-.46, .22, .15, .28, .28, .045, .02, 0], [-.46, .22, -.15, .28, .28, .045, .02, 0], [-.06, .11, 0, .30, .03, .20, .012, 0xf0b93a]];
const NB = CHASSEUR.length, K_CH = 1.34;
const piece = (m, i, A, x, y, z) => { const p = CHASSEUR[i], q = TR(m, x, y, z); V.s.met(p[8] ? RY(q, p[8]) : q, p[3]/2, p[4]/2, p[5]/2, p[6], p[7] || A, i === 7 ? .30 : 0); };
const chasseur = (m, n, A) => { for (let i = 0; i < n; i++) piece(m, i, A, CHASSEUR[i][0], CHASSEUR[i][1], CHASSEUR[i][2]); };
// The delivery shuttle, nose towards x; o: hold open (1) or closed (0); j: legs out
function navetteLivre(m, A, o, j) {
  const b = 0xf0f3f6, g = 0x55677d; V.boite(m, -.06, .06, 0, 1.16, .12, .60, .05, g, FIN); V.boite(m, .52, .08, 0, .52, .38, .56, .17, b, FIN); V.boite(m, .80, .10, 0, .28, .24, .40, .11, b, FIN); V.boite(m, .60, .28, 0, .36, .19, .42, .08, 0x1d3a5c, { fin: 1, e: .12 }); V.boite(m, -.58, .08, 0, .20, .40, .60, .07, g, FIN);
  for (const k of [-1, 1]) { V.boite(m, -.14, .12, k*.285, .82, .27, .06, .025, b); V.boite(m, -.14, .20, k*.318, .80, .09, .016, .006, A); { const c = RX(TR(m, -.14, .40, k*.30), k*2.0*o); V.b.met(TR(c, 0, .012, -k*.148), .41, .018, .15, .012, k < 0 ? b : 0xe3e8ed); V.b.met(TR(c, 0, .032, -k*.148), .36, .006, .035, .004, A); }
    V.boite(m, -.12, .14, k*.50, .46, .06, .40, .02, A, { ry: -k*.22 }); V.boite(m, -.18, .05, k*.72, .56, .24, .22, .10, b, FIN); V.boite(m, .06, .09, k*.72, .14, .16, .16, .06, 0x2b3645, FIN); V.boite(m, -.62, .46, k*.20, .26, .26, .05, .02, A); V.cyl(m, -.69, .19, k*.16, .085, .10, .02, 0x2b3645, { rz: Math.PI/2 });
    if (j > .05) for (const x of [-.42, .46]) { V.membre(m, [x, .10, k*.20], [x*1.12, .10-.22*j, k*.30], .026, 0x8fa0b2); V.cyl(m, x*1.12, .075-.22*j, k*.30, .06, .025, .008, 0x344052); } }
}
// A departure into space: lift off, turn to open space, dash. P: from where; r0: which way it faced; u: seconds since departure
const DEPART = 5.6, CAP = .5;
function envol(P, r0, u) {
  const r = r0+angle(r0, CAP)*lisse(.7, 2.5, u), q = .60*lisse(1.7, 3.0, u), v = Math.max(0, u-2.1), d = 3.0*v*v+.55*v*v*v, h = 1.75*lisse(0, 2.5, u), c = Math.cos(q);
  const m = RX(RZ(RY(TR(ID, P[0]+Math.cos(r)*c*d, P[1]+h+Math.sin(q)*d+.03*Math.sin(u*5)*lisse(.2, 1, u), P[2]-Math.sin(r)*c*d), r), q), .22*Math.sin(u*1.9)*lisse(.3, 1.4, u)); return grand(m, (1-.45*lisse(2.8, 4.9, u))*(1-lisse(5.0, 5.35, u)));
}
// The flames behind (or below, while going straight up), then the flash of the jump
function feux(m, u, x, y, z, k = 1) {
  const f = lisse(1.9, 2.8, u), n = f > .5 ? 7 : 3; for (const a of [-1, 1]) for (let i = 0; i < n; i++) halo(pt(m, x-(.10+i*.20*(1+f))*f, y-(.10+i*.13)*(1-f), a*z), (.42-.035*i)*k, i ? 0x4f9dff : 0xd8efff, (1-i/n)*.75*lisse(0, .4, u)*(1-lisse(5.0, 5.3, u)));
  if (f > .05) halo(pt(m, x-.5, y, 0), 1.7*k, 0x4a90ff, .34*f*(1-lisse(5.0, 5.3, u))); const s = lisse(4.9, 5.15, u)*(1-lisse(5.2, DEPART, u)); if (s > .01) halo([m[9], m[10], m[11]], 3.2*s, 0xcfe8ff, .95*s);
}

// ───────────────────────── The six scenes ─────────────────────────
// neuf(st, e): what it remembers · pas(st, e, dt): time passes (dt zero when the computation is stopped) · dessine(st, e, S, k, t, A): k = 0 put away, 1 set up
// adieu(st, e, dt): optional, what still plays before putting away; returns true when done
const SCENES = {};

// The forge: two arms assemble a fighter; as many pieces placed as there is progress, else one after the other
const PRISE = [-.56, .20, .52], VAISSEAU = .86, POSE_P = 2.8;
const sens = st => .62+.42*Math.sin(st.t*.23);
const lieuPiece = (st, i, p = CHASSEUR[i]) => pt(RY(TR(ID, 0, VAISSEAU, 0), sens(st)), p[0]*K_CH, p[1]*K_CH, p[2]*K_CH);
const poses = f => Math.min(NB, 3+Math.floor(f*(NB-3)+.02));   // three pieces from the start: a ship is already recognisable
const avance = e => { const w = e && travailDe(e); return w ? w.fraction : null; };
SCENES.compile = {
  neuf(st, e, direct) { const f = avance(e), n = f === null ? 0 : poses(f); return { n, p: direct ? POSE_P : 0, vol: -1, a: [-.4, 1.4, -.15], b: [.4, 1.4, -.15], c: 3, f, soude: 0, q: [0, 1, 0] }; },
  pas(st, e, dt) {
    const d = st.d, f = avance(e); if (f !== null) d.f = f; const but = f === null ? NB : poses(f);
    if (d.vol >= 0) { if ((d.vol += dt) > DEPART) { d.vol = -2; d.p = 0; } } else if (d.vol === -2) { if ((d.p += dt) > 1.5 && (f === null || but < NB)) { d.vol = -1; d.n = f === null ? 0 : but; d.p = 0; } }
    else if (d.n >= NB) { if ((d.p += dt) > 2.2) this.part(st); }
    else { if (but < d.n) d.n = but; const retard = but-d.n; d.p += dt*(f !== null && retard > 1 ? 2 : 1); if (d.p > POSE_P+(f === null ? 3.2 : retard > 0 ? 1.3 : 1e9)) { d.n++; d.p = 0; } }
    // where the arms go
    const vole = d.vol >= 0 || d.vol === -2 || d.n >= NB; let A = [-.40, 1.42, -.15], B = [.40, 1.42, -.15]; d.soude = 0;
    if (!vole) { const D1 = lieuPiece(st, d.n), p = d.p;
      if (p < .8) A = [PRISE[0], PRISE[1]+.16, PRISE[2]]; else if (p < POSE_P) A = this.tenue(st, D1); else A = [D1[0]*.8-.12, D1[1]+.42+.05*Math.sin(st.t*1.3), D1[2]*.7-.10];
      if (p > POSE_P-.2) { const w = (p-POSE_P)/3.4, j = w < 1 || d.n < 2 ? d.n : (d.n*7+Math.floor(w)*5) % (d.n+1), Q = lieuPiece(st, j), u = p*1.7; d.q = [Q[0]*.86+.09*Math.sin(u), Q[1]+CHASSEUR[j][4]*.55, Q[2]*.86+.07*Math.cos(u*.8)]; B = [d.q[0], d.q[1]+.15, d.q[2]]; if ((p*.31) % 1 < .74 && st.a > .4 && Math.hypot(d.b[0]-B[0], d.b[1]-B[1], d.b[2]-B[2]) < .12) d.soude = 1; } }
    rejoint(d.a, A, 1.9, dt); rejoint(d.b, B, 1.7, dt);
    if (d.soude && st.k > .9) { const q = pt(st.S, d.q[0], d.q[1], d.q[2]); grains.flux('etincelle', q[0], q[1], q[2], 62, dt, 1.05); if (st.al() < dt*2) grains.jet('vapeur', q[0], q[1], q[2], 1, .7); }
    if (d.vol >= 0) souffle(st, d.vol, dt);
  },
  tenue(st, D1) { const u = lisse(.9, 2.3, st.d.p); return [mel(PRISE[0], D1[0], u), mel(PRISE[1]+.16, D1[1]+.16, u)+.42*Math.sin(Math.PI*u)+.12*(1-lisse(2.2, POSE_P, st.d.p))*u, mel(PRISE[2], D1[2], u)]; },
  part(st) { const d = st.d; d.vol = 0; d.P = pt(st.S, 0, VAISSEAU, 0); d.r = FACE.compile+sens(st); },
  adieu(st, e, dt) { const d = st.d; if (d.vol < 0 && d.vol !== -2 && d.f !== null && d.f >= .9) { d.n = NB; this.part(st); } this.pas(st, e, dt); return d.vol === -2 || d.vol < 0; },
  dessine(st, e, S, k, t, A) {
    const d = st.d, q = lisse(.1, 1, k), F = grand(RY(TR(S, 0, VAISSEAU-1.5*(1-q), 0), sens(st)), K_CH), vole = d.vol >= 0;
    bras(S, -.66, -.46, d.a, 0xffa81c, lisse(0, .8, k), 0); bras(S, .66, -.46, d.b, 0xffa81c, lisse(.15, .95, k), 1);
    V.cyl(S, 0, -1.4*(1-q), 0, .30, .05, .02, 0x46566a); V.cyl(S, 0, .05-1.4*(1-q), 0, .06, vole || d.vol === -2 ? .20 : VAISSEAU-.18, .02, 0x8fa0b2); V.cyl(S, PRISE[0], -.004, PRISE[2], .24, .022, .008, 0x5ad0ff, { e: .75*q });
    if (vole) { const m = envol(d.P, d.r, d.vol); chasseur(grand(m, K_CH), NB, A); feux(m, d.vol, -.86, .03, .18, .9); }
    else if (d.vol !== -2) { chasseur(F, d.n, A); if (d.n >= NB) { const f = lisse(.4, 2, d.p); for (const a of [-1, 1]) halo(pt(F, -.76, .03, a*.15), .42, 0x7fc4ff, .8*f); }
      else if (d.p < POSE_P) { const n = lisse(0, .7, d.p), D1 = lieuPiece(st, d.n), c = d.p < .8 ? [PRISE[0], PRISE[1], PRISE[2]] : this.tenue(st, D1); if (d.p >= .8) c[1] -= .16; piece(grand(RY(TR(S, c[0], c[1]-.3*(1-n), c[2]), sens(st)), K_CH*Math.max(.05, n)*q), d.n, A, 0, 0, 0); halo(pt(S, PRISE[0], .15, PRISE[2]), .55, 0x5ad0ff, .5*(1-lisse(.8, 1.5, d.p))*q); } else { const p = CHASSEUR[d.n]; piece(F, d.n, A, p[0], p[1], p[2]); }
      if (d.soude && q > .95) { const w = pt(S, d.q[0], d.q[1], d.q[2]), f = .8+.2*Math.sin(t*13); halo(w, .62, 0x6fbcff, .55*f); halo(w, .20, 0xffffff, f); lumiere(w[0], w[2], 1.7, 0x9fd4ff, .45*f); } }
  }
};

// The star map: systems, their routes, convoys; the same for a session from the first day to the last
const FACTIONS = [0x4fa8ff, 0xffc84a, 0xff6a5a, 0x5fe08a, 0xb98aff];
SCENES.simule = {
  neuf(st) {
    const r = alea(empreinte(st.id)^0x51), N = []; for (let essai = 0; N.length < 16 && essai < 400; essai++) { const a = r()*TAU, d = .28+1.12*Math.sqrt(r()), p = [Math.sin(a)*d, (r()-.5)*.5*(1.1-d*.5), Math.cos(a)*d]; if (N.every(q => Math.hypot(q.p[0]-p[0], q.p[2]-p[2]) > .36)) N.push({ p, r: .042+r()*.034, c: FACTIONS[Math.floor(((a+.6)%TAU)/TAU*5)], v: [] }); }
    N.unshift({ p: [0, 0, 0], r: .105, c: 0xffe2a0, v: [] }); const R = [], lien = (i, j) => { if (i === j || N[i].v.includes(j)) return; N[i].v.push(j); N[j].v.push(i); const a = N[i].p, b = N[j].p, x = b[0]-a[0], y = b[1]-a[1], z = b[2]-a[2], L = Math.hypot(x, y, z), h = Math.hypot(x, z); R.push({ m: RX(RY(TR(ID, (a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2), Math.atan2(x, z)), -Math.atan2(y, h)), L: L/2 }); };
    N.forEach((n, i) => { const o = N.map((q, j) => [Math.hypot(q.p[0]-n.p[0], q.p[2]-n.p[2]), j]).sort((a, b) => a[0]-b[0]); lien(i, o[1][1]); lien(i, o[2][1]); });
    const C = Array.from({ length: 11 }, (_, i) => { const a = i % N.length; return { a, b: N[a].v[0], u: r(), v: .16+r()*.16, c: i%3 ? 0xffffff : 0xffd98a }; }); return { N, R, C, al: r, pulse: 0, qui: 1 };
  },
  pas(st, e, dt) { const d = st.d; for (const c of d.C) { const p = d.N[c.a].p, q = d.N[c.b].p; c.u += dt*c.v/Math.hypot(q[0]-p[0], q[1]-p[1], q[2]-p[2]); if (c.u >= 1) { const v = d.N[c.b].v, i = Math.floor(d.al()*v.length), n = v[i] === c.a ? v[(i+1) % v.length] : v[i]; c.a = c.b; c.b = n; c.u = 0; } } if ((d.pulse += dt/2.6) > 1.5) { d.pulse = 0; d.qui = 1+Math.floor(d.al()*(d.N.length-1)); } },
  dessine(st, e, S, k, t, A) {
    const d = st.d, fixe = 1-st.a, q = lisse(.35, 1, k), y = 1.62, froid = fixe > .5 ? 0xff9d3c : 0x4fc3ff;
    V.cyl(S, 0, -.3*(1-lisse(0, .5, k)), 0, .44, .10, .03, 0x2b3747, { tp: .2 }); V.cyl(S, 0, .095-.3*(1-lisse(0, .5, k)), 0, .30, .02, .006, froid, { e: 1 }); for (const a of [.6, 2.7, 4.8]) V.boite(RY(S, a), 0, -.3*(1-lisse(0, .5, k)), .52, .16, .16, .20, .04, 0x46566a, { rx: .35 });
    if (q < .02) return; const I = RX(TR(S, 0, 1.06, 0), .15), K = .69*q, H = grand(RY(I, st.t*.11+3*(1-q)), K); H[3] *= 1.5; H[4] *= 1.5; H[5] *= 1.5;
    // the background of the map: a disc of night edged with light, where the stars stand out even over a light floor
    V.cyl(I, 0, -.20, 0, 1.03*q, .035, .012, froid, { e: 1 }); V.cyl(I, 0, -.192, 0, 1.00*q, .040, .010, 0x081530, { e: .55 }); for (const r of [.36, .68]) for (let i = 0; i < 14; i++) V.b.met(TR(RY(I, i*TAU/14+(r < .5 ? st.t*.1 : -st.t*.05)), 0, -.150, r*q), .10*r*q+.016, .003, .005, .002, 0x2c78b8, .9);
    for (let i = 0; i < 4; i++) halo(pt(S, 0, .24+i*.16, 0), .40+i*.16, froid, (.34-.05*i)*q); lumiere(S[9], S[11], 2.4, froid, .45*q);
    for (let i = 0; i < 24; i++) { const l = i%6 === 0; V.b.met(TR(RY(I, i*TAU/24-st.t*.06), 0, -.13, 1.015*q), l ? .030 : .065, l ? .030 : .006, .006, .003, l ? 0xffffff : froid, .95); }
    for (const r of d.R) V.b.met(mul(H, r.m), .010*K/.69, .010*K/.69, r.L*K, .004, fixe > .5 ? 0xc87a30 : 0x3fa4ee, .95);
    for (let i = 0; i < d.N.length; i++) { const n = d.N[i], w = pt(H, n.p[0], n.p[1], n.p[2]), b = 1+.10*Math.sin(st.t*1.6+i*2.1); V.boule(ID, w[0], w[1], w[2], n.r*b*(.4+.6*q), n.c, .95); halo(w, i ? .36 : .80, n.c, i ? .50*q : .70*q); if (i) { const y = -.15/(1.5*K)-n.p[1]; V.membre(H, n.p, [n.p[0], n.p[1]+y, n.p[2]], .004, 0x5a8fc0); } }
    if (d.pulse < 1) { const n = d.N[d.qui], w = TR(H, n.p[0], n.p[1], n.p[2]), R = .06+.42*d.pulse, a = 1-d.pulse; for (let i = 0; i < 14; i++) V.b.met(TR(RY(w, i*TAU/14), 0, 0, R), .04*a+.004, .008*a+.002, .008, .002, 0xffffff, 1); halo(pt(w, 0, 0, 0), .9*(.4+d.pulse), n.c, .8*a*q); }
    for (const c of d.C) { const a = d.N[c.a].p, b = d.N[c.b].p, L = Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]); for (let i = 0; i < 4; i++) { const u = c.u-i*.055/L; if (u < 0) break; const x = mel(a[0], b[0], u), z = mel(a[2], b[2], u), v = mel(a[1], b[1], u); const w = pt(H, x, v, z); V.boule(ID, w[0], w[1], w[2], .026-.005*i, i ? 0xffb050 : c.c, 1.2); if (!i) halo(w, .20, 0xffe0a0, .8*q); } }
  }
};

// The firing range: five targets rising, a turret hitting them; a failed test leaves its own red
const CIBLES = [[-.70, -.12, .86], [-.42, -.50, 1.42], [0, -.64, .92], [.42, -.50, 1.42], [.70, -.12, .86]];
const echecs = e => e.travaux.some(w => bloqueT(w) || [w.mesure, w.pourquoi, w.detail].some(x => { const m = /(\d[\d\s,]*)\s*(?:tests?\s+)?(?:fail|\u00e9chec)/i.exec(x || ''); return m && parseInt(m[1].replace(/[\s,]/g, ''), 10) > 0; }));
SCENES.essais = {
  neuf(st, e, direct) { return { C: CIBLES.map((_, i) => ({ h: direct ? 1 : 0, but: 1, vert: 0, rouge: 0, a: .3*i })), qui: Math.floor(st.al()*5), ry: 0, rx: -.4, tir: -1, recul: 0, att: .5+st.al()*1.6 }; },
  pas(st, e, dt) {
    const d = st.d, rate = echecs(e) ? 1 : 0; d.C.forEach((c, i) => { const r = i === 2 && rate; c.rouge += ((r ? 1 : 0)-c.rouge)*Math.min(1, st.dt*3); if (r) { c.but = 1; c.vert = 0; c.h = Math.min(1, c.h+st.dt*2); return; } c.a -= dt; if (c.vert > 0) { c.vert += dt; if (c.vert > 1.7) c.but = 0; } if (!c.but && c.h <= 0) { if (c.vert) { c.vert = 0; c.a = .7+st.al()*1.6; } else if (c.a <= 0) c.but = 1; } c.h = borne(c.h+(c.but ? 2.4 : -2.0)*dt, 0, 1); });
    const c = d.C[d.qui], p = CIBLES[d.qui], ry = Math.atan2(p[0], p[1]-.46), rx = -Math.atan2(p[2]-.42, Math.hypot(p[0], p[1]-.46)); d.ry += borne(angle(d.ry, ry), -4*dt, 4*dt); d.rx += borne(rx-d.rx, -2.5*dt, 2.5*dt); d.recul = Math.max(0, d.recul-dt*5); d.att -= dt;
    if (d.tir >= 0) { if ((d.tir += dt/.20) >= 1) { d.tir = -1; c.vert = .001; const w = pt(st.S, p[0], p[2], p[1]+.06); grains.jet('etincelle', w[0], w[1], w[2], 22, 1, 0x7dffa8); d.att = .55; } }
    else if (c.vert || c.h < .98 || c.rouge > .1) { for (let i = 1; i <= 5; i++) { const j = (d.qui+i*2) % 5, o = d.C[j]; if (o.but && o.h > .5 && !o.vert && o.rouge < .1 && !(j === 2 && rate)) { d.qui = j; break; } } }
    else if (d.att < 0 && st.k > .95 && dt && Math.abs(angle(d.ry, ry)) < .04 && Math.abs(rx-d.rx) < .04) { d.tir = 0; d.recul = 1; }
  },
  dessine(st, e, S, k, t, A) {
    const d = st.d, q = lisse(0, .8, k), M = TR(S, 0, -.9*(1-q), .46), n = 0x344052; V.cyl(M, 0, 0, 0, .27, .09, .03, n); V.cyl(M, 0, .09, 0, .15, .16, .03, 0x8fa0b2); const Y = RY(TR(M, 0, .25, 0), d.ry), H = RX(TR(Y, 0, .17, 0), d.rx), b = -.10*d.recul; V.boite(Y, 0, 0, 0, .40, .16, .36, .06, 0xe8edf2, FIN);
    for (const a of [-1, 1]) V.boite(Y, a*.20, .06, 0, .09, .24, .24, .04, 0xf08a3c, FIN); V.boite(H, 0, -.09, .02, .26, .19, .32, .07, 0xe8edf2, FIN); for (const a of [-1, 1]) { V.membre(H, [a*.075, 0, .10+b], [a*.075, 0, .52+b], .036, n); V.boite(H, a*.075, -.045, .50+b, .09, .09, .10, .025, 0xf08a3c); } V.boule(H, 0, .10, .10, .035, 0x6fffa0, 1);
    if (d.recul > .3) halo(pt(H, 0, 0, .66), .75, 0xffd080, d.recul);
    if (d.tir >= 0) { const a = pt(H, 0, 0, .6), p = CIBLES[d.qui], c = pt(S, p[0], p[2], p[1]+.04), L = Math.hypot(c[0]-a[0], c[1]-a[1], c[2]-a[2]) || 1, u = d.tir, v = Math.min(1, u+.30); V.membre(ID, [mel(a[0], c[0], u), mel(a[1], c[1], u), mel(a[2], c[2], u)], [mel(a[0], c[0], v), mel(a[1], c[1], v), mel(a[2], c[2], v)], .026, 0xfff0a0); for (let i = 0; i < 3; i++) { const w = u+i*.13; if (w < 1) halo([mel(a[0], c[0], w), mel(a[1], c[1], w), mel(a[2], c[2], w)], .42, 0xffb040, .9); } }
    CIBLES.forEach(([x, z, y], i) => { const c = d.C[i], h = lisse(0, 1, c.h)*q, g = c.vert > 0 ? lisse(0, .12, c.vert) : 0; if (h < .02) return; const w = y*h; V.cyl(S, x, -.02, z, .10, .035, .01, n); V.cyl(S, x, 0, z, .028, w, .008, 0x8fa0b2);
      const m = RX(TR(S, x, w, z+.03), mel(-1.45, 0, lisse(.35, 1, c.h))+Math.PI/2+.30*Math.sin(c.vert*16)*Math.exp(-c.vert*4)*g), R = c.rouge, f = R > .5 ? 0xff3b30 : g > .5 ? 0x35d873 : 0xf4f7fa, o = R > .5 ? 0xffd2cc : g > .5 ? 0xd6ffe4 : 0x2f7fd0, em = R > .5 ? .75 : g > .5 ? .95 : .12; V.cyl(m, 0, -.03, 0, .27, .05, .02, 0x46566a); V.cyl(m, 0, .02, 0, .25, .025, .008, f, { e: em }); V.cyl(m, 0, .045, 0, .165, .012, .004, o, { e: em }); V.cyl(m, 0, .057, 0, .085, .012, .004, f, { e: em });
      if (g > .05) { const w1 = pt(S, x, w, z+.15), f1 = 1-lisse(.25, 1.5, c.vert); halo(w1, .60+.35*f1, 0x2fe878, .22+.33*f1); if (c.vert < 1.6) coche(TR(S, x, w+.42+.22*lisse(0, .4, c.vert), z), lisse(0, .25, c.vert)*(1-lisse(1.25, 1.6, c.vert)), 0x12c765, 0); lumiere(w1[0], w1[2], 1.4, 0x4dff90, .28*f1); }
      if (R > .05) { const w1 = pt(S, x, w, z+.15), p = .65+.35*Math.sin(t*2.4); halo(w1, 1.05, 0xff4030, .75*R*p); coche(TR(S, x, w+.50, z), R, 0xff5a48, 1); lumiere(w1[0], w1[2], 2.0, 0xff4030, .8*R*p); } });
  }
};
// ✓ or ✕ in the air, to be read from afar
function coche(m, k, hex, croix) { if (k < .03) return; const q = grand(m, k), b = (x, y, h, a) => V.b.met(RZ(TR(q, x, y, 0), a), .042, h, .03, .014, hex, .55); if (croix) { b(0, 0, .17, .785); b(0, 0, .17, -.785); } else { b(-.085, -.045, .085, .785); b(.055, .01, .15, -.62); } halo(pt(q, 0, 0, -.05), .55*k, hex, .30*k); }

// The flight simulator: a cabin on six jacks, a robot at the controls, space scrolling on its screens
const VERINS = [0, 1, 2, 3, 4, 5].map(i => { const a = Math.floor(i/2)*TAU/3+(i%2 ? .30 : -.30)+Math.PI/3, b = Math.floor((i+1)/2)*TAU/3+(i%2 ? -.22 : .22); return [Math.sin(a)*.62, Math.cos(a)*.62, Math.sin(b)*.38, Math.cos(b)*.38]; });
SCENES.jeu = {
  neuf(st) { const r = alea(empreinte(st.id)^0x77); return { E: Array.from({ length: 26 }, () => [r()*TAU, r(), .35+r()*.5, r()]), v: r()*30 }; },
  pas(st, e, dt) { const d = st.d; d.v += dt; if (st.k > .9 && st.al() < dt*.8) { const v = VERINS[Math.floor(st.al()*6)], w = pt(st.S, v[0], .10, v[1]); grains.jet('vapeur', w[0], w[1], w[2], 3, .5); } },
  dessine(st, e, S, k, t, A) {
    const d = st.d, q = lisse(0, 1, k), u = d.v, mo = lisse(.7, 1, k), rz = (.21*Math.sin(u*.9)+.10*Math.sin(u*2.1+1))*mo, rx = (.13*Math.sin(u*.7+2)+.06*Math.sin(u*1.7))*mo, ry = .16*Math.sin(u*.55)*mo, h = mel(-1.15, .66+.09*Math.sin(u*1.3)*mo, q), C = RZ(RX(RY(TR(S, 0, h, .06), ry), rx), rz), n = 0x2b3747;
    V.cyl(S, 0, 0, 0, .74, .035, .012, 0x46566a); // the jacks, between the base and the cabin
    if (h > .1) { const C0 = RZ(RX(RY(TR(ID, 0, h, .06), ry), rx), rz); for (const v of VERINS) { const a = [v[0], .05, v[1]], b = pt(C0, v[2], 0, v[3]), m = [mel(a[0], b[0], .55), mel(a[1], b[1], .55), mel(a[2], b[2], .55)]; V.membre(S, a, m, .055, 0x55677d); V.membre(S, m, b, .032, 0xdfe6ec); V.boule(S, a[0], a[1], a[2], .07, n); } }
    V.boite(C, 0, 0, 0, .92, .08, .92, .03, n); V.boite(C, 0, .07, .10, .78, .30, .84, .13, A, FIN); V.boite(C, 0, .33, .16, .54, .07, .56, .03, 0x141d2a); for (const a of [-1, 1]) { V.boite(C, a*.35, .24, .16, .11, .22, .74, .05, 0xf0f3f6, FIN); V.boite(C, a*.405, .13, .16, .02, .07, .56, .008, 0xffc84a, { e: .5 }); } V.boite(C, 0, .24, .50, .60, .30, .14, .06, 0xf0f3f6, FIN);
    pilote(TR(C, 0, .33, .22), u, rz, A);
    // the screens: a large one in front, two around it
    const L = [[0, 0, 1.06], [-1, .72, .56], [1, -.72, .56]], hE = .66, on = .25+.75*mo; for (const [a, r, l] of L) { const m = RY(TR(C, a*.76, .74, -.40+Math.abs(a)*.20), a ? -a*.72 : 0), E = TR(m, 0, 0, .030); V.boite(m, 0, -hE/2-.04, -.01, l+.07, hE+.08, .07, .03, n); V.b.met(E, l/2, hE/2, .008, .004, 0x071126, .95); const D1 = l/2-.02, H1 = hE/2-.02;
      if (!a) { const x = -.17-rz*.9, y = .06+rx*.9; rondE(E, borne(x, -.32, .32), borne(y, -.13, .13), .004, .165, 0xd9763a, on); rondE(E, borne(x-.03, -.35, .29), borne(y+.035, -.095, .165), .008, .115, 0xf2a860, on); V.b.met(RZ(TR(E, borne(x, -.30, .30), borne(y, -.14, .14), .012), .35), .25, .012, .006, .003, 0xffe2b8, on); }
      for (let i = a ? (a < 0 ? 0 : 6) : 12; i < (a ? (a < 0 ? 6 : 12) : 26); i++) { const [g, f, v, z] = d.E[i], w = (f+u*v*.55) % 1, s = w*w; if (a) { const x = a*(-D1+2*D1*w), y = (z-.5)*2*H1*(.5+.5*w); V.b.met(TR(E, x, y, .010), .012+.055*w, .007, .004, .002, 0xffffff, on); } else { const x = Math.sin(g)*s*.85, y = Math.cos(g)*s*.85; if (Math.abs(x) > D1-.03 || Math.abs(y) > H1-.02) continue; V.b.met(RZ(TR(E, x, y, .014), Math.PI/2-g), .008+.055*s, .0065+.004*s, .004, .002, i%4 ? 0xffffff : 0x9fd8ff, on); } }
      if (!a) { const p = (u*.27) % 1, x = -.42+.84*p, y = .10*Math.sin(p*9)-.02, tir = (u*1.6) % 1, vise = p > .25 && p < .72; if (p < .80) { const m1 = RZ(TR(E, x, y, .020), .3*Math.cos(p*9)); V.b.met(m1, .055, .012, .006, .004, 0xff5a48, on*1.1); V.b.met(m1, .014, .032, .007, .004, 0xffb0a0, on*1.1); } if (vise) for (const b of [-1, 1]) { const X = mel(b*.44, x, tir), Y = mel(-.27, y, tir); V.b.met(RZ(TR(E, X, Y, .024), Math.atan2(y+.27, x-b*.44)), .05*(1-tir*.6), .009, .005, .002, 0x7dffb0, 1.2); } if (p > .72 && p < .92) { const f = (p-.72)/.20; rondE(E, .26, .02, .022, .05+.10*f, f < .5 ? 0xffd070 : 0xff8a30, 1.1*(1-f*.7)); halo(pt(E, .26, .02, .1), .5, 0xffa040, .8*(1-f)); }
        for (const [w1, h1] of [[.05, .004], [.004, .05]]) V.b.met(TR(E, x*.8, y*.8, .028), w1, h1, .003, .001, 0x7dffb0, on); }
      halo(pt(E, 0, 0, .25), .62+l*.35, 0x4f86ff, .26*on); }
    lumiere(S[9], S[11], 2.4, 0x7f8cff, .55*q); for (const a of [-1, 1]) { const b = .5+.5*Math.sin(t*2.6+a); V.boule(C, a*.30, .56, .50, .035, 0xff9a3c, .3+.7*b); halo(pt(C, a*.30, .56, .50), .40, 0xff9a3c, .55*b*q); }
  }
};
const rondE = (E, x, y, z, r, hex, on) => V.c.met(RX(TR(E, x, y, z), Math.PI/2), r, .004, r, .002, hex, on);
function pilote(m, u, rz, A) { // the robot at the controls, seen from behind
  const b = 0xe8edf2; V.s.met(TR(m, 0, .16, 0), .16, .18, .13, .10, b); V.s.met(TR(m, 0, .16, .115), .10, .11, .05, .04, A); const H = RZ(RY(TR(m, 0, .46, -.01), .35*Math.sin(u*1.1)), -rz*.8); V.s.met(H, .205, .150, .175, .115, b); V.s.met(TR(H, 0, 0, -.055), .172, .105, .135, .085, 0x121926); for (const k of [-1, 1]) { V.c.met(RZ(TR(H, k*.210, 0, 0), Math.PI/2), .06, .028, .06, .012, A); V.membre(m, [k*.17, .26, 0], [k*.20, .16, -.20], .042, b); V.boule(m, k*.20+rz*.1, .17, -.24, .055, 0x344052); }
  V.membre(H, [.08, .13, 0], [.11, .26, .02], .011, 0x6d7d90); V.boule(H, .11, .28, .02, .032, A, .6);
}

// The photo set: an unrolled backdrop, two spotlights, a turning ship, a flying camera and its flashes, far apart
const PERIODE = 5.2, FONDS_P = [0xe86f5a, 0x3fa8a0, 0x5b86d8, 0xe5b04a, 0x9a78d0];
SCENES.images = {
  neuf(st) { return { v: 1.2+empreinte(st.id)%7*.5, n: empreinte(st.id)%5, w: [0, 0, 0] }; },
  pas(st, e, dt) { const d = st.d, a = d.v; d.v += dt; if (Math.floor(d.v/PERIODE) > Math.floor(a/PERIODE)) { d.n++; d.vu = true; } },
  dessine(st, e, S, k, t, A) {
    const d = st.d, q = lisse(0, .7, k), z0 = lisse(.3, 1, k), p = d.v % PERIODE, f = d.vu ? Math.exp(-p*4.2)*lisse(0, .07, p) : 0, B = TR(S, 0, -1.7*(1-q), 0), fond = FONDS_P[d.n%5], avant = FONDS_P[(d.n+4)%5], nr = 0x2b3747;
    // the backdrop: a strip coming down from the roll and running under the ship; at each photo, another colour unrolls
    const u = d.vu ? lisse(1.6, 3.2, p) : 1, l = 1.52; for (const a of [-1, 1]) V.cyl(B, a*.80, 0, -.60, .030, 1.62, .01, 0x8fa0b2); V.c.met(RZ(TR(B, 0, 1.60, -.61), Math.PI/2), .062, .84, .062, .02, 0xdfe6ec); const h1 = 1.36*u; V.boite(B, 0, .22, -.62, l, 1.36, .02, .008, avant); V.boite(B, 0, .22+1.36-h1, -.602, l, h1, .02, .008, fond); { const c = u > .95 ? fond : avant; V.b.met(RX(TR(B, 0, .125, -.53), -.70), l/2, .15, .012, .006, c); V.boite(B, 0, .006, .02, l, .02, .94, .008, c); }
    // the spotlights
    for (const a of [-1, 1]) { const y = a < 0 ? 1.28 : 1.50, z = a < 0 ? -.05 : -.18, m = RX(RY(TR(B, a*.86, y, z), -a*.42), .22); V.membre(B, [a*.86, .02, z], [a*.86, y-.05, z], .022, 0x8fa0b2); for (let i = 0; i < 3; i++) V.membre(B, [a*.86, .16, z], [a*.86+Math.sin(i*2.09+.5)*.16, .01, z+Math.cos(i*2.09+.5)*.16], .014, 0x8fa0b2); V.boite(m, 0, -.21, -.07, .46, .42, .10, .03, nr); V.boite(m, 0, -.185, -.012, .40, .37, .02, .008, 0xfff3da, { e: .55*z0+.45*z0*f }); halo(pt(m, 0, 0, .14), .75+.4*f, 0xffe9c0, (.42+.5*f)*z0); }
    // the ship on its turntable
    V.cyl(B, 0, .04, -.05, .42, .07, .02, 0xf0f3f6); V.cyl(B, 0, .11, -.05, .37, .012, .004, nr); V.cyl(B, 0, .12, -.05, .03, .26, .008, 0xdfe6ec); const F = grand(RZ(RY(TR(B, 0, .56+.02*Math.sin(d.v*1.1), -.05), d.v*.55), .10), 1.02); fregate(F, A, 1); 
    // the flying camera goes back and forth in front; the flash comes from it
    { const w = .75*Math.sin(d.v*.42), M = RX(RY(TR(S, Math.sin(w)*.98, mel(.1, 1.16, z0)+.05*Math.sin(d.v*1.7), -.05+Math.cos(w)*.98), w+Math.PI), .42), Q = grand(M, Math.max(.05, z0)); V.boite(Q, 0, -.09, 0, .30, .19, .15, .05, nr, FIN); V.cyl(RX(TR(Q, 0, 0, .10), Math.PI/2), 0, -.05, 0, .075, .13, .015, 0x46566a); V.cyl(RX(TR(Q, 0, 0, .17), Math.PI/2), 0, -.01, 0, .055, .02, .005, 0x6fc4ff, { e: .7 }); V.boite(Q, 0, .10, .02, .16, .07, .08, .02, 0xffffff, { e: .3+.7*f }); for (const a of [-1, 1]) { V.membre(Q, [a*.12, .04, 0], [a*.27, .09, 0], .014, 0x8fa0b2); V.cyl(Q, a*.27, .10, 0, .115, .008, .003, 0xb9c6d3); V.boule(Q, a*.27, .09, 0, .028, A); } V.boule(Q, .10, .05, -.08, .02, 0xff5a48, 1);
      const o = pt(Q, 0, .14, .08); if (f > .02) { halo(o, 2.6*(.5+.5*f), 0xffffff, .95*f); halo(pt(S, 0, .7, -.1), 2.6, 0xfff6e6, .42*f); } lumiere(S[9], S[11], 2.6, 0xffe6bc, .45*z0); if (f > .03) lumiere(S[9], S[11], 4.2, 0xffffff, 1.5*f);
      // the print flying out of the camera
      if (d.vu && p > .5 && p < 3.6) { const v = lisse(.5, 3.4, p), g = lisse(.5, .9, p)*(1-lisse(3.1, 3.6, p)), m = grand(RZ(RX(RY(TR(ID, o[0], o[1]+.12+.75*v, o[2]), cam.az), -.55), .12*Math.sin(p*2.2)), g); V.boite(m, 0, -.19, 0, .36, .42, .018, .008, 0xffffff, { e: .35 }); V.boite(m, 0, -.10, .012, .30, .29, .01, .003, avant, { e: .3 }); const w1 = TR(m, 0, .045, .024); V.s.met(RZ(w1, .35), .10, .026, .010, .009, 0xf6f9fb, .6); V.s.met(RZ(TR(w1, -.04, -.01, .002), 1.2), .055, .018, .009, .008, A, .6); } }
  }
};
function fregate(m, A, k) { // the model of the photo set: a ship of the line, longer than the fighter
  const b = 0xeef2f5, g = 0x73849a; V.boite(m, .10, -.09, 0, .82, .18, .22, .08, b, FIN); V.boite(m, .56, -.07, 0, .30, .13, .15, .06, b, FIN); V.boite(m, -.38, -.13, 0, .34, .27, .34, .09, g, FIN); V.boite(m, -.04, .07, 0, .32, .11, .13, .04, b, FIN); V.boite(m, .02, .15, 0, .14, .07, .09, .025, 0x8fd8ff, { e: .5 }); V.boite(m, .18, -.03, 0, .34, .035, .232, .01, A);
  for (const a of [-1, 1]) { V.boite(m, -.18, -.05, a*.26, .46, .05, .30, .02, A, { ry: -a*.42 }); V.boite(m, -.26, -.08, a*.42, .52, .11, .10, .045, b, FIN); V.cyl(m, .18, .085, a*.06, .022, .15, .006, g, { rz: Math.PI/2 }); halo(pt(m, -.60, 0, a*.09), .22, 0x6fc4ff, .5*k); }
}

// The launch pad: a crate loaded into the hold, three lights, and the shuttle dashes into space. Played once, in full
const CHARGE = [1.4, 3.7], FERME = 4.6, FEU = 6.6, FIN_ENVOI = FEU+DEPART+.2, QUAI = [-.02, .74], NAV = .30, K_NAV = 1.02;
SCENES.envoi = {
  neuf() { return { u: 0, a: [-.3, .9, -.2], P: null }; },
  pas(st, e, dt) { // nothing holds it back: neither a stopped computation nor an idle session
    const d = st.d; dt = st.dt; d.u += dt; const u = d.u, w = lisse(CHARGE[0], CHARGE[1], u), c = this.caisse(u); rejoint(d.a, u < CHARGE[0]-.1 ? [QUAI[0], .52, QUAI[1]-.02] : u < CHARGE[1]+.1 ? [c[0], c[1]+.50, c[2]] : [-.45, .85, -.62], 2.6, dt);
    if (u > FERME && u < FEU+1.6 && !d.P || u > FEU && u < FEU+1.4) { const g = u < FEU ? .5 : 1.4; for (let i = 0; i < 2; i++) { const a = st.al()*TAU, x = Math.sin(a)*.55, z = Math.cos(a)*.42, p = pt(st.S, x, .05, z), v = pt(st.S, x*2.6, .3, z*2.6); if (st.al() < dt*34*g) grains.vers('vapeur', p[0], p[1], p[2], (v[0]-p[0])*g, .35, (v[2]-p[2])*g, 1, .2); } }
    if (u > FEU) { if (!d.P) { d.P = pt(st.S, 0, NAV, 0); d.r = FACE.envoi; } souffle(st, u-FEU, dt, 1); if (u > FIN_ENVOI) st.envoi = false; }
  },
  caisse(u) { const w = lisse(CHARGE[0], CHARGE[1], u); return [mel(QUAI[0], -.14, w), mel(.02, NAV+.14, w)+.62*Math.sin(Math.PI*Math.min(1, w*1.02))*(w < 1 ? 1 : 0), mel(QUAI[1], 0, w)]; },
  dessine(st, e, S, k, t, A) {
    const d = st.d, u = d.u, q = lisse(0, .9, k), y = -1.35*(1-q), v = u-FEU, haut = lisse(FERME-.7, FERME+.2, u);
    for (const a of [-1, 1]) for (let i = 0; i < 4; i++) { const on = u > FERME && ((u*1.3-i*.25) % 1+1) % 1 < .34; V.boite(S, a*.80, -.002, -.42+i*.26, .10, .022, .16, .006, 0xffc83c, { e: on ? 1.1 : .25*q }); if (on) halo(pt(S, a*.80, .06, -.42+i*.26), .34, 0xffc83c, .55); }
    V.cyl(S, 0, 0, 0, .66, .018, .006, 0xe5b53a, { mat: 12 }); V.cyl(S, 0, .018, 0, .54, .008, .003, 0x344052);
    bras(S, -.62, -.62, d.a, 0xffa81c, lisse(.1, .9, k)*(1-lisse(FEU-1.2, FEU-.2, u)), 0);
    { const c = this.caisse(u), g = u < CHARGE[1]+.1; if (g) { caisseEn(V, TR(S, c[0], c[1]+y, c[2]), 0xf0b93a, .96); if (u > CHARGE[0]-.3) V.membre(S, [d.a[0], d.a[1]-.10, d.a[2]], [c[0], c[1]+.36, c[2]], .014, 0xdfe6ec); } }
    const o = 1-lisse(CHARGE[1]+.1, FERME, u), dedans = u >= CHARGE[1]+.1; if (v < 0) { const M = grand(TR(S, 0, NAV+y, 0), K_NAV); navetteLivre(M, A, o, 1); if (dedans && o > .02) caisseEn(V, TR(M, -.14, .14, 0), 0xf0b93a, .9); if (haut > .05) for (const a of [-1, 1]) halo(pt(M, -.18, -.02, a*.72), .5, 0x6fc4ff, .75*haut); }
    else if (v < DEPART) { const m = grand(envol(d.P || pt(S, 0, NAV, 0), FACE.envoi, v), K_NAV); navetteLivre(m, A, 0, 1-lisse(.7, 1.6, v)); feux(m, v, v > 2.4 ? -.78 : -.18, .06, v > 2.4 ? .30 : .72, 1.15); lumiere(m[9], m[11], 2.8, 0x7fc0ff, .8*(1-lisse(3, 4.6, v))); }
    // the start light: three red lamps, then green
    { const M = TR(S, .70, y, -.66); V.membre(M, [0, 0, 0], [0, .92, 0], .030, 0x8fa0b2); V.boite(M, 0, .82, 0, .20, .58, .14, .05, 0x2b3747, FIN); for (let i = 0; i < 3; i++) { const on = v >= 0 ? 1 : u > FERME+i*.62, c = v >= 0 ? 0x5dff9a : 0xffa03c; V.boule(M, 0, 1.27-i*.17, .065, .062, on ? c : 0x3a4656, on ? 1.1 : 0); if (on) halo(pt(M, 0, 1.27-i*.17, .16), .48, c, .7*q); } }
    lumiere(S[9], S[11], 2.4, 0xffd070, .5*q);
  }
};
// The take-off steam, pushed all around the platform, then the trail
function souffle(st, u, dt, fort = 0) {
  const o = st.d.P; if (!o || u > 4.4) return; if (u < 1.7) { const n = (fort ? 60 : 40)*dt; for (let i = 0; i < 3; i++) if (st.al() < n/3) { const a = st.al()*TAU, v = 1.5+st.al()*1.1; grains.vers('vapeur', o[0]+Math.sin(a)*.3, HAUT+.08, o[2]+Math.cos(a)*.3, Math.sin(a)*v, .30, Math.cos(a)*v, 1, .12); } }
  else if (u > 2.0 && st.al() < dt*36) { const m = envol(o, st.d.r, u), p = pt(m, -.9, 0, 0); grains.met('braise', p[0], p[1], p[2], (st.al()-.5)*.4, (st.al()-.5)*.4, (st.al()-.5)*.4, 0x7fc4ff, .075, 1.1); }
}

// ───────────────────────── Who plays what, and when ─────────────────────────
// A kind must hold a moment before its scene is set up, and a scene set up stays a little: nothing jerks. The send goes first.
const OSE = 1.2, CHANGE = 4, RANGE = 2.5, RESTE = 7;
const travaille = e => e && (e.etat === 'travail' || e.etat === 'calcul');
const voulu = (st, e) => st.envoi ? 'envoi' : travaille(e) && e.genre && e.genre !== 'envoi' ? e.genre : '';
const nouveau = id => ({ id, g: '', k: 0, t: 0, a: 1, vu: 0, dt: 0, veut: '', depuis: 0, part: false, envoi: false, d: null, S: ID, al: alea(empreinte(id)) });
function place(st, s) { const c = s.scene; if (c && st.g) st.S = RY(TR(ID, s.x+c.x, HAUT, s.z+c.z), FACE[st.g] ?? .5); }
function entre(st, s, e, g, direct) { st.g = g; st.t = 0; st.vu = 0; st.part = false; st.k = direct ? 1 : 0; place(st, s); st.d = SCENES[g].neuf(st, e, direct); }
const arrete = e => { const w = travailDe(e); return bloqueT(w); };

MODULES.push({
  nom: 'genres de travail', etats: ETATS_G,
  batis() {
    for (const s of PLAN.salles) { const c = s.scene; if (s.genre !== 'session' || !c) continue; const M = repere(s); if (!c.deja) { D.cyl(M, c.x, 0, c.z, c.r, .16, .03, 0x4a5a6d); D.cyl(M, c.x, .16, c.z, c.r*.905, .05, .02, 0x5f6f84); D.cyl(M, c.x, .21, c.z, c.r*.60, .004, .001, 0x6d7d92); D.cyl(M, c.x, .214, c.z, c.r*.55, .003, .001, 0x5f6f84); }
      const st = ETATS_G[s.id]; s.prise = st ? lisse(0, .5, st.k) : 0; if (st) place(st, s); }
  },
  recu(avant, apres, direct) {
    for (const id in ETATS_G) if (!apres.par.has(id)) delete ETATS_G[id];
    for (const e of apres.sessions) { const s = salle(e.id); if (!s || !s.scene) continue; const a = avant && avant.par.get(e.id), arrive = e.genre === 'envoi' && !(a && a.genre === 'envoi') && !dort(); let st = ETATS_G[e.id]; if (!st) { if (!e.genre) continue; st = ETATS_G[e.id] = nouveau(e.id); }
      if (direct) { st.envoi = false; const g = voulu(st, e); if (g !== st.g) { st.g = ''; st.k = 0; if (g) entre(st, s, e, g, true); } else if (g) { st.k = 1; st.part = false; } st.veut = g; st.depuis = 99; s.prise = st.k; }   // nobody was watching: the scene is already there, or gone
      if (arrive) st.envoi = true; }
  },
  pas(dt) {
    for (const s of PLAN.salles) { if (!s.scene) continue; const st = ETATS_G[s.id], e = sess(s.id); if (!st || !e) continue;
      const g = voulu(st, e); if (g !== st.veut) { st.veut = g; st.depuis = 0; } else st.depuis += dt;
      if (!st.g) { if (g && st.depuis >= (g === 'envoi' ? 0 : OSE)) entre(st, s, e, g, false); else continue; }
      const sc = SCENES[st.g], envoi = st.g === 'envoi'; st.dt = dt; st.vu += dt; st.a += ((!envoi && arrete(e) ? 0 : 1)-st.a)*(1-Math.exp(-dt*2)); if (st.a < .01) st.a = 0; const d = dt*st.a*(envoi ? 1 : 1-.5*pcDoux); st.t += d;
      if (g === st.g) st.part = st.part && envoi; else if (g === 'envoi' || envoi || st.depuis > (g ? CHANGE : RANGE) && st.vu > (g ? RESTE : 0)) st.part = true;
      if (!st.part) { st.k = Math.min(1, st.k+dt/PARAIT); sc.pas?.(st, e, d); } else if (g !== 'envoi' && sc.adieu && st.k > .9 && !sc.adieu(st, e, dt)) { /* it finishes what it started */ } else { st.k -= dt/RENTRE; if (st.k <= 0) { st.k = 0; st.g = ''; st.d = null; st.part = false; } }
      s.prise = lisse(0, .5, st.k); }
  },
  dessine(t) {
    for (const s of PLAN.salles) { const c = s.scene; if (!c) continue; const st = ETATS_G[s.id], x = s.x+c.x, z = s.z+c.z, joue = st && st.g; if (!joue) { if (s.vif > .05 && enVue([x, 1, z], 3)) V.cyl(ID, x, .125, z, c.r+.008, .02, .006, s.accent, { e: .30*s.vif }); continue; }
      const vole = st.d.P || st.d.vol >= 0; if (!vole && !enVue([x, 1.2, z], 3.2)) continue; const e = sess(s.id), k = st.k, q = lisse(0, .5, k), gele = 1-st.a, h = gele > .5 ? 0xff8a24 : TEINTES_G[st.g] || 0xffffff, b = gele > .5 ? .65+.35*Math.sin(t*2.4) : 1;
      V.cyl(ID, x, .125, z, c.r+.010, .035, .010, h, { e: q*b }); V.cyl(ID, x, .20, z, c.r*.90, HAUT-.20, .004, 0x3b485a); for (let i = 0; i < 8; i++) { const a = i*TAU/8+.4; halo([x+Math.sin(a)*(c.r+.05), .16, z+Math.cos(a)*(c.r+.05)], .50, h, .20*q*b); } lumiere(x, z, c.r+1.1, h, .28*q*b); taches.push([x, z, .034, .5]);
      SCENES[st.g].dessine(st, e, st.S, k, t, s.accent); }
  }
});
})();
