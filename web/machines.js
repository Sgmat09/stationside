// The engine room (#machines): reactor, fans, gauges, memory crates, disks, network and robot mechanics, at the pace of the PC.
// Read before studio.js: nothing is called at load time,
// everything happens in the module's functions (frame of a room, D: fixed scenery, V: what moves, as in salles.js).
//
// WHAT THE OTHER MODULES MAY CALL: the MACHINES object (places in the world, in metres; rebuilt at each batis()).
//   MACHINES.pile         { x, z, l, p, haut, plafond }: centre on the floor of the stack of crates, its width, its depth, its current height and that of the
//                         gantry. The stack follows PC.mem by itself (24 crates at 96 %): nothing to stack yourself.
//   MACHINES.retenir      three places { x, z, r } at the foot of the stack, facing it, for those who hold it back.
//   MACHINES.reacteur     { x, y, z, r }: the heart of the reactor.   MACHINES.jauges: [processor, graphics card, memory, network], places { x, z, r } behind each.
//   MACHINES.mecanos      the four mechanics (ordinary robots of persos; id '#mecano'), living their life as long as nobody takes them.
//   MACHINES.occupe(n, scene)  lends the n mechanics closest to the stack: scene(p, i) returns a generator (yield* aller(p, …)). Returns the list of
//                         those taken. Once the scene is over, each goes back to its life: nothing to put back.
//   p.pose = 'retient'    during a scene, pose of a mechanic's arms: 'retient' (arms up against the stack), 'arrose', 'vanne', 'eponge', 'astique',
//                         'regle', 'joie', or null. The water jet, the wrench and the cloth are drawn with the pose.
//   MACHINES.tremble      0 to 1: the stack sways (to be set back to 0; comes back gently).
//   MACHINES.alerte       0 to 1: the four beacons of the room turn (to be set back to 0).
'use strict';
const vuM = what => (CONTRACT.settings.engine_room || {})[what] !== false;   // shown in the room? (options.js: processor, graphics, memory, disks, space, network)
const MACHINES = { pile: { x: 0, z: 0, l: 1.1, p: .96, haut: 0, plafond: 3.3 }, retenir: [], reacteur: { x: 0, y: 1.6, z: 0, r: .5 }, jauges: [], mecanos: [], tremble: 0, alerte: 0,
  occupe(n, scene) { const P = MACHINES.pile, L = MACHINES.mecanos.filter(p => persos.includes(p) && !p.scene).sort((a, b) => Math.hypot(a.x-P.x, a.z-P.z)-Math.hypot(b.x-P.x, b.z-P.z)).slice(0, n), pris = []; L.forEach((p, i) => { p.poste = p.pose = p.poseVie = p.garde = null; p.lieu = 'route'; if (confie(p, descend(p, scene(p, i)))) pris.push(p); }); return pris; } };

function* descend(p, scene) { if (p.siege) { yield* lever(p); p.assis = 0; } yield* scene; }   // sitting or on its charger: gets off it first
let vieMeca, ficheMachines;                          // the life of a mechanic and the panel of the room, called by studio.js
{ // the rest is not seen by the other files
// ───────────────────────── Plan of the room (frame of the room: x from 0 to 15,4, z from 0 to 5.2) ─────────────────────────
const MA = {
  coeur: [6, 2.35], ventilos: [[2.95, 1.02], [8.52, 1.02]], cadrans: [2.95, 8.55, 10.45], zc: 4.56, trappe: 10.06, pile: 11.10, zp: 2.6, montees: [1.45, 6.92, 7.30, 11.45], etabli: [.48, 3.95], siege: [7.12, 4.55],
  id: [0x4b8be0, 0x9a78e6, 0x2fb7a3], couches: [0x4b8be0, 0x4b8be0, 0x2fb7a3, 0xe5b53a, 0xe88a35, 0xd9483e], kc: 1.15, hc: .4485, max: 24,
  baie: [13.72, 1.0], borne: 12.98, tubes: [14.55, 4.36], idD: 0xe88a35, idR: 0xd9609a, recu: 0x46b8ff, envoi: 0xffa24a
};
// Alphabet of 3 cells by 5, one row per digit (4 = left cell, 2 = middle, 1 = right); each sign becomes a few bars
const SIGNES = (() => {
  const G = { A: 25755, B: 65656, C: 74447, D: 65556, E: 74647, '\u00c9': 74647, F: 74644, G: 74557, H: 55755, I: 72227, J: 11157, K: 55655, L: 44447, M: 57755, N: 65555, O: 75557, P: 65644, Q: 75571, R: 65655, S: 74717, T: 72222, U: 55557, V: 55552, W: 55775, X: 55255, Y: 55222, Z: 71247,
    0: 75557, 1: 26227, 2: 71747, 3: 71717, 4: 55711, 5: 74717, 6: 74757, 7: 71111, 8: 75757, 9: 75717, '%': 51245, "'": 22000, '-': '00700', '.': '00002', ',': '00024', ':': '02020', '/': 11244, '\u2193': 22272, '\u2191': 27222, ' ': '00000' }, S = {};
  for (const c in G) { const R = [...String(G[c])].map(Number), plein = (x, y) => x >= 0 && x < 3 && y >= 0 && y < 5 && !!(R[y] & (4 >> x)), vu = new Set(), L = [];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) { if (!plein(x, y) || vu.has(y*3+x)) continue; let a = x, b = x, h = y, k = y; while (plein(a-1, y)) a--; while (plein(b+1, y)) b++; while (plein(x, h-1)) h--; while (plein(x, k+1)) k++; if (b-a >= k-h) { h = k = y; } else a = b = x; for (let j = h; j <= k; j++) for (let i = a; i <= b; i++) vu.add(j*3+i); L.push([(a+b+1)/2-1.5, 2.5-(h+k+1)/2, b-a+1, k-h+1]); }
    if (c === '\u00c9') L.push([.35, 3.7, 1.7, .8]); S[c] = L; }
  return S;
})();
// The signs that can be drawn: capitals, an accented letter without its own sign shown bare, an unknown sign skipped
const signes = mots => [...String(mots).toUpperCase().replace(/\u2019/g, "'")].map(c => SIGNES[c] || SIGNES[c.normalize('NFD')[0]]).filter(Boolean);
function ecrit(d, m, mots, u, hex, e = 0, uy = u, large = 0) { // centred, in the x, y plane of m; u = size of a cell; large = width not to exceed (0: none)
  const L = signes(mots), k = large ? Math.min(1, large/((L.length*4-1)*u)) : 1; u *= k; uy *= k;
  let x = -(L.length*4-1)*u/2+1.5*u; for (const q of L) { for (const [a, b, l, h] of q) d.b.met(TR(m, x+a*u, b*uy, 0), l*u*.5, h*uy*.5, .014, .006, hex, e); x += 4*u; }
}
// A word drawn in 3D: its translation, or the English one when a letter has no sign here (another alphabet)
const dessinable = (mot, anglais) => signes(mot).length === [...String(mot)].length ? mot : anglais;
MACHINES.dessinable = dessinable; MACHINES.ecrit = ecrit;                              // for the other modules (alerte.js)
const penche = (M, x, y, z, ry, a = .72) => RX(RY(TR(M, x, y, z), ry), -a);      // a plane facing us, x to the right and y upwards
const rondA = (d, m, z, r, h, b, hex, o = 0) => d.cyl(m, 0, -h/2, z, r, h, b, hex, { rx: Math.PI/2, ...o });
// In-between colours, by sixteenths: few different shades, so nothing to recompute
const melC = (a, b, k) => { k = Math.round(borne(k, 0, 1)*16)/16; const f = d => Math.round(mel(a >> d & 255, b >> d & 255, k)) << d; return f(16) | f(8) | f(0); };
const teinteCharge = v => v < .5 ? melC(0x3f9cff, 0x35e6e0, doux(.15, .4, v)) : v < .72 ? melC(0x35e6e0, 0xffc02e, doux(.5, .64, v)) : melC(0xffc02e, 0xff5418, doux(.72, .9, v));
const lum = (a, b, r, hex, e) => { V.membre(ID, a, b, r, hex); V.s.d[(V.s.n-1)*PAS+19] = e; };      // a line that glows

function picto(d, m, quoi, k, hex, e) { // 0: chip · 1: graphics card · 2: memory stick
  const B = (x, y, l, h, c = hex, z = 0, f = e) => d.b.met(TR(m, x*k, y*k, z), l*k/2, h*k/2, .012, .008, c, f), n = 0x0e151f;
  if (quoi === 0) { B(0, 0, .70, .70); B(0, 0, .42, .42, n, .008, 0); B(0, 0, .20, .20, hex, .014); for (const a of [-.22, 0, .22]) { B(a, .44, .09, .16); B(a, -.44, .09, .16); B(.44, a, .16, .09); B(-.44, a, .16, .09); } }
  else if (quoi === 1) { B(.04, .04, 1.10, .58); B(-.56, -.02, .08, .86); B(0, -.30, .66, .10); for (const a of [-.20, .30]) { rondA(d, TR(m, a*k, .04*k, .012), 0, .21*k, .024, .004, n); rondA(d, TR(m, a*k, .04*k, .022), 0, .08*k, .024, .004, hex, { e }); } }
  else { B(0, .06, 1.24, .44); for (const a of [-.42, -.14, .14, .42]) B(a, .10, .19, .25, n, .008, 0); for (let i = 0; i < 7; i++) if (i !== 3) B(-.51+i*.17, -.23, .10, .14); }
}

