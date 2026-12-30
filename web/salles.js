// The sessions' rooms: eight layouts, each with the dev's seat, six robot stations, zero to four compute cabinets, a
// board, a spot for the visitor and clear paths. Read before studio.js, which provides the tools (D: still scenery, V: what moves).
// Room frame: x to the right (0 to l), z towards us (0 to PROF). At the top (s.haut) the door is in front, at the bottom it is at the back.
'use strict';

// The scenes that follow the computer's use: each module is stored here (machines.js, genres.js, ambiances.js, moments.js), and studio.js calls them.
const MODULES = [];

// ───────────────────────── What lives in the rooms ─────────────────────────
// Each small living thing is a function (t, vif, e) called on every frame; vif = 0 room asleep, 1 hard at work.
const vies = [];
const vit = (s, f) => vies.push({ s, f });
function dessineVies(t, dt) {
  for (const s of PLAN.salles) { const e = sess(s.id), but = !e ? 1 : (e.etat === 'travail' ? 1 : e.etat === 'calcul' ? .7 : e.etat === 'attend' ? .3 : 0)*(1-.5*pcDoux); s.vif = s.vif === undefined || !dt ? but : s.vif+(but-s.vif)*(1-Math.exp(-dt*2.5)); }
  for (const v of vies) v.f(t, v.s.vif, sess(v.s.id));
}
const bloc = (s, x0, z0, x1, z1, m) => obstacle(s.x+x0, s.z+z0, s.x+x1, s.z+z1, m);
function blocRond(s, x, z, r, m = MARGE) { const X = s.x+x, Z = s.z+z, R = r+m; for (let j = 0; j < G.h; j++) for (let i = 0; i < G.l; i++) if (Math.hypot(G.x+(i+.5)*G.c-X, G.z+(j+.5)*G.c-Z) < R) bloque[j*G.l+i] = 1; }
const ici = (s, x, y, z) => [s.x+x, y, s.z+z];

function fumee(s, x, y, z) { const p = ici(s, x, y, z); vit(s, (t, vif) => { if (vif < .2) return; for (let i = 0; i < 2; i++) { const c = (t*.38+i*.5+x) % 1; halo([p[0]+Math.sin(t*1.7+i*3+x)*.035, p[1]+c*.36, p[2]], .06+c*.09, 0xcfd8e4, .26*vif*(1-c)*Math.min(1, c*5)); } }); }
function tasseChaude(s, M, x, y, z, hex) { tasse(M, x, y, z, hex); D.cyl(M, x, y+.095, z, .04, .008, .002, 0x4a2c1a); fumee(s, x, y+.12, z); }
// A plant with a few leaves that move a little
function planteVive(s, M, x, z, k = 1, genre = 0) {
  plante(M, x, z, k, genre); const n = genre === 2 ? 3 : 5, b = TR(M, x, (genre === 2 ? .92 : .33)*k, z), g = x*7+z*3;
  vit(s, t => { for (let i = 0; i < n; i++) { const a = i*2.4+1.1, q = Math.sin(t*(.8+i*.13)+i*2+g)*.07; if (genre === 2) V.s.met(TR(b, Math.sin(a)*.2*k+q*.5, (.18+i*.07)*k, Math.cos(a)*.2*k), .12*k, .11*k, .12*k, .11*k, [COUL.vert3, COUL.vert, COUL.vert3][i]); else { const m = RX(RY(b, a), .34+i*.09+q); V.s.met(TR(m, 0, .36*k, 0), (genre === 1 ? .05 : .07)*k, .32*k, .016, .016, [COUL.vert3, COUL.vert, COUL.vert2][i%3], 0, .3); } } });
  bloc(s, x-.2*k, z-.2*k, x+.2*k, z+.2*k);
}
function lampadaire(s, M, x, z, hex, arc = 0) { // floor standing, lit while working
  D.cyl(M, x, 0, z, .17, .03, .01, 0x3d4a5b); D.membre(M, [x, .03, z], [x, arc ? 1.74 : 1.42, z], .017, 0x8fa0b2); if (arc) { D.membre(M, [x, 1.74, z], [x+arc*.5, 1.93, z], .017, 0x8fa0b2); D.membre(M, [x+arc*.5, 1.93, z], [x+arc, 1.62, z], .017, 0x8fa0b2); }
  const y = arc ? 1.42 : 1.36; D.cyl(M, x+arc, y, z, .19, .2, .02, hex, { tp: .3 }); const m = TR(M, x+arc, y-.012, z), p = pt(m, 0, -.05, 0); vit(s, (t, vif) => { V.cyl(m, 0, 0, 0, .165, .02, .006, vif > .05 ? 0xffe2ae : 0x8a7f6c, { e: vif*.95 }); if (vif > .05) halo(p, 1.25, 0xffc987, .30*vif); }); bloc(s, x-.12, z-.12, x+.12, z+.12);
}
function guirlande(s, M, x0, x1, y, z) { const n = Math.max(4, Math.round((x1-x0)/.42)), P = []; for (let i = 0; i <= n; i++) P.push([mel(x0, x1, i/n), y-.10*Math.sin(Math.PI*((i/n*2) % 1)), z]); for (let i = 0; i < n; i++) D.membre(M, P[i], P[i+1], .007, 0x2b3747); const C = [0xffd27a, 0xff9a6a, 0x8fe0c0, 0x9fc8ff], Q = P.map(p => TR(M, p[0], p[1]-.04, p[2])); vit(s, (t, vif) => Q.forEach((m, i) => { const k = vif*(.75+.25*Math.sin(t*1.3+i*2)); V.boule(m, 0, 0, 0, .035, vif > .05 ? C[i%4] : 0x5a6474, k); if (k > .3 && i%2) halo([m[9], m[10], m[11]], .28, C[i%4], .26*k); })); }
function neon(s, m, hex, g) { // sign on the left wall: code, a lightning bolt or a star
  const F = [[[-.30, .0, .24, -.7], [-.30, .15, .24, .7], [0, .075, .40, -.28], [.30, .0, .24, .7], [.30, .15, .24, -.7]], [[.04, .22, .30, -.35], [0, .08, .24, 1.15], [-.04, -.06, .30, -.35]], [0, 1, 2, 3, 4].map(i => [Math.sin(i*1.2566)*.13, .08+Math.cos(i*1.2566)*.13, .25, -i*1.2566])][g%3].map(([x, y, h, a]) => [RZ(TR(m, x, y, .03), a), h/2]); D.boite(m, 0, -.24, 0, .86, .64, .03, .02, 0x232c3a); const p = pt(m, 0, .08, .25);
  vit(s, (t, vif) => { const k = vif*(Math.sin(t*37)*Math.sin(t*.7+g) > .97 ? .5 : 1); for (const [q, h] of F) V.b.met(q, .021, h, .016, .012, vif > .05 ? hex : 0x55606f, k*.95); if (k > .1) halo(p, .85, hex, .26*k); });
}
// The studio cat: lying down, it breathes, swishes its tail and raises its head now and then
const PELAGES = [[0x8390a0, 0x5f6b7a, 0xf2f5f8], [0x434755, 0x343845, 0xf6f2ea], [0xf0ebe2, 0xd9a05c, 0xffffff]];
let nbChats = 0;
function chat(s, M, x, y, z, r, g) {
  if (nbChats >= 3) return; nbChats++; const m = RY(TR(M, x, y, z), r), [c, c2, b] = PELAGES[g%3];
  vit(s, t => { t += g*1.7; const q = 1+.035*Math.sin(t*1.5), u = (t*.05) % 1, l = doux(.55, .6, u)*(1-doux(.85, .9, u)); V.s.met(TR(m, 0, .10, 0), .19, .10*q, .125, .10, c); V.s.met(TR(m, -.12, .10, -.01), .10, .105*q, .12, .095, c2);
    const H = RZ(RY(TR(m, .19, .12+.10*l, .05), .5+.5*Math.sin(t*.6)*l), -.25*(1-l)); V.s.met(H, .085, .075, .08, .07, c); V.s.met(TR(H, .035, -.022, .055), .035, .025, .025, .022, b); for (const k of [-1, 1]) { V.boite(TR(H, k*.045, .052, 0), 0, 0, 0, .05, .065, .03, .008, c, { tp: .8 }); V.s.met(TR(H, k*.03+.01, .012, .076), .011, l > .5 && (t+.4) % 3.3 > .14 ? .015 : .003, .006, .003, 0x1b1e27); }
    const w = Math.sin(t*1.2)*.5*(.4+.6*l); V.membre(m, [-.2, .05, .06], [-.13, .04, .17], .026, c); V.membre(m, [-.13, .04, .17], [.02, .05+.05*Math.max(0, w), .19+.02*w], .024, c2); V.membre(m, [.12, .035, .10], [.21, .03, .13], .024, b); });
}
function coussin(s, M, x, z, hex, g) { D.cyl(M, x, 0, z, .30, .09, .04, hex); D.cyl(M, x, .075, z, .22, .03, .012, nuance(hex, 1.18)); chat(s, M, x, .09, z, .4, g); blocRond(s, x, z, .30, .15); }

// ───────────────────────── Common furniture ─────────────────────────
// The dev's seat: sitting at (x, z), facing r; they get up to the side (cote = ±1) or forwards
function siege(s, M, x, z, r, o = {}) {
  const f = [Math.sin(r), Math.cos(r)], u = [Math.cos(r), -Math.sin(r)], a = o.avant ? [f[0]*o.avant, f[1]*o.avant] : [u[0]*.74*(o.cote || 1)-f[0]*.14, u[1]*.74*(o.cote || 1)-f[1]*.14];
  s.siege = { x: s.x+x, z: s.z+z, r, ax: s.x+x+a[0], az: s.z+z+a[1] };
  if (o.chaise) { const cx = x-f[0]*.08, cz = z-f[1]*.08; chaise(M, cx, cz, r, o.chaise); bloc(s, cx-.25, cz-.25, cx+.25, cz+.25, .25); }
}
const visite = (s, x, z) => { s.visite = { x: s.x+x, z: s.z+z, r: Math.atan2(s.siege.x-s.x-x, s.siege.z-s.z-z) }; };
const clavier = (M, x, y, z, ry = 0, l = .52) => { const m = RY(TR(M, x, y, z), ry); D.boite(m, 0, 0, 0, l, .022, .17, .01, 0x2a3442); D.boite(m, 0, .02, 0, l-.04, .007, .14, .003, 0xaebccb); D.boite(m, l/2+.13, 0, 0, .075, .028, .11, .013, 0xe6edf5); };
// The six robot stations: [x, z, facing, gear]; p = laptop, e = screen on a stand, nothing = standing at the work
function postes(s, M, L, y = .79) {
  s.postes = L.map(([x, z, r]) => ({ x: s.x+x, z: s.z+z, r }));
  L.forEach(([x, z, r, quoi], i) => { const X = d => x+Math.sin(r)*d, Z = d => z+Math.cos(r)*d; if (quoi === 'p') portable(M, X(.68), y, Z(.68), r+Math.PI, s, i); else if (quoi === 'e') { ecran3(M, X(.87), y+.17, Z(.87), .82, .48, r+Math.PI, s, { poste: i }); clavier(M, X(.56), y, Z(.56), r, .42); } else if (quoi === 's') pupitre(M, X(.43), Z(.43), r+Math.PI, s, i); });
}
// The spot for the scene of the moment (genres.js): a round platform of radius r, and stations around it, each at its desk; a = 0 towards us, π/2 to the right
function plateau(s, x, z, r) { s.scene = { x, z, r }; blocRond(s, x, z, r, .2); }
const autour = (x, z, d, A) => A.map(a => [x+Math.sin(a)*d, z+Math.cos(a)*d, a+Math.PI, 's']);
function pupitre(M, x, z, ry, salle, poste) { // it rises from the floor when a robot takes the station: otherwise, nothing in front of the scene
  const e = { m: TR(ID, 0, -9, 0), l: .32, h: .19, salle, poste, role: 0, type: ecrans.length % 3, on: 0, c: [0, -9, 0] }; ecrans.push(e); let h = 0, m = ID, c = ID;
  vit(salle, () => { const q = doux(.02, .7, e.on); if (q !== h) { h = q; m = RY(TR(M, x, -1.1*(1-q), z), ry); c = RX(TR(m, 0, .74, 0), -.95); e.m = TR(c, 0, 0, .020); e.c = pt(m, 0, .88, .05); } if (q < .02) return; V.boite(m, 0, 0, 0, .08, .73, .06, .02, 0x4a5a6d); V.boite(c, 0, -.12, 0, .37, .24, .04, .018, 0x9fb0c2); }); }
// Compute cabinets: L = their places, in the order they arrive
function baies(s, M, L, w = .70) {
  s.armoires = null; const n = Math.min(s.nArm, L.length), hh = s.haut ? 1.75 : 1.5; if (!n) return 0; s.armoires = [];
  for (let k = 0; k < n; k++) { const [x, z, ry = 0] = L[k], m = RY(TR(M, x, 0, z), ry); D.boite(m, 0, 0, 0, w, hh, .62, .035, 0x323d4c); D.boite(m, 0, .03, 0, w+.03, .06, .65, .02, 0x202833);
    const a = { m: TR(m, 0, .12+(hh-.2)/2, .315), h: hh-.2, l: w-.14, salle: s, k, haut: pt(m, 0, hh, 0), ph: k*2, dev: pt(m, 0, hh*.6, .5) }; armoires.push(a); s.armoires.push(a); const p = Math.abs(Math.sin(ry)) > .5; bloc(s, x-(p ? .31 : w/2), z-(p ? w/2 : .31), x+(p ? .31 : w/2), z+(p ? w/2 : .31)); }
  const [x, z] = L[0], c = x > s.l/2 ? -1 : 1; s.devant = { x: s.x+x+c*.60, z: s.z+z+.78, r: Math.PI+c*.7, dx: c*.3 }; return n;
}
// The room left by the missing cabinets, along the back wall
function comble(s, M, k, x0, x1, genre = 0, o = {}) {
  const w = x1-x0, c = (x0+x1)/2, { h } = k; if (w < .5) { if (w > .3) planteVive(s, M, c, .36, .7, h%3); return; }
  if (genre === 1 && w > 1.15) { // coffee cart
    D.boite(M, c, .06, .40, w, .74, .5, .03, nuance(k.W, .92)); D.boite(M, c, .80, .40, w+.05, .05, .55, .02, 0xeef1f4); const n = Math.round(w/.6); for (let i = 0; i < n; i++) { D.boite(M, x0+w*(i+.5)/n, .13, .655, w/n-.06, .60, .015, .006, k.W); D.boite(M, x0+w*(i+.5)/n, .62, .67, .16, .025, .02, .008, 0x8fa0b2); }
    D.boite(M, x0+.32, .85, .36, .40, .44, .36, .05, k.A, { fin: 1 }); D.boite(M, x0+.32, .92, .55, .28, .18, .02, .008, COUL.noir); tasseChaude(s, M, x0+.32, .85, .60, 0xffffff); for (let i = 0; i < 3; i++) tasse(M, x0+.72+i*.13, .85, .34+(i%2)*.1, TEINTES[(h+i*3)%12]); if (w > 1.6) { D.cyl(M, x1-.3, .85, .4, .17, .05, .02, 0xeef1f4, { tp: -.3 }); for (const [a, b] of [[0, 0xd9574e], [.1, 0xe2853a], [-.09, 0x67b05a]]) D.boule(M, x1-.3+a, .94, .4+a*.5, .065, b); }
    bloc(s, x0, .1, x1, .68); return; }
  if (genre === 2) { // workshop shelving: bins and spools
    for (const x of [x0+.03, x1-.03]) for (const z of [.18, .60]) D.boite(M, x, 0, z, .05, 1.36, .05, .01, 0x4a5a6d); const n = Math.max(1, Math.floor(w/.42)), r = alea(h); for (let e = 0; e < 3; e++) { D.boite(M, c, .10+e*.5, .39, w, .04, .5, .012, 0x73849a); for (let i = 0; i < n; i++) { const x = x0+w*(i+.5)/n, v = r(); if (v < .55) D.boite(M, x, .14+e*.5, .40, .32, .24, .40, .03, [k.A, 0xe5b53a, 0x5b8cc0, 0x8a9bb0][Math.floor(r()*4)], { tp: -.08 }); else if (v < .85) D.cyl(M, x, .14+e*.5, .40, .15, .16, .02, [0xd9574e, 0xeef1f4, 0x67b05a][Math.floor(r()*3)]); } } bloc(s, x0, .1, x1, .66); return; }
  const H = s.haut ? 1.45 : 1.12; rayonnage(M, c, .32, w, H, 0, h%11); if (w > .9 && !o.nu) { D.boule(M, x0+.3, H+.17, .32, .13, 0x4f86b8); D.cyl(M, x0+.3, H, .32, .09, .04, .01, 0xd9b45a); livres(M, x1-.35, H+.04, .32, 3, h+4); } bloc(s, x0, .1, x1, .5);
}
function chevalet(s, M, x, z, L, g) { // whiteboard on a stand, facing the room
  const m = RY(TR(M, x, 0, z), Math.PI/2-.12), a = L/2-.06; for (const k of [-a, a]) { D.boite(m, k, .06, 0, .05, 1.35, .05, .01, 0x9fb0c2); D.boite(m, k, .02, 0, .06, .05, .44, .02, 0x3d4a5b); } D.boite(m, 0, .62, 0, L, .84, .05, .02, 0x9fb0c2); D.boite(m, 0, .66, .02, L-.08, .76, .04, .01, 0xf4f6f8, { mat: 8, p1: g%17 });
  for (const [u, c] of [[-.1, 0xd9574e], [0, 0x3f6fa8], [.1, 0x4f9a55]]) D.boite(m, u, .60, .05, .07, .02, .02, .008, c); bloc(s, x-.3, z-L/2-.02, x+.2, z+L/2+.02); s.tableau = { x: s.x+x+.62, z: s.z+z, r: -Math.PI/2, bx: s.x+x+.68, bz: s.z+z-.32 };
}
function tableauMural(s, M, x, L, g) { D.boite(M, x, 1.02, .11, L, .88, .05, .02, 0x9fb0c2); D.boite(M, x, 1.06, .13, L-.08, .80, .04, .01, 0xf4f6f8, { mat: 8, p1: g%17 }); s.tableau = { x: s.x+x-.25, z: s.z+.85, r: Math.PI, bx: s.x+x+.08, bz: s.z+.92 }; }
function fauteuil(M, x, z, r, hex) { const m = RY(TR(M, x, 0, z), r), F = { fin: 1 }, b = nuance(hex, .8); for (const a of [-1, 1]) for (const c of [-1, 1]) D.cyl(m, a*.28, 0, c*.24, .025, .14, .006, COUL.boisFonce); D.boite(m, 0, .12, 0, .78, .26, .70, .08, b, F); D.boite(m, 0, .34, .05, .52, .13, .56, .06, nuance(hex, 1.12), F); D.boite(m, 0, .30, -.32, .76, .86, .20, .09, hex, { fin: 1, rx: -.10 }); for (const a of [-1, 1]) { D.boite(m, a*.34, .24, .02, .16, .38, .66, .07, hex, F); D.boite(m, a*.35, .72, -.24, .10, .36, .20, .045, hex, F); } }
// A laptop on the dev's knees; when they leave, it stays on the coffee table
function surLesGenoux(s, M, x, y, z, ry) {
  const pose = RY(TR(M, x, y, z), ry), e = { m: ID, l: .4, h: .26, salle: s, poste: 'dev', role: 0, type: 0, on: 0, c: [0, 0, 0] }; ecrans.push(e); const A = s.accent;
  vit(s, () => { const d = devs[s.id], la = d && d.lieu === 'salle' && d.assis > .9; let m = pose; if (la) { m = RY(TR(ID, d.x, 0, d.z), d.r); V.boite(m, 0, .68, .44, .50, .07, .34, .03, nuance(A, .7)); m = RY(TR(m, 0, .752, .46), Math.PI); }
    V.boite(m, 0, 0, 0, .44, .025, .3, .012, 0x9fb0c2); const c = RX(TR(m, 0, .02, -.15), -.28); V.boite(c, 0, 0, 0, .44, .3, .022, .011, 0x9fb0c2); V.boite(c, 0, .11, -.012, .07, .07, .008, .004, 0xe6edf5, { e: .5 }); e.m = TR(c, 0, .155, .006); e.c = pt(m, 0, .2, 0); });
}
// Progress screen on the wall: the real percentage of the room's first task
function ecranBord(s, M, x, y, z, l, h, ry = 0) { const m = RY(TR(M, x, y, z), ry); D.boite(m, 0, 0, 0, l+.05, h+.05, .05, .02, COUL.noir); const q = TR(m, 0, .025+h/2, .022), c = pt(q, 0, 0, .15); vit(s, (t, vif, e) => { const w = e && travailDe(e); if (!w) return; const f = w.fraction ?? .5+.4*Math.sin(t*.6), al = w.couleur === 'alerte'; V.b.met(q, l/2, h/2, .012, .006, 0x101820, 0, 0, 5, f, al ? 1 : 0); halo(c, .5, al ? 0xff9d3c : 0x6cf0a8, .14); }); }
const rond = (M, x, z, r, hex) => { D.cyl(M, x, 0, z, r, .022, .01, hex); D.cyl(M, x, .022, z, r*.9, .005, .002, nuance(hex, 1.18)); D.cyl(M, x, .026, z, r*.62, .005, .002, nuance(hex, .92)); };