// ───────────────────────── The fixed scenery ─────────────────────────
let postesM = null, tiretsM = [], vannesM = [], cadransM = [], ventM = [], matM = null, disquesM = [], borneM = null;       // recomputed at each batis()
const teintesArc = [];
function tuyaux(d, M, plus, hex, e) { // the same piping, cold in the scenery, then red on top when the station heats up
  const E = e === undefined ? null : e, tube = (a, b, r) => { d.membre(M, a, b, r+plus, hex); if (E !== null) d.s.d[(d.s.n-1)*PAS+19] = E; };
  tube([.35, .50, .24], [15.1, .50, .24], .10); tube([.35, .78, .22], [15.1, .78, .22], .075); for (const a of [-.45, .45]) tube([6+a, .36, 1.35], [6+a, .50, .24], .12);
  for (const x of MA.montees) { tube([x, .50, .24], [x, 1.68, .20], .115); tube([x, 1.68, .20], [x, 1.68, -.42], .115); tube([x, 1.68, -.42], [x, .12, -1.60], .115); }
}
function batisMachines(s) {
  const M = matM = repere(s), [cx, cz] = MA.coeur, C = TR(M, cx, 0, cz), F = { fin: 1 }, B = (x, y, z, l, h, p, r, c, o) => D.boite(M, x, y, z, l, h, p, r, c, o), w = (x, z, r, plus) => ({ x: s.x+x, z: s.z+z, r, ...plus });
  if (!teintesArc.length) for (let i = 0; i < 28; i++) teintesArc.push(teinteCharge((i+.5)/28));
  // the reactor: base, posts, crown, glass
  D.cyl(C, 0, 0, 0, 1.95, .024, .004, 0xe5b53a, { mat: 12 }); D.cyl(C, 0, .024, 0, 1.73, .006, .002, 0x4a5563); D.cyl(C, 0, 0, 0, 1.30, .24, .05, 0x3d4a5b); D.cyl(C, 0, .24, 0, 1.17, .30, .05, 0x7d8da1); D.cyl(C, 0, .34, 0, 1.19, .08, .02, 0xe0954a); D.cyl(C, 0, .54, 0, .95, .15, .04, 0x323d4c);
  for (let i = 0; i < 10; i++) D.boite(RY(C, i*.6283+.2), 0, .05, 1.22, .24, .26, .20, .04, i%2 ? 0x55677d : 0x6d7d92);
  for (const a of [1.18, -1.18, 2.45, -2.45]) { const m = RY(C, .5+a); D.membre(m, [0, .40, 1.10], [0, 1.55, 1.00], .085, 0x8b9bad); D.membre(m, [0, 1.55, 1.00], [0, 2.86, .74], .085, 0x8b9bad); D.boite(m, 0, .36, 1.12, .30, .34, .24, .05, 0xe0954a, F); D.boite(m, 0, 1.44, 1.02, .22, .24, .22, .05, 0x55677d, F); }
  D.cyl(C, 0, 2.66, 0, .80, .16, .04, 0x323d4c); D.cyl(C, 0, 2.82, 0, .92, .22, .06, 0x8b9bad); D.cyl(C, 0, 2.89, 0, .94, .07, .02, 0xe0954a); D.cyl(C, 0, 3.04, 0, .74, .20, .05, 0x6d7d92, { tp: .35 }); D.cyl(C, 0, 3.24, 0, .34, .14, .04, 0x3d4a5b);
  for (let i = 0; i < 4; i++) { const m = RY(C, .5+i*1.5708+.78); D.cyl(m, 0, 2.98, .72, .13, .32, .03, 0x55677d); D.cyl(m, 0, 3.27, .72, .15, .05, .02, 0x2b3747); }
  vitres.cyl(C, 0, .69, 0, .74, 1.97, .04, 0xa8e2ff, { e: .07 }); blocRond(s, cx, cz, 1.35); Object.assign(MACHINES.reacteur, { x: s.x+cx, z: s.z+cz });
  // two giant fans, their name painted on the floor
  ventM = MA.ventilos.map(([x, z], i) => { if (!vuM(i ? 'graphics' : 'processor')) return null; const P = penche(M, x, .96, z, .28), c = MA.id[i]; B(x, 0, z-.28, 1.5, .56, .72, .06, 0x3d4a5b); for (const a of [-1, 1]) B(x+a*.95, 0, z-.05, .22, .95, .50, .06, 0x55677d, F); rondA(D, P, -.17, 1.07, .34, .06, 0x46546a); rondA(D, P, .005, .95, .02, .004, 0x111823);
    for (let k = 0; k < 26; k++) { const m = RZ(P, k*Math.PI/13); D.boite(m, 0, .93, .08, .262, .13, .24, .03, k%13 === 6 ? 0xf0e6d2 : c, F); } for (const a of [.78, 2.35]) D.boite(RZ(P, a), 0, -.95, .215, .035, 1.9, .02, .008, 0x2b3747); bloc(s, x-1.05, .2, x+1.05, z+.80, .15); return { P, i }; }).filter(Boolean);
  const auSolM = (x, z) => RX(TR(M, x, .012, z), -Math.PI/2), blanc = 0xe8eef4; if (vuM('processor')) ecrit(D, auSolM(2.62, 2.06), dessinable(T('PROCESSOR'), 'PROCESSOR'), .046, blanc, .30, .066, 1.8); if (vuM('graphics')) { const [g1, ...g2] = dessinable(T('GRAPHICS CARD'), 'GRAPHICS CARD').split(' '); ecrit(D, auSolM(8.46, 1.88), g1, .042, blanc, .30, .058, 1.6); ecrit(D, auSolM(8.46, 2.22), g2.join(' '), .042, blanc, .30, .058, 1.6); }
  // three dials at the edge, facing us; the robots lean on them from behind
  cadransM = MA.cadrans.map((x, i) => { if (!vuM(['processor', 'graphics', 'memory'][i])) return null; const m = penche(M, x, .84, MA.zc, .10), c = MA.id[i]; B(x, 0, MA.zc-.02, .86, .55, .56, .06, 0x3d4a5b); D.boite(m, 0, -.75, -.16, 1.50, 1.50, .16, .14, c, F); D.boite(m, 0, -.70, -.08, 1.40, 1.40, .13, .13, 0x2b3747, F); rondA(D, m, .035, .65, .05, .015, 0x55677d); rondA(D, m, .048, .61, .05, .01, 0x0e151f); const S = [];
    for (let k = 0; k < 28; k++) { const q = TR(RZ(m, mel(2.2, -2.2, (k+.5)/28)), 0, .52, .078); S.push(q); D.b.met(q, .045, .066, .006, .004, 0x243143, .25); } picto(D, TR(m, 0, .20, .082), i, .25, c, .75); for (const a of [-.42, 0, .42]) D.cyl(TR(m, a, .70, -.10), 0, 0, 0, .05, .06, .015, a ? 0xe0954a : 0xd9574e); bloc(s, x-.74, 3.86, x+.74, 5, .13);
    return { m, S, mots: '', n: -2, v: 0 }; });
  // energy runs on the floor, from the reactor to each machine
  tiretsM = [[4.35, 3.15, 3.35, 3.72], [7.55, 3.30, 8.15, 3.72], [7.72, 2.75, 9.50, 3.45], [9.50, 3.45, 10.1, 3.72], [4.42, 1.75, 3.85, 1.55], [7.60, 1.70, 8.05, 1.55]].filter((_, i) => vuM(['processor', 'graphics', 'memory', 'memory', 'processor', 'graphics'][i])).map(([a, b, c, d]) => { const L = Math.hypot(c-a, d-b), m = RY(TR(M, (a+c)/2, 0, (b+d)/2), Math.atan2(c-a, d-b)); D.boite(m, 0, .002, 0, .17, .014, L, .004, 0x27323f); return { m, L }; });
  // the memory: gantry, hatch and graduated upright
  const z = MA.zp, xt = MA.trappe, xp = MA.pile; if (vuM('memory')) { for (const x of [9.52, 11.80]) { B(x, 0, z, .17, 3.3, .17, .03, 0xe5b53a); B(x, 0, z, .24, .12, .80, .03, 0x3d4a5b); for (const a of [-1, 1]) D.membre(M, [x, .75, z], [x, .08, z+a*.36], .035, 0x8fa0b2); bloc(s, x-.10, z-.38, x+.10, z+.38, .1); }
  B(10.66, 3.30, z, 2.52, .22, .24, .04, 0xe5b53a); B(10.66, 3.31, z+.125, 2.4, .05, .02, .005, 0x2b3747); const E = penche(M, 10.72, 3.33, z+.30, .02, .45); D.boite(E, 0, -.24, -.05, 2.20, .52, .08, .06, 0x1d2733, F); D.boite(E, 0, -.27, -.08, 2.28, .58, .07, .07, MA.id[2], F); ecrit(D, TR(E, .17, -.035, 0), dessinable(T('MEMORY'), 'MEMORY'), .055, blanc, .75, .055, 1.55); picto(D, TR(E, -.86, -.01, 0), 2, .30, MA.id[2], .8);
  B(xt, 0, z, .84, .016, .74, .004, 0xe5b53a, { mat: 12 }); B(xt, .016, z, .66, .006, .56, .002, 0x10161f); bloc(s, xt-.36, z-.32, xt+.36, z+.32, .15); B(xp, 0, z, 1.24, .05, 1.08, .015, 0x55677d); B(xp, .05, z, 1.16, .008, 1.0, .002, 0x323d4c); bloc(s, xp-.58, z-.52, xp+.58, z+.52, .22);
  B(9.52, .30, z+.105, .11, 2.86, .05, .02, 0x141b26); for (const [f, c] of [[.25, blanc], [.5, blanc], [.75, 0xffc02e], [.9, 0xff5418]]) B(9.46, .32+f*2.8, z+.12, .27, .03, .05, .008, c, { e: .7 });
  }
  Object.assign(MACHINES.pile, { x: s.x+xp, z: s.z+z }); MACHINES.retenir = [w(10.86, 3.44, Math.PI), w(11.42, 3.44, Math.PI), w(10.32, 3.40, Math.atan2(.76, -.80))];
  // piping: along the back wall, then over it, towards the rooms
  tuyaux(D, M, 0, 0x7d8da1); for (const x of MA.montees) { D.cyl(M, x, .92, .22, .15, .09, .02, 0xe0954a); D.cyl(M, x, 1.36, .21, .15, .09, .02, 0x55677d); } for (let x = .9; x < 15; x += 1.52) B(x, .40, .20, .07, .52, .22, .02, 0x46546a);
  // two valves at the foot of the reactor
  vannesM = [-.98, 1.28].map(a => { const m = RY(C, a); D.membre(m, [0, .45, 1.05], [0, .84, 1.30], .055, 0x7d8da1); D.membre(m, [0, .84, 1.30], [0, .84, 1.42], .04, 0x8fa0b2); return { m: TR(m, 0, .84, 1.46), a: 0 }; });
  // the workshop: bench, vice, cans; the pads where one recharges; two tanks
  const [ex, ez] = MA.etabli; B(ex, .66, ez, .70, .08, 1.60, .03, COUL.bois); for (const a of [-.68, .68]) B(ex, 0, ez+a, .58, .66, .08, .02, 0x3d4a5b); B(ex, .20, ez, .56, .05, 1.36, .015, 0x73849a); B(ex, .25, ez-.35, .40, .28, .42, .03, 0xc8443a); B(ex, .25, ez+.32, .36, .22, .36, .03, 0x5b8cc0); B(ex+.08, .74, ez, .26, .12, .18, .02, 0x4b8be0); B(ex+.08, .86, ez-.055, .24, .08, .05, .01, 0x3d4a5b); B(ex+.08, .86, ez+.055, .24, .08, .05, .01, 0x3d4a5b); D.membre(M, [ex-.1, .77, ez+.45], [ex+.15, .77, ez+.62], .022, 0xc9d3de); D.boule(M, ex-.12, .77, ez+.44, .045, 0xc9d3de); B(ex-.05, .74, ez-.55, .40, .20, .24, .03, 0xd9574e); D.membre(M, [ex-.2, .98, ez-.55], [ex+.1, .98, ez-.55], .015, 0x2b3747); bloc(s, .1, ez-.82, ex+.36, ez+.82);
  for (const [x, zz, c] of [[.42, 2.98, 0xe0954a]]) { D.cyl(M, x, 0, zz, .20, .52, .03, c); D.cyl(M, x, .16, zz, .205, .04, .01, 0xf3f0e6); D.cyl(M, x, .52, zz, .06, .03, .01, 0x2b3747); }
  for (let i = 0; i < 3; i++) { const x = .50+i*.56; D.cyl(M, x, 0, .62, .25, .045, .012, 0x3d4a5b); D.cyl(M, x, .045, .62, .20, .006, .002, 0x3f9a68, { e: .5 }); D.cyl(M, x, .052, .62, .16, .004, .001, 0x232c3a); B(x, 0, .30, .30, .95, .08, .03, 0x55677d); B(x, .66, .345, .16, .10, .02, .008, 0x6fe0ff, { e: .7 }); }
  for (const [x, c] of [[10.42, 0xc9d3de], [11.12, 0x8fb4d8]]) { D.cyl(M, x, 0, .82, .30, 1.22, .10, c); D.cyl(M, x, .30, .82, .31, .07, .02, 0x4b8be0); D.cyl(M, x, 1.22, .82, .12, .10, .03, 0x55677d); D.membre(M, [x, 1.28, .82], [x, 1.28, .30], .04, 0x8fa0b2); } bloc(s, 10.1, .3, 11.45, 1.15);
  const [sx, sz] = MA.siege; caisseEn(D, RY(TR(M, sx, 0, sz), .15), 0x8a9bb0, 1.12); B(sx-.52, 0, sz+.12, .34, .22, .24, .04, 0xd9574e, { ry: .3 }); B(sx-.52, .22, sz+.12, .35, .03, .25, .01, 0xeef1f4, { ry: .3 }); bloc(s, sx-.25, sz-.22, sx+.25, sz+.22, .15);
  for (const [x, c] of [[4.62, 0xd9574e], [4.92, 0xd9574e]]) { D.cyl(M, x, 0, 4.78, .10, .46, .04, c); D.cyl(M, x, .46, 4.78, .04, .07, .01, 0x2b3747); D.membre(M, [x, .50, 4.78], [x+.10, .36, 4.88], .015, 0x2b3747); }
  // the disks: a rack against the wall, a spinning platter for each (four at most, smaller when there are many)
  if (!vuM('disks')) disquesM = []; else { const [bx, bz] = MA.baie, L = PLAN.baie.length ? PLAN.baie : [''], pas = Math.min(1.44, 3.04/L.length), k = Math.min(1, pas/1.36), l = pas*L.length; B(bx, 0, bz-.42, l-.1, .34, .62, .05, 0x3d4a5b); B(bx, .34, bz-.50, l-.3, .90, .30, .05, 0x55677d);
    const anciens = disquesM; disquesM = L.map((nom, i) => { const av = anciens.find(q => q.nom === nom), du = etat && etat.pc.disques.find(d => d.nom === nom);   // rebuilt on the way, the rack does not start again from zero
      const m = penche(M, bx+(i-(L.length-1)/2)*pas, .22+.90*k, bz, .10, .50).map((v, j) => j < 9 ? v*k : v), p = TR(m, 0, .14, 0), lettres = nom.replace(/ /g, ''); D.boite(m, 0, -.98, -.16, 1.30, 1.96, .16, .13, MA.idD, F); D.boite(m, 0, -.93, -.08, 1.20, 1.86, .13, .11, 0x2b3747, F); rondA(D, p, .040, .52, .05, .015, 0x55677d); rondA(D, p, .052, .48, .05, .01, 0x0e151f);
      ecrit(D, TR(m, 0, .80, .075), lettres, Math.min(.042, .30/Math.max(2, lettres.length)), blanc, .75); D.cyl(TR(m, .47, -.40, .06), 0, 0, 0, .075, .05, .015, 0x8fa0b2, { rx: Math.PI/2 }); return { m, p, nom, n: -2, mots: '', v: av ? av.v : du ? du.part/100 : 0, a: av ? av.a : i*2, b: av ? av.b : i }; });
    ecrit(D, auSolM(12.75, 2.05), dessinable(T('DISKS'), 'DISKS'), .040, blanc, .30, .066); bloc(s, bx-l/2, .3, bx+l/2, 1.62, .15); }
  // the network: a screen at the edge, like the gauges, and two tubes where packets travel: what comes in goes down, what goes out goes up
  if (!vuM('network')) borneM = null; else { const x = MA.borne, m = penche(M, x, .84, MA.zc, .10); B(x, 0, MA.zc-.02, .86, .55, .56, .06, 0x3d4a5b); D.boite(m, 0, -.75, -.16, 1.62, 1.50, .16, .14, MA.idR, F); D.boite(m, 0, -.70, -.08, 1.52, 1.40, .13, .13, 0x2b3747, F); D.boite(m, 0, -.60, .02, 1.34, .98, .05, .06, 0x0e151f, F); ecrit(D, TR(m, 0, .52, .075), dessinable(T('NETWORK'), 'NETWORK'), .046, blanc, .75); ecrit(D, TR(m, 0, -.45, .085), dessinable(T('MB/S'), 'MB/S'), .030, 0x8fa9c4, .7); for (const a of [-.42, 0, .42]) D.cyl(TR(m, a, .70, -.10), 0, 0, 0, .05, .06, .015, a ? 0xe0954a : 0xd9574e); bloc(s, x-.80, 3.86, x+.80, 5, .13);
    const [tx, tz] = MA.tubes; B(tx, 0, tz, 1.12, .46, .62, .07, 0x3d4a5b); B(tx, .40, tz, 1.18, .08, .68, .03, MA.idR); B(tx, 1.68, tz, 1.12, .20, .56, .07, 0x55677d); B(tx, 1.86, tz, .60, .10, .36, .04, 0x3d4a5b); D.membre(M, [tx+.2, 1.9, tz], [tx+.2, 2.32, tz], .025, 0x8fa0b2);
    for (const a of [-1, 1]) { const X = tx+a*.27; for (const y of [.48, 1.62]) D.cyl(M, X, y, tz, .21, .07, .02, 0x8b9bad); vitres.cyl(M, X, .52, tz, .17, 1.13, .02, 0xbfe6ff, { e: .10 }); ecrit(D, TR(M, X, .23, tz+.315), a < 0 ? '↓' : '↑', .046, a < 0 ? MA.recu : MA.envoi, .9); } D.membre(M, [x+.75, .10, tz-.1], [tx-.5, .10, tz-.1], .05, 0x2b3747); bloc(s, tx-.58, tz-.33, tx+.58, tz+.33, .13);
    borneM = { m, tx, tz, f: borneM ? borneM.f : [0, 0], n: ['', ''] }; }
  gyros = [[.36, 1.52, .02], [6.95, 1.52, .02], [11.72, 1.52, .02], [15.1, 1.52, .02], ...(vuM('memory') ? [[11.80, 3.30, z]] : [])].map(([x, y, a]) => { D.cyl(M, x, y, a, .11, .06, .015, 0x2b3747); return pt(M, x, y+.12, a); });
  // where the mechanics go
  const [X, Z] = [cx, cz], tour = (a, r, o) => w(X+Math.sin(a)*r, Z+Math.cos(a)*r, a+Math.PI, o);
  MACHINES.jauges = [...MA.cadrans, MA.borne].filter((_, i) => vuM(['processor', 'graphics', 'memory', 'network'][i])).map(x => w(x, 3.44, 0)); postesM = { regle: MACHINES.jauges, vanne: [tour(-.98, 2.0, { vanne: 0 }), tour(1.28, 2.0, { vanne: 1 })], arrose: [tour(.10, 2.22), tour(-.44, 2.22)], astique: [tour(-1.42, 1.80), tour(.72, 1.80), ...[['processor', 2.85, 2.28], ['graphics', 8.5, 2.28], ['disks', MA.baie[0]-.5, 2.10]].filter(q => vuM(q[0])).map(q => w(q[1], q[2], Math.PI))], pile: vuM('memory') ? [w(10.20, 3.42, 1.9)] : [], etabli: [w(1.20, 3.95, -Math.PI/2)],
    assis: [w(sx, sz, .30, { ax: s.x+sx-.05, az: s.z+sz-.55, haut: .13 })], dort: [0, 1, 2].map(i => w(.50+i*.56, .62, .35, { ax: s.x+.50+i*.56, az: s.z+1.05, haut: .05 })), veille: [tour(.30, 2.15), w(3.7, 3.35, 2.75), w(8.6, 3.35, 2.5), w(1.7, 2.9, -2.6)] };
}
let gyros = [];

// ───────────────────────── The mechanics ─────────────────────────
const MODES = { nuit: { v: .8 }, tranquille: { v: 1.0 }, normal: { v: 1.4 }, charge: { v: 2.2 }, fond: { v: 2.8 } };
const modeM = () => etat.pc.nuit ? 'nuit' : etat.pc.regime;
// What each one feels like doing, by use of the PC: at the earliest in the list, drawn at random among those with a free place
const ENVIES = {
  nuit: i => i ? ['dort'] : ['veille'], tranquille: i => [['assis'], ['astique'], ['regle', 'pile', 'astique'], ['dort']][i],
  normal: i => [['regle', 'astique', 'pile'], ['astique', 'regle', 'etabli'], ['regle', 'pile', 'astique'], ['etabli', 'assis', 'astique']][i],
  charge: i => [['regle', 'regle', 'vanne'], ['regle', 'pile', 'astique'], ['vanne', 'regle'], ['etabli', 'regle', 'vanne']][i], fond: i => i < 2 ? ['arrose', 'arrose', 'arrose', 'regle'] : ['vanne', 'vanne', 'regle'] };
const DUREES = { regle: [2.5, 3.5], astique: [5, 6], pile: [3, 3], etabli: [5, 5], assis: [14, 14], vanne: [3, 2.5], arrose: [4.5, 3], dort: [30, 20], veille: [5, 4] };
const COURT = { nuit: 1, tranquille: 1.6, normal: 1, charge: .6, fond: .9 };
function rendPoste(p) { p.poste = null; p.pose = p.poseVie = null; }
const poseM = (p, x) => { p.pose = p.poseVie = x; };
const occupeM = q => MACHINES.mecanos.some(p => p.poste === q && !p.scene);
function tacheM(p, mode) { const L = ENVIES[mode](p.rang); for (let k = 0; k < 8; k++) { const quoi = L[Math.floor(p.al()*L.length)], P = postesM[quoi], n = P.length, d = Math.floor(p.al()*n); for (let j = 0; j < n; j++) { const q = P[(d+j) % n]; if ((q !== p.dernier || n === 1 || k > 3) && !occupeM(q)) return [quoi, q]; } } return null; }
vieMeca = function* (p) {
  rendPoste(p); let direct = p.neuf; p.neuf = false;
  for (;;) {
    if (!postesM || !salle('#machines')) { yield; continue; }
    const mode = modeM(), tant = () => modeM() === mode; let c = null;
    if (p.garde && ENVIES[mode](p.rang).includes(p.garde)) c = postesM[p.garde].filter(q => !occupeM(q) && Math.hypot(q.x-p.x, q.z-p.z) < .9).map(q => [p.garde, q])[0]; if (c) direct = true; p.garde = null;   // the studio has just been rebuilt: it was already there
    c = c || tacheM(p, mode); if (!c) { yield* attendre(p, .6, tant); continue; }
    const [quoi, q] = c, v = MODES[mode].v, monte = q.haut !== undefined; if (p.siege === q) direct = true;   // already there
    p.lieu = 'route'; p.poste = p.dernier = q;   // booked at once: another one would take it while this one gets up
    if (p.siege && p.siege !== q) { yield* lever(p); p.assis = 0; } p.mode = 'debout';
    if (direct) { p.x = q.x; p.z = q.z; p.r = q.r; if (monte) { p.siege = q; p.y = q.haut; } }
    else { if (!(yield* aller(p, monte ? q.ax : q.x, monte ? q.az : q.z, { v, tant }))) { rendPoste(p); yield; continue; } yield* tourner(p, q.r); if (monte) { p.siege = q; const x = p.x, z = p.z; let t = 0; while (t < 1) { t = Math.min(1, t+p.dt/.7); const k = doux(0, 1, t); p.x = mel(x, q.x, k); p.z = mel(z, q.z, k); yield; } } }
    p.garde = quoi; poseM(p, quoi === 'pile' ? 'note' : quoi); const [a, b] = DUREES[quoi]; yield* attendre(p, (a+p.al()*b)*COURT[mode]*(direct ? .4+p.al()*.6 : 1), tant); direct = false;
    if (mode === 'fond' && p.al() < .45) { poseM(p, 'eponge'); if (p.al() < .3 && !p.bulle) bulle(p, T('So hot!'), 'ok', 1.8); yield* attendre(p, 1.7, tant); }
    if (p.siege && ENVIES[mode](p.rang).length === 1) while (tant()) yield* attendre(p, 5, tant);   // nothing else to do: it stays there
    rendPoste(p); p.garde = null; yield;
  }
};
function creeMecanos() {
  MACHINES.mecanos = [[0xe0954a, 0xffc52e], [0x4b8be0, 0xf4f1e8], [0x67b05a, 0xff8a3c], [0xd9574e, 0xffc52e]].map(([haut, casque], rang) => { const s = salle('#machines'), p = new Perso('robot', s.x+1.5+rang*.8, s.z+3.0, 0, { haut, corps: 0xe9e4d6, casqueM: casque }); p.id = '#mecano'; p.rang = rang; p.lieu = 'route'; p.neuf = true; p.bg = [.29, .5, .05]; p.bd = [-.29, .5, .05]; p.bi = p.bt = 0; return ajoute(p); });
}
// Arms, lean and head, on top of a robot's ordinary pose (just computed)
function poseMeca(p, dt) {
  if (p.scene && p.pose && p.pose === p.poseVie) rendPoste(p); const x = p.v > .08 ? null : p.pose, t = p.t, n = p.n; p.y += ((p.siege && p.siege.haut || 0)-p.y)*(1-Math.exp(-dt*7)); p.eteint = x === 'dort' && !!p.siege; if (p.scene && !x && p.y < .01) { p.actif = false; for (let i = 0; i < 3; i++) { p.bg[i] = p.mg[i]; p.bd[i] = p.md[i]; } p.bi = p.incl; p.bt = p.tangage; return; }
  let gx = .29, gy = .50, gz = .05, dx = -.29, dy = .50, dz = .05, inc = 0, tan = 0, reg = 0; const C = Math.cos, S = Math.sin;
  if (p.v > .08) { const a = S(p.ph*1.3)*.16*doux(.8, 2.4, p.v); gy = .54; gz = a; dy = .60; dz = -a+.08; inc = borne(p.v*.10, 0, .30); }
  else if (x === 'regle') { gx = .20+.04*S(t*2.1+n); gy = .80+.05*S(t*3.3); gz = .36; dx = -.18+.06*S(t*1.7+n); dy = .80+.06*S(t*4.1+1); dz = .36; inc = .12; tan = .22; reg = .35*S(t*.9); }
  else if (x === 'astique') { dx = -.02+.20*S(t*6); dy = .70+.15*C(t*6); dz = .40; gx = .27; gy = .46; gz = .16; inc = .10; tan = .05; reg = -.18*S(t*6); }
  else if (x === 'vanne') { const a = p.tour || 0; gx = .21*C(a); gy = .72+.21*S(a); gz = .42; dx = -gx; dy = .72-.21*S(a); dz = .42; inc = .14+.05*S(a*2); }
  else if (x === 'arrose') { const b = .06*S(t*1.6); gx = .06+b; gy = .60; gz = .40; dx = -.10+b*.5; dy = .56; dz = .22; inc = -.10+.02*S(t*19); reg = b*2; }
  else if (x === 'eponge') { dx = -.10+.10*S(t*6.5); dy = 1.02; dz = .25; gx = .28; gy = .46; gz = .14; tan = -.14; inc = -.06; }
  else if (x === 'retient') { const b = .025*S(t*13+n); gx = .22; gy = .98+b; gz = .38; dx = -.22; dy = .98-b; dz = .38; inc = .26; tan = -.22; reg = .3*S(t*2+n); }
  else if (x === 'joie') { gx = .34+.08*S(t*7); gy = 1.10; gz = .05; dx = -.34+.08*S(t*7); dy = 1.10; dz = .05; tan = -.12; inc = -.04; }
  else if (x === 'note') { gx = .10; gy = .70; gz = .32; dx = -.08+.05*S(t*5); dy = .76; dz = .34; tan = (t*.3+n) % 1 < .5 ? .22 : -.22; }
  else if (x === 'etabli') { gx = .13; gy = .66; gz = .40; dx = -.06; dy = .68+.03*S(t*9); dz = .42; inc = .16; tan = .20; }
  else if (x === 'assis') { const c = (t*.09+n*.3) % 1, l = doux(.30, .36, c)*(1-doux(.48, .54, c)); gx = .25; gy = .42; gz = .20; dx = mel(-.22, -.05, l); dy = mel(.50, .86, l); dz = mel(.28, .30, l); tan = -.18*l; reg = c > .6 && c < .85 ? .6*S((c-.6)*12.5) : 0; inc = -.05; }
  else if (x === 'dort') { gx = .26; gy = .40; gz = .06; dx = -.26; dy = .40; dz = .06; tan = .34; inc = .10+.015*S(t*1.3); }
  else if (x === 'veille') { dx = -.22; dy = .72; dz = .36; reg = .8*S(t*.5+n); }
  const k = 1-Math.exp(-dt*(x === 'vanne' || x === 'astique' ? 22 : 11)), g = p.bg, d = p.bd; g[0] += (gx-g[0])*k; g[1] += (gy-g[1])*k; g[2] += (gz-g[2])*k; d[0] += (dx-d[0])*k; d[1] += (dy-d[1])*k; d[2] += (dz-d[2])*k; p.bi += (inc-p.bi)*k*.6; p.bt += (tan-p.bt)*k*.6;
  for (let i = 0; i < 3; i++) { p.mg[i] = g[i]; p.md[i] = d[i]; } p.incl = p.bi; p.tangage = p.bt; if (x) p.regard = reg; p.actif = true;
}
function habilleMeca(p) { // helmet, water tank or wrench, and what it holds
  const e = p.echelle; let M = RY(TR(ID, p.x+p.ox+p.ex, p.y, p.z+p.oz+p.ez), p.r); if (e !== 1) M = M.map((v, i) => i < 9 ? v*e : v); const c = p.look.casqueM, x = p.v > .08 ? null : p.pose, bob = Math.sin(p.t*3.2+p.n*2)*.012, B = RX(TR(M, 0, .30+bob, 0), p.incl), H = RZ(RX(RY(TR(B, 0, .50, 0), p.ry2), p.tangage), Math.sin(p.t*1.1+p.n)*.05);
  V.s.met(TR(H, 0, .345, -.01), .238, .115, .205, .11, c); V.c.met(TR(H, 0, .300, .035), .285, .016, .275, .012, nuance(c, .86)); V.s.met(TR(H, 0, .40, -.01), .035, .075, .19, .03, nuance(c, .82)); const f = p.mainD, g = p.mainG; if (!f) return;
  const feu = PC.fond > .5; if (x === 'arrose' || feu && p.rang < 2) { for (const a of [-1, 1]) V.c.met(TR(B, a*.095, .27, -.27), .085, .19, .085, .05, 0xd9483e); V.boite(B, 0, .44, -.25, .26, .05, .10, .02, 0x2b3747); }
  if (x === 'arrose') { const m = TR(M, f[0], f[1], f[2]+.12); V.membre(m, [0, 0, -.06], [(g[0]-f[0])*1.1, g[1]-f[1]+.02, .24], .034, 0x2b3747); V.membre(M, [f[0], f[1], f[2]], [-.24, .52, -.24], .024, 0x2b3747); }
  else if (x === 'astique') V.boite(M, f[0], f[1]-.07, f[2]+.05, .22, .15, .05, .025, 0xfff3c8, { rz: .3*Math.sin(p.t*6) });
  else if (x === 'eponge') V.boite(M, f[0], f[1]-.04, f[2]+.02, .17, .10, .05, .025, 0xffffff);
  else if (x === 'note') { V.boite(RX(TR(M, g[0]-.06, g[1]-.10, g[2]+.05), -.5), 0, 0, 0, .24, .30, .025, .008, 0xf3f0e6); }
  else if (x === 'assis') { V.cyl(M, f[0], f[1]-.03, f[2]+.05, .05, .12, .015, c); }
  else if (x === 'veille') { const m = TR(M, f[0], f[1], f[2]+.08), q = pt(m, 0, 0, .10); V.boite(m, 0, -.05, 0, .10, .10, .16, .03, 0xe0954a); V.boule(m, 0, 0, .09, .045, 0xffe9b0, 1.2); halo(q, .8, 0xffd890, .7); const L = pt(M, 0, 0, 1.1); lumiere(L[0], L[2], 1.7, 0xffd890, .9, eclaire(paroisPres(p.x, p.z, 3), p.x, p.z)); }
  else if (x !== 'dort' && x !== 'vanne' && x !== 'joie' && x !== 'retient') { const m = RX(TR(M, f[0], f[1], f[2]), x ? .9 : .25); V.boite(m, 0, -.02, .01, .045, .27, .03, .012, 0xc9d3de); V.boite(m, 0, .22, .01, .12, .09, .035, .015, 0xc9d3de); }
}