// ───────────────────────── Favourite objects ─────────────────────────
// One per room, against the right partition; the living ones move.
function favori(s, M, g, z) {
  const x = s.l-.46, F = { fin: 1 }, A = s.accent;
  switch (g % 7) {
    case 0: { // arcade cabinet
      D.boite(M, x, 0, z, .56, .74, .52, .04, nuance(A, .8)); D.boite(M, x, .70, z-.10, .56, .82, .32, .04, nuance(A, .62)); D.boite(M, x, .86, z+.075, .44, .38, .03, .01, 0x101820); D.boite(M, x, .74, z+.14, .52, .05, .26, .02, 0x202a38, { rx: .16 }); D.cyl(M, x-.13, .79, z+.17, .014, .09, .004, 0xdfe6ec); D.boule(M, x-.13, .90, z+.17, .035, 0xd9574e); for (let k = 0; k < 3; k++) D.cyl(M, x+.03+k*.07, .79, z+.16, .024, .02, .006, [0xe5b53a, 0x67b05a, 0x4b8be0][k], { e: .5 }); D.boite(M, x, 1.32, z+.07, .48, .13, .05, .015, 0xffd98a, { e: .6 });
      const m = TR(M, x, 1.05, z+.092), p = pt(m, 0, 0, .2); vit(s, (t, vif) => { V.b.met(m, .20, .17, .01, .005, 0x101820, .35+.6*vif, 0, 2, 7+8*(g+3), 1); halo(p, .5, 0x7fc8ff, .10+.10*vif); }); break; }
    case 1: { // aquarium
      D.boite(M, x, 0, z, .70, .62, .42, .03, COUL.boisFonce); D.boite(M, x, .62, z, .70, .05, .42, .015, 0x33404f); D.boite(M, x, .67, z-.04, .64, .40, .27, .02, 0x3d9fd0, { e: .42 }); D.boite(M, x, 1.07, z, .70, .06, .42, .015, 0x33404f); for (const a of [-.25, -.06, .22]) D.membre(M, [x+a, .69, z+.12], [x+a+.02, .84, z+.12], .012, COUL.vert3); for (const a of [-1, 1]) D.boite(M, x+a*.335, .67, z+.16, .025, .40, .025, .005, 0x33404f); D.boite(M, x, .67, z+.14, .62, .035, .10, .01, 0xd9c08a);
      const m = TR(M, x, 0, z+.145); vit(s, t => { for (let i = 0; i < 4; i++) { const a = t*(.33+i*.07)+i*1.9, u = Math.sin(a)*.24, d = Math.cos(a) > 0 ? 1 : -1, y = .79+i*.062+.02*Math.sin(t*.9+i*2), c = [0xffa04a, 0xffd24a, 0xff7a5a, 0xe8f0ff][i], q = TR(m, u, y, .004*i); V.s.met(q, .042, .024, .012, .011, c, .75); V.boite(RY(TR(q, -d*.05, 0, 0), .5*Math.sin(t*9+i)), 0, -.022, 0, .034, .044, .008, .003, c, { e: .65 }); } for (let i = 0; i < 2; i++) { const c = (t*.3+i*.5) % 1; V.boule(m, .16+.012*Math.sin(t*4+i), .72+c*.33, .01, .010, 0xe6f7ff, .8); } }); break; }
    case 2: { // telescope, following a star
      for (let k = 0; k < 3; k++) D.membre(M, [x, .82, z], [x+Math.sin(k*2.094)*.26, .02, z+Math.cos(k*2.094)*.26], .02, COUL.boisFonce); D.boule(M, x, .86, z, .06, 0xd9b45a); const b = TR(M, x, .92, z); vit(s, t => { const m = RX(RY(b, 2.5+.16*Math.sin(t*.11)), .95+.05*Math.sin(t*.17)); V.cyl(m, 0, -.32, 0, .055, .3, .01, 0x2a3442); V.cyl(m, 0, -.06, 0, .075, .42, .012, 0xe8ecf0); V.cyl(m, 0, .34, 0, .09, .10, .015, 0xd9b45a); }); break; }
    case 3: { // bubble lamp and pouf
      D.boite(M, x, 0, z-.05, .60, .30, .56, .15, nuance(A, .95), F); D.boite(M, x, .20, z-.20, .54, .34, .26, .12, nuance(A, 1.1), F); D.cyl(M, x-.12, 0, z+.40, .11, .30, .02, 0x8fa0b2, { tp: .25 }); D.cyl(M, x-.12, .66, z+.40, .06, .07, .015, 0x8fa0b2, { tp: .2 }); const m = TR(M, x-.12, .30, z+.40), p = pt(m, 0, .18, 0);
      vit(s, (t, vif) => { V.cyl(m, 0, 0, 0, .085, .36, .02, 0xb8452e, { tp: .3, e: .35+.25*vif }); for (let i = 0; i < 3; i++) { const c = .5+.5*Math.sin(t*(.35+i*.11)+i*2.2); V.s.met(TR(m, (i-1)*.022, .06+c*.24, .052-.02*c), .026, .034-.008*c, .026, .024, 0xffc27a, .95); } halo(p, .55, 0xff7a4a, .16+.14*vif); }); break; }
    case 4: { // ringed planet on a stand
      D.cyl(M, x, 0, z, .24, .10, .02, 0x3d4a5b); D.cyl(M, x, .10, z, .15, .56, .02, 0xe9ecef, { tp: .25 }); D.cyl(M, x, .66, z, .12, .02, .005, 0x7fd8ff, { e: .9 }); const b = TR(M, x, .98, z);
      vit(s, (t, vif) => { const m = RZ(RX(TR(b, 0, .02*Math.sin(t*1.1), 0), .35), .25); V.boule(m, 0, 0, 0, .19, 0xe8a860); V.cyl(m, 0, -.03, 0, .191, .05, .01, 0xc9804a); V.cyl(m, 0, -.006, 0, .34, .012, .004, 0xf0dcb4); V.boule(m, Math.sin(t*.5)*.42, 0, Math.cos(t*.5)*.42, .035, 0xdfe6ec); halo([b[9], .74, b[11]], .5, 0x7fd8ff, .12+.18*vif); }); break; }
    case 5: // guitar and amp
      D.boite(M, x+.02, 0, z-.06, .52, .46, .30, .04, 0x2a3140); D.boite(M, x+.02, .05, z+.10, .44, .28, .02, .01, 0x6b5a48); D.boite(M, x+.02, .36, z+.10, .44, .05, .02, .006, 0xd9b45a); { const m = RZ(RX(TR(M, x-.12, .02, z+.24), -.22), -.12); D.s.met(TR(m, 0, .22, 0), .17, .16, .045, .04, A); D.s.met(TR(m, 0, .42, 0), .125, .11, .044, .04, A); D.cyl(m, 0, .28, .048, .05, .01, .003, 0x1a2029, { rx: Math.PI/2 }); D.boite(m, 0, .46, .03, .05, .56, .03, .008, COUL.boisFonce); D.boite(m, 0, 1.0, .02, .09, .15, .03, .01, 0x3a2a20); } { const m = TR(M, x+.02, .385, z+.115); vit(s, (t, vif) => { for (let i = 0; i < 5; i++) V.boule(m, -.16+i*.05, 0, 0, .012, i < 2+3*Math.abs(Math.sin(t*3)*vif) ? 0x6cf09a : 0x33404f, vif*.9); }); } break;
    default: // rocket model
      D.boite(M, x, 0, z, .52, .36, .46, .03, 0xe9ecef); D.boite(M, x, .36, z, .40, .03, .36, .01, 0xe0954a); for (let k = 0; k < 3; k++) D.boite(RY(TR(M, x, .40, z), k*2.094), 0, 0, .13, .025, .24, .15, .01, 0xd9574e); D.cyl(M, x, .46, z, .11, .52, .02, 0xeef1f4); D.cyl(M, x, .98, z, .11, .20, .01, 0xd9574e, { tp: .85 }); D.boule(M, x, .82, z+.09, .04, 0x5b8cc0); D.cyl(M, x, .60, z, .113, .05, .005, 0xd9574e); { const p = ici(s, x, 1.2, z); vit(s, (t, vif) => { const k = Math.max(0, Math.sin(t*2.4))*vif; V.boule(ID, p[0], p[1], p[2], .02, 0xff6a50, .2+.8*k); if (k > .3) halo(p, .25, 0xff6a50, .6*k); }); }
  }
  bloc(s, x-.35, z-.28, x+.35, z+(g % 7 === 3 ? .5 : .28));
}