// ───────────────────────── The crane and its crates ─────────────────────────
const grue = { n: -1, but: 0, sens: 0, u: 0, x0: MA.trappe, y0: 1.6, z0: MA.zp, x: MA.trappe, y: 1.6, z: MA.zp, porte: false, c: 0, sort: 1 };   // sort: the returned crate goes down through the hatch
const caseM = [0, 0, 0]; function caseP(i) { const q = i % 4; caseM[0] = MA.pile+(q%2 ? .275 : -.275); caseM[1] = .06+Math.floor(i/4)*MA.hc; caseM[2] = MA.zp+(q < 2 ? -.24 : .24); return caseM; }
const hautPile = n => n ? .06+Math.ceil(n/4)*MA.hc : .06;
function pasGrue(dt) {
  const g = grue, v = PC.mem*25; if (g.n < 0) { g.n = g.but = borne(Math.round(v), 0, MA.max); } if (Math.abs(v-g.but) > .75) g.but = borne(Math.round(v), 0, MA.max); if (g.sort < 1) g.sort = Math.min(1, g.sort+dt/.7);
  if (!g.sens) { if (g.but === g.n) { g.y += (Math.max(1.5, hautPile(g.n)+.7 > 3.1 ? 3.1 : hautPile(g.n)+.7)-g.y)*(1-Math.exp(-dt*1.5)); g.x += (MA.trappe-g.x)*(1-Math.exp(-dt*1.1)); return; } if (g.sort < .6) return; g.sens = g.but > g.n ? 1 : -1; g.u = 0; g.x0 = g.x; g.y0 = g.y; g.z0 = g.z; g.c = g.sens > 0 ? g.n : g.n-1; g.porte = false; }
  const av = g.u, ecart = Math.abs(g.but-g.n); g.u = Math.min(1, g.u+dt/2.7*borne(1+.3*(ecart-1), 1, 2.6)); const u = g.u, q = caseP(g.c), px = q[0], py = q[1]+MA.hc, pz = q[2], P = g.sens > 0, ax = P ? MA.trappe : px, ay = P ? MA.hc+.02 : py, az = P ? MA.zp : pz, bx = P ? px : MA.trappe, by = P ? py : MA.hc+.02, bz = P ? pz : MA.zp, yt = borne(Math.max(hautPile(g.n), 1.0)+MA.hc+.10, 0, 3.18);
  if (u < .25) { g.x = mel(g.x0, ax, doux(0, .16, u)); g.z = mel(g.z0, az, doux(0, .16, u)); g.y = mel(g.y0, ay, doux(.10, .25, u)); } else if (u < .5) { g.x = ax; g.z = az; g.y = mel(ay, yt, doux(.30, .5, u)); } else if (u < .72) { const k = doux(.5, .72, u); g.x = mel(ax, bx, k); g.z = mel(az, bz, k); g.y = yt; } else { g.x = bx; g.z = bz; g.y = u < .88 ? mel(yt, by, doux(.72, .87, u)) : mel(by, yt, doux(.90, 1, u)); }
  if (av < .27 && u >= .27) { g.porte = true; if (!P) g.n--; } if (av < .88 && u >= .88) { g.porte = false; if (P) g.n++; else g.sort = 0; } if (u >= 1) g.sens = 0;
}
let secoue = 0;
function dessineGrue(t) {
  const g = grue, M = matM, k = MA.kc, z = MA.zp; for (let i = 0; i < g.n; i++) { const q = caseP(i), e = Math.floor(i/4), a = secoue*e*e*.0062; caisseEn(V, RZ(TR(M, q[0]+a*Math.sin(t*2.6), q[1], q[2]+a*.5*Math.sin(t*3.4+1)), -secoue*.012*e*Math.cos(t*2.6)), MA.couches[e], k); }
  if (g.sens > 0 && g.u < .27) caisseEn(V, TR(M, MA.trappe, mel(-.56, .02, doux(.02, .22, g.u)), z), MA.couches[g.c >> 2], k); else if (g.porte) caisseEn(V, TR(M, g.x, g.y-MA.hc, g.z), MA.couches[g.c >> 2], k); if (g.sort < 1) caisseEn(V, TR(M, MA.trappe, mel(.02, -.60, doux(0, 1, g.sort)), z), MA.couches[Math.min(5, g.n >> 2)], k);
  V.boite(M, g.x, 3.17, z, .50, .15, .40, .04, 0x3d4a5b); V.boite(M, g.x, 3.13, g.z, .20, .08, .20, .03, 0xe0954a); const h = 3.16-g.y; V.boite(M, g.x, g.y+.06, g.z, .085, Math.max(.05, h-.06), .085, .02, 0xc9d3de); if (h > .9) V.boite(M, g.x, g.y+.06, g.z, .13, h*.45, .13, .03, 0x8fa0b2); V.boite(M, g.x, g.y+.015, g.z, .60, .075, .22, .025, 0xe5b53a);
  const o = g.porte || g.sens && (g.u > .22 && g.u < .3 || g.u > .85 && g.u < .9) ? 0 : .05; for (const a of [-1, 1]) V.boite(M, g.x+a*(.285+o), g.y-.24, g.z, .035, .28, .16, .012, 0x55677d); V.boule(M, g.x, g.y+.11, g.z+.10, .035, g.sens ? 0xffb050 : 0x6cf09a, .9);
  const m = PC.mem, c = teinteCharge(m), H = Math.max(.02, m*2.8); V.boite(M, 9.52, .32, z+.13, .07, H, .03, .012, c, { e: 1 }); halo(pt(M, 9.52, .32+H, z+.2), .45, c, .55); if (g.sens || g.sort < 1) { const q = pt(M, MA.trappe, .1, z); halo(q, .7, 0xffc870, .35); }
}