// ───────────────────────── The layouts ─────────────────────────
// Mood: wall, floor and its material (1 wood, 6 carpet, 7 metal, 14 checkered, 15 grass), desk tops, rug (otherwise the dev's colour)
const COUL_BOIS = { clair: 0xd9b283, moyen: 0xc08d5c, fonce: 0x7d5536 };
const pied = (M, x, z, h, hex = 0x3d4a5b) => D.boite(M, x, 0, z, .07, h, .07, .015, hex);
const AMENAGEMENTS = [
  { nom: 'bureau', porte: s => s.haut ? 3.2 : 3.06, vitre: l => [l-2.35, l-.4, 1.28, 2.08], fav: 1.78, // the dev facing us, an island and a workbench for the robots
    ambiances: [{ mur: 0xdfe3e6, sol: 0xc49a6c, mat: 1, W: 0xe9ecef }, { mur: 0xe6dcc8, sol: 0x7f93a8, mat: 6, W: COUL_BOIS.clair }, { mur: 0xcfdccf, sol: 0x7b9a98, mat: 6, W: 0xe9ecef }],
    fait(s, M, k) {
      const { l, A, h, W } = k, bx = 1.68, bz = 3.4; D.boite(M, 1.66, 0, 3.05, 2.85, .025, 2.55, .012, k.tapis, { mat: 13 });
      D.boite(M, bx, .72, bz, 2.1, .07, .84, .03, W); D.boite(M, bx+.78, .05, bz, .42, .66, .72, .03, nuance(W, .9)); for (let i = 0; i < 3; i++) D.boite(M, bx+.78, .12+i*.2, bz-.365, .34, .16, .02, .008, W); D.boite(M, bx-.98, 0, bz, .06, .72, .74, .02, 0x3d4a5b); D.boite(M, bx-.1, .3, bz+.33, 1.35, .36, .03, .01, nuance(W, .82));
      ecran3(M, bx-.42, .95, bz+.2, .72, .42, Math.PI+.2, s, { poste: 'dev', logo: A }); ecran3(M, bx+.38, .95, bz+.2, .72, .42, Math.PI-.2, s, { poste: 'dev', logo: A, role: 1 }); clavier(M, bx, .79, bz-.16);
      lampe(M, bx-.9, .79, bz+.12, A); livres(M, bx+.86, .79, bz+.18, 2+(h%3), h); tasseChaude(s, M, bx+.62, .79, bz-.12, A); siege(s, M, bx, bz-.72, 0, { chaise: nuance(A, .7) }); bloc(s, bx-1.05, bz-.42, bx+1.05, bz+.42); visite(s, 3.12, 3.2);
      const n = baies(s, M, [[.58, .5], [1.34, .5], [2.10, .5], [.42, 1.38, Math.PI/2]]); if (n < 3) comble(s, M, k, .3+n*.76, 2.45);
      const ex = l-1.27, ez = .42; table(M, ex, ez, 2.22, .66, W); bloc(s, ex-1.11, .1, ex+1.11, ez+.34); const ix = l-1.55, iz = 3.28, P = autour(ix, iz, 1.36, [-2.65, 2.95, -.75, .75]); plateau(s, ix, iz, .9);
      postes(s, M, [P[0], [ex-.56, ez+.74, Math.PI, 'e'], P[1], [ex+.56, ez+.74, Math.PI, 'e'], P[2], P[3]]);
      if (s.haut && n < 4) tableauMural(s, M, 3.18, .96, h); else chevalet(s, M, .42, n === 4 ? 2.24 : 1.75, n === 4 ? .85 : 1.2, h);
      planteVive(s, M, l-.42, PROF-.5, 1.1, h%3); if (h & 64) planteVive(s, M, .4, PROF-.5, .85, (h+1)%3); else coussin(s, M, .5, PROF-.55, nuance(A, .85), h);
      if (h & 32) { D.boite(M, 1.95, 0, PROF-.5, .42, .36, .36, .02, 0xc49a6c, { ry: .3 }); D.boite(M, 1.95, .36, PROF-.5, .43, .01, .06, .003, 0xe8dcc0, { ry: .3 }); bloc(s, 1.7, PROF-.72, 2.2, PROF-.25); }
    } },
  { nom: 'angle', porte: s => s.haut ? 2.3 : 2.55, vitre: () => [.35, 2.3, 1.66, 2.16], fav: 1.95, // L-shaped desk in the corner: the dev from behind, their screens facing us
    ambiances: [{ mur: 0xc9d6d9, sol: 0xb08a66, mat: 1, W: COUL_BOIS.fonce }, { mur: 0xe3c9a8, sol: 0x8d8fae, mat: 6, W: 0xe9ecef }, { mur: 0xb9c7a6, sol: 0x9fb09a, mat: 14, W: COUL_BOIS.clair }],
    fait(s, M, k) {
      const { l, A, h, W } = k, H = s.haut, bw = H ? 2.35 : 1.74, dx = H ? 1.5 : 1.22; rond(M, dx+.25, 1.95, 1.3, k.tapis);
      D.boite(M, (.12+bw)/2, .72, .50, bw-.12, .07, .76, .03, W); D.boite(M, .46, .72, 1.58, .68, .07, 1.44, .03, W); D.boite(M, bw-.05, 0, .5, .06, .72, .66, .02, 0x3d4a5b); D.boite(M, .46, 0, 2.25, .58, .72, .06, .02, 0x3d4a5b); D.boite(M, .36, .08, 1.6, .44, .6, .5, .03, nuance(W, .88)); for (let i = 0; i < 3; i++) D.boite(M, .59, .14+i*.18, 1.6, .02, .14, .42, .006, W); bloc(s, .1, .1, bw, .88); bloc(s, .1, .8, .80, 2.3);
      const e = H ? .92 : .74, q = e/2+.03; ecran3(M, dx-q, .95, .36, e, H ? .56 : .46, .10, s, { poste: 'dev' }); ecran3(M, dx+q, .95, .36, e, H ? .56 : .46, -.10, s, { poste: 'dev', role: 1 }); ecran3(M, .34, .95, 1.35, .56, .40, Math.PI/2-.25, s, { poste: 'dev', role: 2 }); clavier(M, dx, .79, .66);
      tasseChaude(s, M, dx+.55, .79, .68, A); lampe(M, .5, .79, 2.05, A); livres(M, .42, .79, 1.80, 3, h); siege(s, M, dx, 1.18, Math.PI, { cote: -1, chaise: nuance(A, .75) }); visite(s, dx+1.05, 1.75);
      const n = baies(s, M, [0, 1, 2, 3].map(i => [l-.46-.66*i, .5]), .62), r0 = H ? bw+.15 : 3.42, r1 = l-.12-.66*n; if (r1-r0 > .5) comble(s, M, k, r1-Math.min(1.9, r1-r0), r1, 0);
      const ix = l-1.9, iz = 3.25; plateau(s, ix, iz, .95); postes(s, M, autour(ix, iz, 1.35, [-2.6, 2.6, -1.57, 1.57, -.6, .6]));
      chevalet(s, M, .42, 3.45, 1.2, h); if (h & 16) coussin(s, M, .55, 4.75, nuance(A, .9), h); else planteVive(s, M, .45, 4.8, 1.1, 1); planteVive(s, M, l-.42, PROF-.5, .95, 2);
    } },
  { nom: 'commune', porte: s => s.haut ? 3.2 : 3.95, vitre: l => [l-1.75, l-.35, 1.2, 2.08], fav: 1.55, // a large shared table, the dev at the head of it
    ambiances: [{ mur: 0xe8d9bd, sol: 0xcbaa80, mat: 1, W: COUL_BOIS.clair }, { mur: 0xd8dfe6, sol: 0xc9ced6, mat: 14, W: COUL_BOIS.moyen }, { mur: 0xd9a98c, sol: 0xaaa49c, mat: 7, W: COUL_BOIS.clair }],
    fait(s, M, k) {
      const { l, A, h, W } = k, H = s.haut, tx = 2.85+(l-6)*.4, tz = 2.92, L = 3.0; D.boite(M, tx+.1, 0, tz, 4.3, .025, 2.5, .012, k.tapis, { mat: 13 });
      const sx = tx-.72; plateau(s, sx, tz, .92); D.boite(M, tx+.85, .70, tz, 1.3, .09, 1.25, .06, W); D.boite(M, tx+.85, .695, tz, 1.1, .02, .10, .005, nuance(W, .7)); for (const a of [-1, 1]) for (const q of [.42, 1.3]) D.membre(M, [tx+q, .7, tz+a*.42], [tx+q+(q > 1 ? .1 : 0), .02, tz+a*.52], .045, 0x3d4a5b); bloc(s, tx+.2, tz-.63, tx+L/2, tz+.63);   // the table ends over the round platform
      ecran3(M, tx+.86, .96, tz, .98, .56, Math.PI/2, s, { poste: 'dev' }); clavier(M, tx+1.27, .79, tz, Math.PI/2); tasseChaude(s, M, tx+1.30, .79, tz-.46, A); D.boite(M, tx+1.25, .79, tz+.46, .24, .02, .18, .006, 0xf3f0e6, { ry: .2 }); siege(s, M, tx+1.8, tz, -Math.PI/2, { cote: 1, chaise: nuance(A, .75) }); visite(s, tx+1.55, tz-1.15);
      { const P = autour(sx, tz, 1.3, [-2.75, 2.75, -.55, .55, -1.57]); postes(s, M, [P[0], [tx+.72, tz-1.0, 0, 'p'], P[1], P[4], P[2], P[3]]); }
      { const b = TR(M, sx, .20, tz), p = pt(b, 0, .5, 0); vit(s, (t, vif, e) => { vif *= 1-(s.prise || 0); if (vif < .05) return; V.cyl(b, 0, .005, 0, .26, .012, .003, 0x7fd8ff, { e: .2+.7*vif }); const c = e && calculDe(e) < 0 ? 0xff9d3c : 0x6fe0ff; for (let i = 0; i < 7; i++) { const a = i*.8976+t*.5, y = .18+.28*(1+Math.sin(t*(.9+i*.13)+i*1.7)); V.boite(TR(b, Math.sin(a)*.40, .10, Math.cos(a)*.40), 0, 0, 0, .10, y*Math.max(.15, vif), .10, .02, c, { e: .9*vif }); } halo(p, 1.3, c, .22*vif); }); } // the day's curves, on the platform when no scene plays there
      const n = baies(s, M, [0, 1, 2, 3].map(i => [.52+.74*i, .5])); comble(s, M, k, .2+n*.74, n ? 3.1 : 2.6, 1); if (H) { tableauMural(s, M, 3.72, .9, h); } else { chevalet(s, M, .42, 4.55, .95, h); planteVive(s, M, l-.4, .5, 1.15, 0); }
      if (H) { D.boite(M, l-1.05, .05, .32, 1.4, .52, .36, .03, nuance(W, .9)); livres(M, l-1.45, .57, .3, 4, h); D.cyl(M, l-.75, .57, .32, .09, .2, .03, A, { tp: .3 }); bloc(s, l-1.75, .1, l-.35, .5); planteVive(s, M, .42, PROF-.5, 1.1, 1); }
      lampadaire(s, M, H ? .40 : l-.45, H ? 3.9 : PROF-.5, nuance(A, 1.1)); if (H) planteVive(s, M, l-.42, PROF-.5, .9, h%3); if (h & 8) coussin(s, M, H ? l-1.2 : 1.9, PROF-.55, nuance(A, .85), h);
    } },
  { nom: 'salon', porte: s => s.haut ? 1.1 : .98, vitre: () => null, fav: 1.95, // sofa in front of a large wall screen
    ambiances: [{ mur: 0x8f86a8, sol: 0x5d5a78, mat: 6, W: COUL_BOIS.moyen, tapis: 0xcbb9a0 }, { mur: 0xc77f62, sol: 0x8c5c4c, mat: 6, W: COUL_BOIS.clair, tapis: 0xe6dcc8 }, { mur: 0x7fa0a0, sol: 0x4f6a70, mat: 6, W: 0xe9ecef, tapis: 0xe0b98a }],
    fait(s, M, k) {
      const { l, A, h, W } = k, H = s.haut, nn = Math.min(4, s.nArm), a = H ? .2+.66*Math.ceil(nn/2) : 1.86, b = l-.2-.66*(H ? Math.floor(nn/2) : nn), w = Math.min(2.7, b-a-.16), cx = Math.min((a+b)/2, l-2.55);
      baies(s, M, H ? [[.46, .5], [l-.46, .5], [1.12, .5], [l-1.12, .5]] : [0, 1, 2, 3].map(i => [l-.46-.66*i, .5]), .62); D.boite(M, cx, 0, 1.78, Math.min(3.2, l-2.2), .025, 2.3, .012, k.tapis, { mat: 13 });
      const eh = w*.5, y = H ? .86 : .62; ecran3(M, cx, y, .20, w, eh, 0, s, { poste: 'dev', mural: 1, role: 0 }); D.boite(M, cx, .02, .33, w*.9, .30, .32, .03, nuance(W, .8)); ecranBord(s, M, cx, .36, .34, .8, .20); for (const q of w > 1.9 ? [-1, 1] : []) { D.boite(M, cx+q*(w/2-.02), 0, .42, .26, .58, .24, .03, 0x232c3a); D.cyl(M, cx+q*(w/2-.02), .36, .545, .08, .02, .005, 0x55606f, { rx: Math.PI/2 }); } bloc(s, cx-w/2-.1, .1, cx+w/2+.1, .54, .1);
      { const m = TR(M, cx, y+.025+eh/2, .13), p = pt(m, 0, 0, .5); vit(s, (t, vif) => { if (vif < .04) return; const c = [0xb07aff, 0xff8a5a, 0x5ad0ff][h%3]; V.b.met(m, w/2+.07, eh/2+.07, .012, .01, c, vif*.9); halo(p, 1.6, c, .12*vif); }); }
      const sz = 2.30; canape(M, cx, sz, Math.PI, 2.05, nuance(A, .92)); bloc(s, cx-1.03, sz-.38, cx+1.03, sz+.46, .15); D.boite(RY(TR(M, cx-.72, .44, sz+.02), .3), 0, 0, 0, .32, .30, .12, .05, 0xf0e6d2, { fin: 1, rx: .3 }); siege(s, M, cx+.44, sz-.10, Math.PI, { avant: .68 });
      const bx = cx-.62, bz = 1.22; D.cyl(M, bx, .30, bz, .40, .05, .02, W); for (let i = 0; i < 3; i++) D.membre(M, [bx+Math.sin(i*2.1)*.2, .3, bz+Math.cos(i*2.1)*.2], [bx+Math.sin(i*2.1)*.32, .01, bz+Math.cos(i*2.1)*.32], .022, 0x3d4a5b); blocRond(s, bx, bz, .40, .12); tasseChaude(s, M, bx-.2, .35, bz+.12, A); D.cyl(M, bx+.05, .35, bz+.24, .1, .07, .02, 0xeef1f4, { tp: -.3 }); D.boule(M, bx+.05, .41, bz+.24, .07, 0xf2d79a); surLesGenoux(s, M, bx, .352, bz-.10, .4); visite(s, Math.min(cx+1.22, l-1.24), 1.68);
      if (h & 4) chat(s, M, cx-.42, .47, sz-.10, 2.6, h>>>3);
      const kx = 2.32, kz = 4.52, px = l-1.32, pz = 4.18, P = autour(px, pz, 1.14, [-1.57, -2.25, 2.25, -.92]); plateau(s, px, pz, .82); D.boite(M, kx, .71, kz, 1.35, .08, .56, .04, W); D.boite(M, kx, 0, kz, 1.1, .71, .22, .03, nuance(A, .6)); bloc(s, kx-.68, kz-.28, kx+.68, kz+.28); postes(s, M, [P[0], [kx-.32, kz-.64, 0, 'p'], P[3], P[1], [kx+.32, kz-.64, 0, 'p'], P[2]]);
      chevalet(s, M, .42, 2.95, 1.05, h); planteVive(s, M, .42, H ? 1.75 : 4.8, 1.1, 1); if (H) neon(s, RY(TR(M, .115, 1.68, .62), Math.PI/2), [0xff7ac0, 0x6fe0ff, 0xffc05a][h%3], h>>>2);
    } },
  { nom: 'atelier', porte: s => s.haut ? 2.2 : 3.95, vitre: l => [l-1.6, l-.35, 1.2, 2.08], fav: 2.45, // a ship model assembled as progress goes
    ambiances: [{ mur: 0xb8c0c8, sol: 0x8b949e, mat: 7, W: COUL_BOIS.moyen, tapis: 0xe5b53a }, { mur: 0xcfa27c, sol: 0x7d8790, mat: 7, W: COUL_BOIS.clair, tapis: 0xe0954a }],
    fait(s, M, k) {
      const { l, A, h, W } = k, H = s.haut, cx = 3.45+(l-6)*.4, cz = 2.45;
      D.boite(M, .46, .72, 2.65, .68, .08, 2.2, .03, W); for (const z of [1.62, 3.68]) for (const x of [.2, .72]) pied(M, x, z, .72); D.boite(M, .46, .22, 2.65, .60, .04, 2.05, .01, 0x73849a); for (const [z, c] of [[1.95, A], [2.4, 0xe5b53a], [3.3, 0x5b8cc0]]) D.boite(M, .46, .26, z, .42, .24, .34, .03, c); bloc(s, .1, 1.55, .80, 3.75);
      ecran3(M, .33, .97, 2.28, .74, .46, Math.PI/2+.12, s, { poste: 'dev' }); ecran3(M, .33, .97, 3.08, .74, .46, Math.PI/2-.12, s, { poste: 'dev', role: 1 }); clavier(M, .57, .80, 2.65, Math.PI/2); tasseChaude(s, M, .62, .80, 1.95, A); lampe(M, .38, .80, 1.72, 0xe5b53a); siege(s, M, 1.10, 2.65, -Math.PI/2, { cote: 1, chaise: nuance(A, .75) }); visite(s, 1.55, 1.65);
      // turntable and ship under construction
      D.cyl(M, cx, 0, cz, 1.12, .012, .004, 0xe5b53a, { mat: 12 }); D.cyl(M, cx, 0, cz, .95, .16, .03, 0x4a5a6d); D.cyl(M, cx, .16, cz, .86, .05, .02, 0x6d7d92); plateau(s, cx, cz, .95); s.scene.deja = true; const b = TR(M, cx, .86, cz), P = [[0, 0, 0, .62, .22, .30, 0xdfe6ec], [.44, -.01, 0, .34, .17, .22, 0xdfe6ec], [-.42, 0, 0, .30, .26, .34, 0x8fa0b2], [.16, .15, 0, .24, .12, .16, 0x3f86b8], [-.10, 0, .30, .44, .06, .34, A], [-.10, 0, -.30, .44, .06, .34, A], [-.60, .03, .13, .14, .13, .13, 0x55677d], [-.60, .03, -.13, .14, .13, .13, 0x55677d], [-.16, 0, .49, .52, .09, .08, 0xe5b53a], [-.16, 0, -.49, .52, .09, .08, 0xe5b53a], [-.40, .22, 0, .20, .24, .04, A], [.66, -.01, 0, .14, .09, .12, 0xe5b53a]];
      let tour = h%6; const base = .3+(h%5)*.09; vit(s, (t, vif, e) => { const w = e && travailDe(e), f = w ? w.fraction ?? .6 : base, n = 3+Math.round(f*(P.length-3)); tour += .18*vif*dtVu; const pr = s.prise || 0; if (pr > .98) return; vif *= 1-pr; const m = TR(RY(b, tour), 0, -1.15*pr, 0); V.cyl(m, 0, -.66, 0, .09, .5, .01, 0x8fa0b2); /* lowered into the platform when a scene plays there */ for (let i = 0; i < n; i++) { const p = P[i]; V.boite(m, p[0], p[1]-p[4]/2, p[2], p[3], p[4], p[5], .04, p[6], { fin: 1 }); } if (n < P.length) { const p = P[n], q = pt(m, p[0], p[1], p[2]), k = vif*(Math.sin(t*2.1+h) > -.2 ? 1 : 0)*(.5+.5*Math.sin(t*47)*Math.sin(t*31)); if (k > .15) { halo(q, .5, 0x9fd8ff, .9*k); V.boule(ID, q[0], q[1], q[2], .025, 0xe8f6ff, 1.2); } } if (n >= P.length) halo(pt(m, -.72, .03, 0), .5, 0x6fc4ff, .5*vif); }); // welding on the next part
      const r = 1.36, q = Math.SQRT1_2*r, ex = l-1.4, ez = 4.68; table(M, ex, ez, 2.3, .62, W); D.boite(M, ex, .25, ez, 2.1, .04, .5, .01, 0x73849a); bloc(s, ex-1.15, ez-.31, ex+1.15, ez+.31); postes(s, M, [[cx-q, cz-q, Math.PI/4], [cx+r, cz, -Math.PI/2], [ex-.55, ez-.68, 0, 'p'], [cx+q, cz-q, -Math.PI/4], [cx-q, cz+q, Math.PI*.75], [ex+.50, ez-.68, 0]]);
      { const x = ex+.55, z = ez+.02; D.boite(M, x, .79, z, .50, .05, .44, .015, 0x2a3442); for (const a of [-1, 1]) D.boite(M, x+a*.23, .84, z, .035, .42, .035, .008, 0xe0954a); D.boite(M, x, 1.24, z, .50, .05, .06, .012, 0xe0954a); const m = TR(M, x, 0, z); vit(s, (t, vif) => { const u = Math.sin(t*1.9*vif)*.14, y = (t*.02) % 1; V.boite(m, u, 1.06, .02, .09, .13, .08, .015, 0xeef1f4); V.boite(m, 0, .84, .02, .16, .03+.16*y, .16, .02, A); if (vif > .3) V.boule(m, u, 1.04, .03, .016, 0xffb050, 1); }); } // the object printer
      const n = baies(s, M, [0, 1, 2, 3].map(i => [.52+.74*i, .5])); comble(s, M, k, .2+n*.74, n ? 3.1 : 2.6, 2);
      if (H) { const x = (3.35+l-1.75)/2, w = l-1.75-3.35; D.boite(M, x, 1.05, .10, w, .95, .03, .01, 0x3d4a5b); for (let i = 0; i < 5; i++) { const X = x-w/2+w*(i+.5)/5; D.boite(M, X, 1.30+(i%2)*.1, .13, .035, .42, .03, .01, [0xd9574e, 0x8fa0b2, 0xe5b53a, 0x8fa0b2, 0x5b8cc0][i]); D.boite(M, X, 1.66+(i%2)*.1, .13, .10, .07, .03, .01, 0xc9d3de); } neon(s, RY(TR(M, .115, 1.68, .62), Math.PI/2), 0xffb84a, 1); }
      { const x = l-.62; D.boite(M, x, .08, .42, .72, .78, .46, .03, 0xc8443a); for (let i = 0; i < 4; i++) { D.boite(M, x, .13+i*.18, .655, .64, .15, .015, .005, 0xd9574e); D.boite(M, x, .22+i*.18, .668, .4, .02, .02, .006, 0xdfe6ec); } D.boite(M, x-.1, .86, .4, .34, .16, .2, .02, 0x3d4a5b); bloc(s, x-.36, .1, x+.36, .66); }
      chevalet(s, M, .42, 4.62, .9, h); D.cyl(M, l-.45, 0, 3.35, .17, .42, .03, 0x4f7fb0); bloc(s, l-.62, 3.18, l-.28, 3.52);
    } },
  { nom: 'lecture', porte: s => s.haut ? 2.7 : 3.95, vitre: l => [l-2.2, l-.4, 1.15, 2.08], fav: 1.12, // armchair, bookcase and large board
    ambiances: [{ mur: 0x7d9a86, sol: 0x9a6a45, mat: 1, W: COUL_BOIS.fonce, tapis: 0xa94f3f }, { mur: 0xa9654f, sol: 0x8a5f3f, mat: 1, W: COUL_BOIS.moyen, tapis: 0x35577d }, { mur: 0x6f86a6, sol: 0xb08a66, mat: 1, W: COUL_BOIS.fonce, tapis: 0xc79a4a }],
    fait(s, M, k) {
      const { l, A, h, W } = k, H = s.haut, fx = 1.62, fz = 2.45, r = .5; rond(M, fx+.2, fz+.3, 1.4, k.tapis); fauteuil(M, fx, fz, r, nuance(A, .95)); blocRond(s, fx-.05, fz-.09, .58, .22); siege(s, M, fx+.04, fz+.08, r, { avant: .74 }); visite(s, 2.45, 3.65);
      D.cyl(M, .72, .50, 2.95, .27, .04, .015, W); D.cyl(M, .72, 0, 2.95, .035, .5, .01, 0x3d4a5b); D.cyl(M, .72, 0, 2.95, .18, .03, .01, 0x3d4a5b); blocRond(s, .72, 2.95, .27); tasseChaude(s, M, .60, .54, 3.08, A); surLesGenoux(s, M, .74, .542, 2.88, .9); livres(M, .32, 0, 1.66, 7, h+2); livres(M, .34, 0, 2.42, 4, h+7); bloc(s, .15, 1.55, .50, 2.55); lampadaire(s, M, .45, 2.05, 0xf0dcb4);
      const n = baies(s, M, [0, 1, 2, 3].map(i => [.52+.74*i, .5])), x0 = .2+n*.74, x1 = H ? l-2.45 : 3.1; if (x1-x0 > .5) { const g = H ? 1.95 : 1.12; rayonnage(M, (x0+x1)/2, .32, x1-x0, g, 0, h%11); bloc(s, x0, .1, x1, .5); if (H && x1-x0 > 1.4) { for (const a of [-.16, .16]) D.membre(M, [x1-.5+a, .02, .86], [x1-.5+a, 1.75, .54], .022, COUL_BOIS.clair); for (let i = 1; i < 6; i++) D.membre(M, [x1-.66, i*.3, .86-i*.055], [x1-.34, i*.3, .86-i*.055], .018, COUL_BOIS.clair); bloc(s, x1-.7, .1, x1-.3, .9); } }
      if (H) { rayonnage(M, l-1.3, .32, 1.8, .85, 0, (h+5)%11); bloc(s, l-2.2, .1, l-.4, .5); } else { rayonnage(M, l-.72, .32, .9, 1.12, 0, (h+5)%11); bloc(s, l-1.17, .1, l-.27, .5); }
      const tx = l-1.62, tz = 3.1; plateau(s, tx, tz, .95); postes(s, M, autour(tx, tz, 1.27, [2.65, -1.57, 2.0, -2.6, .6, -.6]));
      chevalet(s, M, .42, 4.35, 1.2, h); if (h & 1) coussin(s, M, 2.75, 1.75, nuance(k.tapis, 1.15), h>>>2); planteVive(s, M, 1.75, PROF-.5, .9, h%3); if (H) for (const [z, y, i] of [[.40, 1.45, 0], [.82, 1.62, 2]]) cadre(RY(TR(M, .10, 0, z), Math.PI/2), 0, y, 0, .36, .44, h+i);
    } },
  { nom: 'pilotage', porte: s => s.l/2, vitre: (l, n) => [.36+.66*Math.ceil(n/2), l-.36-.66*Math.floor(n/2), .98, 2.12], fav: 4.45, // cockpit facing the portholes
    ambiances: [{ mur: 0x6d7f96, sol: 0x5f6f84, mat: 7, W: 0x3a4a5e, tapis: 0x2c4468 }, { mur: 0xc3ccd6, sol: 0x6a7688, mat: 7, W: 0x4a5668, tapis: 0x7a3f4a }],
    fait(s, M, k) {
      const { l, A, h, W } = k, H = s.haut, cx = l/2, sens = H ? 1 : -1, sz = H ? 1.44 : 3.86, r = H ? Math.PI : 0, dz = sz-sens*.62, rz = sz+(H ? .05 : -.30); // the console is in front of the seat: towards the back wall at the top, towards the void at the bottom
      D.cyl(M, cx, 0, rz, .98, .03, .012, 0x4a5a6d); D.cyl(M, cx, .03, rz, .87, .006, .002, k.tapis); { const m = TR(M, cx, .012, rz); vit(s, (t, vif) => { if (vif > .04) V.cyl(m, 0, 0, 0, 1.01, .012, .004, A, { e: .8*vif }); }); }
      D.boite(M, cx, 0, dz, 1.9, .70, .46, .05, W); D.boite(M, cx, .70, dz, 2.0, .09, .64, .03, nuance(W, 1.35)); for (const q of [-1, 1]) { const m = RY(TR(M, cx+q*1.16, 0, dz+sens*.17), -q*sens*.55); D.boite(m, 0, 0, 0, .56, .70, .40, .05, W); D.boite(m, 0, .70, 0, .62, .09, .56, .03, nuance(W, 1.35)); for (let i = 0; i < 6; i++) D.cyl(m, -.2+(i%3)*.2, .79, -.12+Math.floor(i/3)*.22, .035, .03, .01, [0xe5b53a, 0x67b05a, 0xd9574e, 0x4b8be0][(i+h)%4], { e: .35 }); } bloc(s, cx-1.02, dz-.32, cx+1.02, dz+.32); for (const q of [-1, 1]) blocRond(s, cx+q*1.16, dz+sens*.17, .42, .18);
      const f = H ? 0 : Math.PI, y = .93, ez = dz-sens*.16; ecran3(M, cx, y, ez, 1.02, .50, f, s, { poste: 'dev', logo: H ? 0 : A }); ecran3(M, cx-.80, y, ez+sens*.09, .54, .40, f+(H ? .32 : -.32), s, { poste: 'dev', role: 2, logo: H ? 0 : A }); ecran3(M, cx+.80, y, ez+sens*.09, .54, .40, f-(H ? .32 : -.32), s, { poste: 'dev', role: 1, logo: H ? 0 : A }); D.boite(M, cx, .79, dz+sens*.2, .60, .03, .16, .012, 0x232c3a); for (let i = 0; i < 5; i++) D.boule(M, cx-.24+i*.12, .83, dz+sens*.2, .018, [0x6fe0ff, 0xffd070, 0x6fe0ff, 0xff7a5a, 0x6cf09a][i], .7); tasseChaude(s, M, cx+.62, .79, dz+sens*.18, A);
      siege(s, M, cx, sz, r, { cote: H ? -1 : 1, chaise: nuance(A, .85) }); visite(s, cx-1.15, sz+sens*.55);
      for (const q of [-1, 1]) { const x = q < 0 ? .46 : l-.46; D.boite(M, x, 0, 2.4, .60, .70, 1.8, .05, W); D.boite(M, x, .70, 2.4, .68, .09, 1.9, .03, nuance(W, 1.35)); bloc(s, x-.35, 1.45, x+.35, 3.35, .2); if (q > 0) for (const z of [1.95, 2.85]) { D.boite(M, x-.06, .79, z, .34, .02, .54, .008, 0x16202c); const m = TR(M, x-.06, .815, z); vit(s, (t, vif) => { if (vif < .05) return; for (let i = 0; i < 4; i++) V.boite(m, -.10+i*.065, 0, 0, .03, .006, .10+.34*Math.abs(Math.sin(t*(.7+i*.2)+i+z)), .002, i%2 ? 0x6fe0ff : 0xffc870, { e: .9*vif }); }); } }
      const hz = H ? 3.5 : 1.9, P = autour(cx, hz, 1.26, H ? [-1.25, 1.25] : [-2.1, 2.1]); plateau(s, cx, hz, .88);
      { const b = RY(TR(M, cx, .24, hz), 0).map((v, i) => i < 9 ? v*1.7 : v), E = Array.from({ length: 9 }, (_, i) => { const g = alea(h+i*31); return [g()*6.28, .12+g()*.32, .08+g()*.38, .015+g()*.02]; }), p = pt(b, 0, .3, 0); vit(s, (t, vif, e) => { vif *= 1-(s.prise || 0); if (vif < .04) return; const st = e && calculDe(e) < 0, c = st ? 0xff9d3c : 0x6fe0ff; V.cyl(b, 0, 0, 0, .44, .006, .002, st ? 0x4a2a12 : 0x123a52, { e: .55*vif }); for (const q of [.16, .30]) V.cyl(b, 0, .004+.012*(q < .2), 0, q, .006, .002, q < .2 ? 0x1b5878 : 0x174a66, { e: .5*vif }); for (let i = 0; i < E.length; i++) { const [a, d, y, q] = E[i], u = a+t*.25; V.boule(b, Math.sin(u)*d, y, Math.cos(u)*d, q*(.5+.5*vif), i%4 ? c : 0xffd890, vif); } V.boule(b, 0, .30, 0, .06, 0xffd890, vif); V.cyl(RX(TR(b, 0, .30, 0), .3), 0, 0, 0, .15, .006, .002, c, { e: .8*vif }); halo(p, 1.5, c, .24*vif); }); } // the star chart, on the platform when no scene plays there
      postes(s, M, [[1.18, 1.95, -Math.PI/2, 'e'], [l-1.18, 1.95, Math.PI/2], P[0], [1.18, 2.85, -Math.PI/2, 'e'], [l-1.18, 2.85, Math.PI/2], P[1]]);
      baies(s, M, [[.46, .5], [l-.46, .5], [1.12, .5], [l-1.12, .5]], .62); chevalet(s, M, .42, 4.45, 1.1, h);
    } },
  { nom: 'jardin', porte: s => s.haut ? 2.3 : s.l-.95, vitre: l => [l-1.65, l-.35, 1.0, 2.1], fav: 1.35, // a greenhouse: a tree, crops, a wooden desk
    ambiances: [{ mur: 0xd5e0c8, sol: 0x86ad62, mat: 15, W: COUL_BOIS.moyen, tapis: 0xc49a6c }, { mur: 0xe9e2cf, sol: 0xcbaa80, mat: 1, W: COUL_BOIS.clair, tapis: 0x7fa65a }, { mur: 0xc4d6d0, sol: 0x6f9f6a, mat: 15, W: COUL_BOIS.clair, tapis: 0xc49a6c }],
    fait(s, M, k) {
      const { l, A, h, W } = k, H = s.haut, ax = .98, az = 1.02; if (k.amb.mat === 15) for (const [x, z] of [[2.3, 4.95], [2.95, 4.45], [3.45, 3.95], [2.3, 1.85], [3.1, 1.75]]) D.cyl(M, x, 0, z, .25, .02, .008, 0xb9bfc4); else rond(M, 2.2, 3.2, 1.15, k.tapis); plateau(s, 2.2, 3.2, .88);
      // the tree in its tub, the foliage moves a little
      D.cyl(M, ax, 0, az, .62, .34, .05, nuance(A, .85), { tp: -.06 }); D.cyl(M, ax, .30, az, .56, .05, .01, 0x3a2a20); D.membre(M, [ax, .3, az], [ax+.05, 1.0, az], .075, 0x7a5636); D.membre(M, [ax+.05, .9, az], [ax-.20, 1.35, az+.05], .045, 0x7a5636); D.membre(M, [ax+.05, .95, az], [ax+.28, 1.35, az+.02], .045, 0x7a5636); blocRond(s, ax, az, .62); const g = alea(h), F = Array.from({ length: 11 }, (_, i) => { const a = i*2.4, d = .12+.36*Math.sqrt(i/11); return [ax+.03+Math.sin(a)*d, 1.62-.5*d+g()*.16, az+Math.cos(a)*d*.8, .20+g()*.07, [COUL.vert, COUL.vert2, COUL.vert3][i%3]]; }); vit(s, t => F.forEach(([x, y, z, q, c], i) => { const w = Math.sin(t*.9+i*1.3)*.022; V.boule(M, x+w, y+w*.4, z, q, c); if (i%4 === 1) V.boule(M, x+w+.1, y-.10, z+q*.85, .042, 0xe8603c); })); for (let i = 0; i < 5; i++) D.boule(M, ax+Math.sin(i*1.3)*.4, .36, az+Math.cos(i*1.3)*.4, .05, [0xf2d04a, 0xdc6f9e, 0xeef1f4][i%3]);
      // crops along the partition, under their lamps
      for (const z of [2.0, 3.0, 4.0]) for (const x of [.16, .60]) D.boite(M, x, 0, z, .05, 1.26, .05, .01, 0x8fa0b2); for (const y of [.36, .80]) { D.boite(M, .38, y, 3.0, .46, .12, 2.0, .03, 0xeef1f4); const r = alea(h+Math.round(y*9)); for (let i = 0; i < 9; i++) { const z = 2.12+i*.22, c = [COUL.vert3, COUL.vert, 0xa9c04a, 0x8a4f9a][Math.floor(r()*4)]; D.boule(M, .38, y+.17, z, .085+r()*.03, c); if (r() < .3) D.boule(M, .46, y+.2, z+.03, .032, 0xd9574e); } } D.boite(M, .22, 1.26, 3.0, .10, .04, 2.0, .015, 0x55677d); for (const z of [2.0, 3.0, 4.0]) D.boite(M, .38, 1.24, z, .46, .03, .05, .01, 0x55677d); const lm = TR(M, .38, 1.235, 3.0); vit(s, (t, vif) => { const u = .25+.7*vif; V.boite(lm, -.16, 0, 0, .07, .02, 1.9, .006, 0xffd9f0, { e: u }); for (const z of [-.6, 0, .6]) halo(pt(lm, .1, -.12, z), .6, 0xff9ad8, .16*u); }); bloc(s, .1, 1.95, .66, 4.05);
      const bx = l-1.95, bz = 2.75; D.boite(M, bx, .70, bz, .82, .09, 1.95, .28, W); for (const z of [-.7, .7]) D.cyl(M, bx, 0, bz+z, .13, .7, .02, 0x7a5636, { tp: .25 }); bloc(s, bx-.41, bz-.97, bx+.41, bz+.97); ecran3(M, bx-.10, .96, bz, .98, .56, Math.PI/2, s, { poste: 'dev' }); clavier(M, bx+.20, .79, bz, Math.PI/2); tasseChaude(s, M, bx+.22, .79, bz-.55, A); D.cyl(M, bx+.1, .79, bz+.68, .09, .12, .02, COUL.terre, { tp: -.2 }); D.boule(M, bx+.1, .98, bz+.68, .12, COUL.vert3); siege(s, M, bx+.71, bz, -Math.PI/2, { cote: 1, chaise: nuance(A, .75) }); visite(s, bx+.45, bz+1.42);
      const ex = l-1.35, ez = 4.86; table(M, ex, ez, 1.7, .5, W); bloc(s, ex-.85, ez-.25, ex+.85, ez+.25); for (const [x, c] of [[-.6, 0xdc6f9e], [.62, 0xf2d04a], [.35, 0xe2853a]]) { D.cyl(M, ex+x, .78, ez+.08, .075, .11, .012, COUL.terre, { tp: -.2 }); D.boule(M, ex+x, .95, ez+.08, .09, COUL.vert); D.boule(M, ex+x, 1.04, ez+.10, .045, c); }
      { const P = autour(2.2, 3.2, 1.28, [2.35, 3.05, .55, -.65]); postes(s, M, [P[0], [1.02, 2.2, -Math.PI/2], P[2], P[1], [ex+.52, ez-.62, 0, 'p'], P[3]]); }
      const n = baies(s, M, [0, 1, 2, 3].map(i => [2.05+.66*i, .5]), .62), x0 = 1.74+n*.66, x1 = H ? l-1.8 : Math.min(4.2, l-1.75); comble(s, M, k, x0, Math.min(x1, x0+2), 0, { nu: 1 }); if (H) { D.boite(M, l-1.0, .05, .30, 1.2, .5, .34, .03, W); for (let i = 0; i < 4; i++) { D.cyl(M, l-1.42+i*.28, .55, .3, .08, .12, .012, COUL.terre, { tp: -.2 }); D.boule(M, l-1.42+i*.28, .74, .3, .10, i%2 ? COUL.vert : COUL.vert3); } bloc(s, l-1.6, .1, l-.4, .48); }
      chevalet(s, M, .42, 4.68, .85, h); guirlande(s, M, H ? 1.9 : 1.75, H ? l-1.8 : l-1.85, H ? 2.16 : 1.76, .16); planteVive(s, M, l-.42, 3.75, .8, 1); if (h & 2) coussin(s, M, 2.0, 1.55, 0xe6dcc8, h>>>4);
      { const p = ici(s, 2.6, 1.35, 3.2); vit(s, (t, vif) => { if (vif < .1) return; for (let i = 0; i < 2; i++) { const a = t*(.31+i*.09)+i*3, m = RY(TR(ID, p[0]+Math.sin(a)*(1.5-i*.4), p[1]+.18*Math.sin(t*1.3+i), p[2]+Math.cos(a*1.3)*1.1), a+1.6), b = Math.abs(Math.sin(t*9+i))*1.1; for (const q of [-1, 1]) V.boite(RZ(m, q*b), q*.045, 0, 0, .08, .008, .07, .003, i ? 0x8fc8ff : 0xffc24a); } }); } // two butterflies
    } }
];