// ───────────────────────── Reactor, fans, dials ─────────────────────────
let phC = 0, bat = 0, voileE = 0, alerteD = 0, puis = 0; const angV = [0, 0], vitV = [0, 0], carteD = [1];
const cote = (x, i) => { const u = x-Math.floor(x); return Math.max(0, 1-Math.abs(u-i)/.15); };
function teinteCoeur() { return PC.fond > .01 ? melC(PC.charge > .99 ? 0xffb92a : melC(0x2fdcff, 0xffb92a, PC.charge), 0xff5a16, PC.fond) : PC.charge > .01 ? melC(0x2fdcff, 0xffb92a, PC.charge) : melC(0x2fdcff, 0x3f7dff, Math.max(PC.calme, PC.nuit)); }
// a glow brought towards us, at the same spot on screen, so the scenery does not cut it off
const lueur = (x, y, z, d, taille, c, a) => { const h = Math.cos(cam.el)*d; halo([x+Math.sin(cam.az)*h, y+Math.sin(cam.el)*d, z+Math.cos(cam.az)*h], taille, c, a); };
function dessineReacteur(t, c) {
  const C = TR(matM, MA.coeur[0], 0, MA.coeur[1]), y = MACHINES.reacteur.y, f = PC.fond, clair = melC(c, f > .5 ? 0xffb43a : 0xffffff, .55), force = puis, R = .41+.05*force+.055*bat;
  for (let i = 0; i < 5; i++) for (const a of [-1, 1]) { const w = Math.pow(.5+.5*Math.sin(phC*6.283-(4-i)*1.15), 2), r = .20+.045*i*.6+.07*w; V.cyl(C, 0, y+a*(.50+i*.115)-.045, 0, r, .09, .03, w > .55 ? clair : c, { e: .45+.75*w }); }
  V.boule(C, 0, y, 0, R, c, 1.1); V.boule(TR(C, .07, .10, .13), 0, y, 0, R*.80, clair, 1.25);
  for (let k = 0; k < 2; k++) { const m = RX(RY(TR(C, 0, y, 0), phA*(k ? -1 : 1)+k*1.3), .42+k*.35); for (let i = 0; i < 14; i++) { const q = RY(m, i*.4488); V.boite(q, 0, -.028, .615, .26, .056, .036, .014, i%7 ? 0xc9d6e4 : clair, i%7 ? F1 : F2); } }
  const p = pt(C, 0, y, 0); halo(p, 1.25+.25*bat, melC(clair, c, f), (.55+.25*bat)*(1-.45*f)); lueur(p[0], y, p[2], 1.9, 2.5+.6*force+.35*bat, c, .24+.20*force+.13*bat); lueur(p[0], 3.0, p[2], 1.6, 1.6, c, .10+.08*force); lueur(p[0], .75, p[2], 1.9, 1.7, c, .16+.08*force);
  lumiere(p[0], p[2]+.3, 4.2+1.2*force, c, (.42+.60*force)*(.86+.22*bat)*(1-.35*PC.nuit));
  // electric arcs, from the core to the posts: each is born, ripples and dies in a second, taking turns
  if (f > .15) for (let i = 0; i < 4; i++) { const cy = t*.62+i*.29, n = Math.floor(cy), u = cy-n, k = Math.sin(Math.PI*Math.min(1, u*1.35))*f; if (u > .74 || k < .08) continue; const h = empreinteN(n*7+i), a = .5+[1.18, -1.18, .55, -.5][i]+(h-.5)*.5, r1 = i < 2 ? .98 : .80, y1 = i < 2 ? .9+h*1.5 : i === 3 ? 2.60 : .75; let x0 = Math.sin(a)*.42, y0 = y+(h-.5)*.4, z0 = Math.cos(a)*.42;
    for (let j = 1; j <= 7; j++) { const v = j/7, am = .17*Math.sin(Math.PI*v), x1 = Math.sin(a)*mel(.42, r1, v)+am*Math.sin(t*15+j*2.3+i*5), yy = mel(y+(h-.5)*.4, y1, v)+am*Math.sin(t*13+j*3.1+i), z1 = Math.cos(a)*mel(.42, r1, v)+am*Math.cos(t*14+j*1.9+i*3); lum(pt(C, x0, y0, z0), pt(C, x1, yy, z1), .012+.017*k, 0xdff0ff, 1.5); if (j%3 === 1 || j === 7) halo(pt(C, x1, yy, z1), j === 7 ? .60 : .42, 0x8fc4ff, .85*k); x0 = x1; y0 = yy; z0 = z1; } }
  // the energy running on the floor
  const vit = .35+1.5*force; for (const q of tiretsM) for (let i = 0; i < 2; i++) { const u = (voileE+i*.5) % 1, k = Math.sin(Math.PI*u), l = .34; V.boite(q.m, 0, .010, mel(-q.L/2+l/2, q.L/2-l/2, u), .10, .012, l, .004, c, { e: .25+.95*k }); }
  for (let i = 0; i < 2; i++) { const v = vannesM[i], m = RZ(v.m, v.a), r = 0xe0483a; for (let j = 0; j < 8; j++) V.boite(RZ(m, j*.7854), 0, .20, 0, .20, .05, .05, .02, r, F3); V.boite(m, 0, -.21, 0, .045, .42, .035, .012, r); V.boite(m, -.21, 0, 0, .42, .045, .035, .012, r); V.boule(m, 0, 0, .02, .055, 0xe5b53a); }
}
let phA = 0; const F1 = { fin: 0, e: .12 }, F2 = { e: 1.1 }, F3 = { fin: 1 }, empreinteN = n => { const s = Math.sin(n*12.9898)*43758.5453; return s-Math.floor(s); };
function dessineVentilos() {
  for (const { P, i } of ventM) { const v = i ? PC.carte*carteD[0] : PC.proc, c = teinteCharge(v), a0 = angV[i], vue = i ? carteD[0] : 1; rondA(V, P, .03, .90, .012, .004, melC(0x18222f, c, .22+.60*v), { e: (.35+.60*v)*mel(.3, 1, vue) });
    const flou = .40*doux(.45, .95, v); F4.e = .4*flou;   // fast, the blades melt into the glow, as on a real fan: nothing flickers
    for (let k = 0; k < 5; k++) { const m = RZ(P, a0+k*1.25664); V.boite(m, .06, .13, .12, .47, .73, .035, .015, melC(k ? melC(0x9fb2c8, 0x4b586a, v) : MA.id[i], c, flou), F4); } if (v > .3) rondA(V, P, .037, .62, .012, .004, melC(c, 0xffe9a0, .45*v), { e: .3+.7*v }); rondA(V, P, .16, .21, .14, .04, 0x3d4a5b); rondA(V, P, .235, .12, .04, .015, MA.id[i]); if (v > .08) { const q = pt(P, 0, 0, .25); halo(q, 1.35, c, .10+.34*v); if (v > .5) lumiere(q[0], q[2]+.6, 1.9, c, .5*(v-.3)); } }
}
const F4 = { fin: 1, ry: .42, e: 0 };
function dessineCadrans() {
  for (let i = 0; i < 3; i++) { const q = cadransM[i]; if (!q) continue; const muet = i === 1 && etat.pc.carte === null, v = i === 0 ? PC.proc : i === 1 ? PC.carte : PC.mem, n = muet ? -1 : Math.round(v*100); if (n !== q.n) { q.n = n; q.mots = muet ? '--' : n+'%'; } const m = q.m, c = teinteCharge(v);
    if (muet) { ecrit(V, TR(m, 0, -.17, .08), '--', .05, 0x55677d, .5); continue; }
    const p = v*28; for (let k = 0; k < 28 && k < p; k++) V.b.met(q.S[k], .047, .07, .014, .006, teintesArc[k], .35+.8*Math.min(1, p-k)); V.boite(RZ(m, mel(2.2, -2.2, borne(v, 0, 1))), 0, .30, .09, .065, .30, .035, .012, 0xffffff, F5);
    ecrit(V, TR(m, 0, -.17, .085), q.mots, .05, melC(c, 0xffffff, .35), 1.05); const h = pt(m, 0, 0, .15); halo(h, .95, c, .13+.12*v); if (v > .86) halo(h, 1.3, 0xff5418, .16*(.6+.4*Math.sin(temps*3.2))); }
}
const F5 = { e: 1, tp: .75 };
// The disks: the harder one works, the faster its platter spins and its arm runs; three lights blink, two and a half times per second at most
function pasDebits(dt, net) {
  const k = net ? 1 : 1-Math.exp(-dt*.9); for (const q of disquesM) { const d = etat.pc.disques.find(d => d.nom === q.nom); q.v += ((d ? d.part/100 : 0)-q.v)*k; q.a = (q.a+dt*(.25+6.5*q.v)*(1-.5*PC.nuit)) % 6.28318; q.b = (q.b+dt*(.3+7*q.v)) % 6.28318; }
  const r = etat.pc.reseau; for (let i = 0; i < 2; i++) { const v = r ? i ? r.envoye : r.recu : 0; debit[i] += (v-debit[i])*k; if (borneM) borneM.f[i] = (borneM.f[i]+dt*(.10+.62*forceR(debit[i]))) % 1000; }
}
const decimal = n => (1.5).toLocaleString(LANG.code).includes(',') ? n.toFixed(1).replace('.', ',') : n.toFixed(1);
// The room left on a disk, as the Explorer says it: "512 GB", "1.8 TB". Almost full from 90%, full to bursting from 95.
const placeD = v => { let g = v/2**30, t = false; if (g >= 1000) { g /= 1024; t = true; } const n = g < 9.95 ? decimal(g) : String(Math.round(g)); return t ? T`${n} TB` : T`${n} GB`; };
const placeDessinee = v => { const g = placeD(v).toUpperCase(); return dessinable(g, g.replace(/[^\d.,]+/g, '')+(v/2**30 >= 1000 ? ' TB' : ' GB')); };
const prisD = d => 1-d.libre/d.total, serreD = u => u >= .95 ? 2 : u >= .9 ? 1 : 0;
const debit = [0, 0], forceR = v => borne(Math.log10(1+v/2e4)/4, 0, 1);   // 20 kB/s hardly show, 1 MB/s is about halfway, 200 MB/s the full
const moS = v => { const m = v/1e6; return m < 9.95 ? decimal(m) : String(Math.round(m)); };   // megabytes per second
function dessineDisques(t) {
  for (const q of disquesM) { const { m, p, v } = q, c = teinteCharge(v), vu = !!q.nom, n = vu ? Math.round(v*100) : -1; if (n !== q.n) { q.n = n; q.mots = vu ? n+'%' : '--'; } const d = vuM('space') && etat.pc.disques.find(d => d.nom === q.nom && d.total), bas = d ? -.52 : -.68;
    rondA(V, p, .062, .46, .012, .004, melC(0x18222f, c, .20+.5*v), { e: .25+.6*v }); rondA(V, p, .078, .41, .020, .006, melC(0x9fb0c2, c, .15+.25*v)); for (let i = 0; i < 3; i++) { const a = RZ(p, q.a+i*2.0944); V.boite(a, 0, .15, .092, .055, .22, .008, .003, i ? 0x73849a : 0xf0e6d2); } rondA(V, p, .095, .115, .03, .008, 0x3d4a5b); rondA(V, p, .115, .06, .02, .006, MA.idD);
    V.boite(RZ(TR(m, .47, -.40, .115), .86+.20*Math.sin(q.b)*(.25+.75*v)), 0, 0, 0, .06, .55, .03, .012, 0xe3e8ed); for (let i = 0; i < 3; i++) { const on = v > .015 && empreinteN(Math.floor(t*2.5)*3+i+q.p[9]) < .15+.8*v; V.boite(m, -.50+i*.12, .60, .07, .07, .035, .02, .006, on ? 0x6cf09a : 0x2f4a3f, { e: on ? 1 : .15 }); }
    if (d) { const u = prisD(d), s = serreD(u), k = s ? s > 1 ? 0xff5418 : 0xffc02e : 0x6fb4f0; if (q.libre !== d.libre) { q.libre = d.libre; q.place = placeDessinee(d.libre); } ecrit(V, TR(m, 0, -.735, .075), q.place, .032, s ? k : 0xdfe8f2, .85);   // the room left, and the bar of what is taken
      V.boite(m, 0, -.885, .066, 1.06, .055, .016, .006, 0x0e151f); if (u > .005) V.boite(m, -.53+.53*u, -.885, .070, 1.06*u, .055, .022, .006, k, { e: .7 }); }
    ecrit(V, TR(m, 0, bas, .075), q.mots, d ? .035 : .05, vu ? melC(c, 0xffffff, .35) : 0x55677d, vu ? 1.05 : .5); if (vu) { const h = pt(p, 0, 0, .15); halo(h, 1.0, c, .06+.20*v); if (v > .5) lumiere(h[0], h[2]+.6, 1.6, c, .5*(v-.3)); } }
}
function dessineReseau(t) {
  const { m, tx, tz, f, n } = borneM, muet = !etat.pc.reseau; for (let i = 0; i < 2; i++) { const c = i ? MA.envoi : MA.recu, a = forceR(debit[i]), y = i ? -.15 : .19, mots = muet ? '--' : moS(debit[i]); ecrit(V, TR(m, -.50, y, .085), i ? '↑' : '↓', .044, c, muet ? .3 : .7+.5*a); ecrit(V, TR(m, .14, y, .085), mots, .050, muet ? 0x55677d : melC(c, 0xffffff, .45), muet ? .5 : 1.05);
    const X = tx+(i ? .27 : -.27); for (let k = 0; k < 6; k++) { const w = f[i]+k/6, u = w-Math.floor(w), h = empreinteN(Math.floor(w)*6+k+i*50), g = doux(h*.9, h*.9+.10, a)*doux(0, .08, u)*(1-doux(.92, 1, u)); if (g < .05) continue; const Y = mel(.60, 1.56, i ? u : 1-u); V.boite(RY(TR(matM, X, Y, tz), t*1.2+k), 0, -.075*g, 0, .15*g, .15*g, .15*g, .03, c, { e: 1.1 }); halo(pt(matM, X, Y, tz), .42, c, .55*g); } if (a > .25) { const q = pt(matM, X, 1.05, tz); lumiere(q[0], q[2]+.4, 1.5, c, .5*a); } }
  const s = Math.max(forceR(debit[0]), forceR(debit[1])), e = .35+.65*Math.max(0, Math.sin(t*(1.5+3*s))); V.boule(matM, tx+.2, 2.36, tz, .05, muet ? 0x55677d : 0xff8ac0, muet ? .2 : e); if (!muet) halo(pt(matM, tx+.2, 2.36, tz), .45, 0xff8ac0, .5*e*s);
}
function dessineAlerte(t) { if (alerteD < .02) return; gyros.forEach((p, i) => { V.c.met(TR(ID, p[0], p[1], p[2]), .085, .075, .085, .03, 0xff4a2a, .4+.7*alerteD); const a = t*4.4+i*1.6; for (const s of [0, Math.PI]) for (let k = 1; k < 4; k++) halo([p[0]+Math.sin(a+s)*k*.30, p[1]+.02, p[2]+Math.cos(a+s)*k*.30], .30+.16*k, 0xff4a2a, (.75-.16*k)*alerteD); lumiere(p[0]+Math.sin(a)*1.6, p[2]+Math.cos(a)*1.6, 2.1, 0xff4a2a, .85*alerteD); }); }

// ───────────────────────── The module ─────────────────────────
MODULES.push({
  nom: 'salle des machines',
  batis() { const s = salle('#machines'); if (s) batisMachines(s); },
  recu(avant, apres, direct) { if (direct) { grue.n = -1; grue.sens = 0; grue.sort = 1; carteD[0] = apres.pc.carte === null ? 0 : 1; pasDebits(0, true); } if (direct || !MACHINES.mecanos.length || !persos.includes(MACHINES.mecanos[0])) { for (const p of MACHINES.mecanos) { const i = persos.indexOf(p); if (i >= 0) persos.splice(i, 1); } creeMecanos(); } },
  pas(dt) {
    if (!postesM) return; const cible = PC.nuit > .5 ? .05 : borne(Math.max(PC.proc, PC.carte), .08, 1); puis += (cible-puis)*(1-Math.exp(-dt*1.2)); phC = (phC+dt*(.42*(1-PC.nuit*.35)+.95*puis)) % 1000; bat = Math.min(1, cote(phC, .15)+.6*cote(phC, .45)); bat = bat*bat*(3-2*bat); phA = (phA+dt*(.35+2.6*puis)) % 6.28318; voileE = (voileE+dt*(.22+.85*puis)) % 1;
    carteD[0] += ((etat.pc.carte === null ? 0 : 1)-carteD[0])*(1-Math.exp(-dt*2)); for (let i = 0; i < 2; i++) { const v = i ? PC.carte*carteD[0] : PC.proc; vitV[i] += ((.25+10.2*Math.pow(v, 1.25))*(1-.5*PC.nuit)-vitV[i])*(1-Math.exp(-dt*1.1)); angV[i] = (angV[i]-vitV[i]*dt) % 6.28318; }
    const vac = Math.max(MACHINES.tremble, .35*doux(.86, .95, PC.mem)); secoue += (vac-secoue)*(1-Math.exp(-dt*2)); alerteD += (Math.max(MACHINES.alerte, ALERTE.panne ? 0 : ALERTE.rouge)-alerteD)*(1-Math.exp(-dt*2.5)); pasGrue(dt); pasDebits(dt); MACHINES.pile.haut = hautPile(grue.n);
    for (const p of MACHINES.mecanos) { if (p.pose === 'vanne' && p.v < .08) { const a = Math.sin(p.t*.9) > -.3 ? 4.2 : -2.2; p.tour = (p.tour || 0)+a*dt; let q = vannesM[0], m = 1e9; for (const v of vannesM) { const d = Math.hypot(v.m[9]-p.x, v.m[11]-p.z); if (d < m) { m = d; q = v; } } if (m < 1) q.a = -p.tour; } poseMeca(p, dt); }
    if (reduit || !enVue([salle('#machines').cx, 1, salle('#machines').cz], 9.7)) return; const { x, y, z } = MACHINES.reacteur, f = PC.fond, c = PC.charge;
    if (c > .1) for (let i = 0; i < 4; i++) { const a = .5+i*1.5708+.78; const nb = Math.floor((5*c+15*f)*dt+Math.random()); for (let j = 0; j < nb; j++) grains.met('vapeur', x+Math.sin(a)*.72, 3.34, z+Math.cos(a)*.72, Math.sin(a)*.25+(Math.random()-.5)*.3, (.8+.9*f)*(.7+.6*Math.random()), Math.cos(a)*.25+(Math.random()-.5)*.3, 0, .13+.12*f); } if (f > .4) { grains.flux('braise', x, 2.0, z+.7, 5*f, dt, 1.2); for (const [i, a] of [[0, -.98], [1, 1.28]]) if ((temps*.23+i*.5) % 1 < .35) grains.vers('vapeur', x+Math.sin(a)*1.3, .55, z+Math.cos(a)*1.3, Math.sin(a+.5)*1.5, .5, Math.cos(a+.5)*1.5, Math.random() < .55 ? 1 : 0, .3); }
    for (const p of MACHINES.mecanos) { if (p.v > .08) continue;
      if (p.pose === 'arrose' && p.mainG && Math.abs(p.incl) < .3) { const e = p.echelle, s = Math.sin(p.r), k = Math.cos(p.r), gx = p.mainG[0]*e, gz = (p.mainG[2]+.16)*e, X = p.x+p.ex+k*gx+s*gz, Z = p.z+p.ez-s*gx+k*gz, Y = p.mainG[1]*e+.02, b = .30*Math.sin(p.t*1.6), tx = x+(X-x)*.42+k*b-X, tz = z+(Z-z)*.42-s*b-Z, ty = 1.45+.25*Math.sin(p.t*1.1)-Y, d = .40;
        const nb = Math.floor(120*dt+p.al()); for (let i = 0; i < nb; i++) { const w = .24, a = dt*i/nb, vx = tx/d*1.24, vy = ty/d*1.24+1.45, vz = tz/d*1.24; grains.met('mousse', X+vx*a, Y+vy*a, Z+vz*a, vx+(p.al()-.5)*w, vy+(p.al()-.5)*w, vz+(p.al()-.5)*w, i%3 ? 0xa9deff : 0xeaf7ff, .058, d*(.92+.16*p.al())); } grains.flux('vapeur', X+tx, Y+ty, Z+tz, 16, dt, 1.3); }
      else if (p.pose === 'etabli' && p.mainD && Math.sin(p.t*1.3+p.n) > .1) grains.jet('etincelle', p.x-.62, .98, p.z, Math.random() < 28*dt ? 2 : 0, .62); }
  },
  dessine(t) {
    if (!postesM || !matM) return; if (reduit || !enVue([salle('#machines').cx, 1, salle('#machines').cz], 9.7)) return; const c = teinteCoeur();
    dessineReacteur(t, c); dessineVentilos(); dessineCadrans(); if (vuM('memory')) dessineGrue(t); dessineDisques(t); if (borneM) dessineReseau(t); dessineAlerte(t); for (const p of MACHINES.mecanos) if (p.vue && persos.includes(p)) habilleMeca(p);
    if (PC.chaud > .02) { const k = PC.chaud, h = melC(0x7d8da1, 0xd8431f, k); tuyaux(V, matM, .006, h, k*(.24+.08*Math.sin(t*1.7))); for (const x of MA.montees) { halo(pt(matM, x, 1.5, .3), .8, 0xff4a18, .36*k); halo(pt(matM, x, 1.0, -.9), .8, 0xff4a18, .30*k); } }
    for (let i = 0; i < 4; i++) { const x = MA.montees[i], u = (voileE*.5+i*.27) % 1, q = u < .4 ? pt(matM, x, mel(.55, 1.72, u/.4), .34) : u < .55 ? pt(matM, x, 1.76, mel(.3, -.42, (u-.4)/.15)) : pt(matM, x, mel(1.74, .2, (u-.55)/.45), mel(-.42, -1.6, (u-.55)/.45)); halo(q, .34, c, .75*Math.sin(Math.PI*u)); }
  }
});