// ───────────────────────── One room ─────────────────────────
const amenDe = id => AMENAGEMENTS[LOOK[id].choix[3] % AMENAGEMENTS.length];
const ambDe = (id, a) => a.ambiances[(empreinte(id) >>> 25) % a.ambiances.length];
function salleSession(s) {
  const M = repere(s), a = s.amen, amb = s.amb, h = empreinte(s.id), A = s.accent; D.boite(M, s.l/2, -.1, PROF/2, s.l, .1, PROF, .005, amb.sol, { mat: amb.mat });
  a.fait(s, M, { l: s.l, A, h, W: amb.W, amb, tapis: amb.tapis || nuance(A, .74) }); favori(s, M, LOOK[s.id].favori, a.fav); s.plus = { x: s.postes.reduce((v, q) => v+q.x, 0)/6, z: s.postes.reduce((v, q) => v+q.z, 0)/6 };
}
// Two neighbouring rooms do not have the same layout. Each keeps its own as long as it can: the newest one gives way.
function amenage(sessions) {
  const N = AMENAGEMENTS.length, de = i => sessions[i] && LOOK[sessions[i].id].choix[3]; let change = false;
  for (let tour = 0; tour < 2; tour++) for (let i = 1; i < sessions.length; i++) { if (de(i) !== de(i-1)) continue; const age = j => VISAGES.findIndex(v => v[0] === sessions[j].id), j = age(i) >= age(i-1) ? i : i-1, L = LOOK[sessions[j].id], pris = new Set(sessions.map((_, q) => q !== j && de(q))); let c = L.choix[3]; const proche = v => v === de(j-1) || v === de(j+1);
    for (let q = 1; q <= N; q++) { const v = (L.choix[3]+q) % N; if (!pris.has(v)) { c = v; break; } if (c === L.choix[3] && !proche(v)) c = v; } L.choix[3] = c; const m = VISAGES.find(v => v[0] === sessions[j].id); if (m) m[4] = c; change = true; }
  return change;
}