// ───────────────────────── The panel ─────────────────────────
const MOT_GENRE = { compile: T('Building'), essais: T('Automated tests'), simule: T('Simulation'), jeu: T('Trying it out'), images: T('Images and videos'), envoi: T('Publishing') };
ficheMachines = function () {
  const p = etat.pc, nb = navigator.hardwareConcurrency || 0, rang = v => v >= 85 ? 2 : v >= 55 ? 1 : 0, cs = n => { const c = Math.max(1, Math.round(n)); return c > 1 ? T`${c} cores` : T`${c} core`; };
  const [ton, titre, phrase] = { tranquille: ['repos', T('The PC is quiet'), T('Nothing heavy is running: the reactor is idling.')], normal: ['travail', T('Normal load'), T('There is plenty of power left for other things.')], charge: ['or', T('The PC is busy'), T('It is working hard, but some power is left.')], fond: ['alerte', T('The PC is flat out'), T('Almost all the power is taken: everything else may slow down.')] }[p.regime];
  const M = [[T('Processor'), p.processeur, [T('It has room to spare'), T('Fairly busy'), T('Almost fully taken')]], [T('Graphics card'), p.carte, [T('Lightly used'), T('Quite busy'), T('Nearly all in use')]], [T('Memory'), p.memoire, [T('There is room left'), T('Well filled'), p.memoire >= 90 ? T('Almost full: close what you no longer need') : T('Filling up')]]].filter((_, i) => vuM(['processor', 'graphics', 'memory'][i]));
  const place = d => { if (!vuM('space') || !d.total) return ''; const s = serreD(prisD(d)), a = placeD(d.libre), b = placeD(d.total); return `<p class="${s ? 'r-attente' : 'pale'}">${s ? T`Almost full: ${a} free of ${b}` : T`${a} free of ${b}`}</p>`; };
  if (vuM('disks')) for (const d of p.disques) M.push([T`Disk ${ech(d.nom)}`, d.part, [T('It has little to do'), T('Fairly busy'), T('Busy almost all the time: reads and writes have to wait')], place(d)]);
  const R = p.reseau, debits = !vuM('network') ? '' : `<div class="mes c-calcul"><p>${T('Network')} <b>${R ? T`${moS(R.recu+R.envoye)} MB/s` : '–'}</b></p><p class="pale">${R ? T`Receives ${moS(R.recu)} MB/s, sends ${moS(R.envoye)} MB/s` : T('No reading for now')}</p></div>`;
  let h = `<h2>${T('Engine room')}</h2><div class="st c-${ton}">${titre}</div><div class="geste">${phrase}</div>${pcPris ? `<div class="geste">${ech(phrasePC())}</div>` : ''}${M.length || debits ? '<div class="bloc">' : ''}${M.map(([n, v, m, x]) => v === null ? `<div class="mes c-repos"><p>${n} <b>–</b></p><p class="pale">${T('No reading for now')}</p></div>` : `<div class="mes c-${['calcul', 'or', 'alerte'][rang(v)]}"><p>${n} <b>${T`${Math.round(v)}%`}</b></p>${jauge({ fraction: v/100 })}<p class="pale">${m[rang(v)]}</p>${x || ''}</div>`).join('')}${debits}${M.length || debits ? '</div>' : ''}`;
  const parts = e => { const n = e.travaux.reduce((n, t) => n+t.coeurs, 0); return e.prend || { processeur: nb ? Math.min(100, 100*n/nb) : 0, carte: 0, memoire: 0 }; }, plus = q => Math.max(q.processeur, q.carte, q.memoire);
  const S = etat.sessions.find(e => e.sansDev); if (S) h += `<h3>${ech(S.nom)}</h3>`+S.travaux.map(t => blocTravail(S, t)).join('');   // the session that started them is closed
  const L = etat.sessions.filter(e => !e.sansDev).map(e => [e, parts(e)]).filter(q => plus(q[1]) >= 2).sort((a, b) => plus(b[1])-plus(a[1])); let somme = S ? parts(S).processeur : 0;
  if (!L.length) return h+`<div class="bloc"><p>${T('No session is using many resources right now.')}</p></div>`; h += `<h3>${T('What each session takes')}</h3>`;
  for (const [e, q] of L) { somme += q.processeur; const calc = e.travaux.filter(t => t.coeurs >= .5), tete = e.id === p.gourmande; h += `<div class="bloc va c-${tete ? 'or' : 'calcul'}" data-s="${ech(e.id)}"><div class="ti">${ech(e.nom)}</div>${tete ? `<p class="r-attente">${T('Using the most right now')}</p>` : ''}<p>${[[T('Processor'), q.processeur], [T('graphics card'), q.carte], [T('memory'), q.memoire]].filter(([, v], i) => !i || v >= 1).map(([n, v]) => `${n} ${T`${Math.round(v)}%`}`).join(' · ')}</p>${jauge({ fraction: plus(q)/100 })}${calc.map(t => `<p class="pale">${e.genre && MOT_GENRE[e.genre] && calc.length === 1 ? T`${MOT_GENRE[e.genre]}: ${ech(abrege(t.titre, 90))}` : ech(abrege(t.titre, 90))}${calc.length > 1 ? ', '+cs(t.coeurs) : ''}${t.fraction === null ? '' : ' · '+pct(t.fraction)}</p>`).join('')}</div>`; }
  const reste = p.processeur === null ? 0 : Math.round(p.processeur-somme); if (reste >= 5) h += `<div class="bloc"><p>${T`The rest, about ${reste}%: the system, your programs and the small jobs of the sessions.`}</p></div>`; return h;
};
}
