// Around the studio: the pier (at the end of the lower deck) and its docked ships, the tanks under the hull, a maintenance robot, and far away a ring station
// and a satellite. Nothing passes in front of the rooms; the labels always stay on top. Read before studio.js.
'use strict';

// Far away, placed relative to the starting view (fraction of the screen), behind everything else
const LOIN = [{ e: [.572, .118], p: null }, { e: [.062, .150], p: null }];
const eclats = [];                                   // lights of the docked ships: position, colour, rhythm

function cargo(m, c) { // docked cargo ship, nose towards us
  const F = { fin: 1 }; D.boite(m, 0, -.10, .95, .62, .56, .95, .16, 0xc9d2db, F); D.boite(m, 0, .20, 1.10, .46, .24, .40, .09, 0x1d2c44, F); D.boite(m, 0, .02, -.25, .34, .30, 1.7, .05, 0x55677d); D.boite(m, 0, -.14, -1.25, .74, .62, .62, .14, 0x8b9bad, F);
  for (const a of [-1, 1]) for (let i = 0; i < 2; i++) { D.boite(m, a*.36, -.06, .16-i*.62, .40, .46, .56, .03, i ? nuance(c, .82) : c); D.boite(m, a*.36, .40, .16-i*.62, .42, .03, .10, .01, 0x3d4a5b); }
  for (const a of [-1, 1]) { D.cyl(m, a*.20, .12, -1.62, .15, .20, .03, 0x2b3645, { rx: Math.PI/2 }); eclats.push({ p: pt(m, a*.20, .2, -1.78), c: 0x5aa9f0, t: .34, k: .30, f: 0 }); eclats.push({ p: pt(m, a*.40, .30, 1.25), c: a > 0 ? 0x6cf09a : 0xff6a50, t: .24, k: .7, f: 2.6 }); } D.boite(m, 0, .30, 1.27, .32, .08, .05, .02, 0xffe0a8, { e: .8 });
}
function vedetteAmarree(m, c) { // small slender ship
  const F = { fin: 1 }; D.boite(m, 0, -.06, .15, .46, .36, 1.9, .15, 0xe3e8ed, F); D.boite(m, 0, -.02, 1.15, .28, .24, .75, .11, 0xe3e8ed, F); D.boite(m, 0, .22, .55, .28, .20, .60, .09, 0x24507a, F); for (const a of [-1, 1]) { D.boite(m, a*.52, .02, -.45, .74, .07, .62, .03, c, { ry: a*.32 }); D.boite(m, a*.86, -.06, -.60, .12, .20, .78, .05, 0x55677d, F); D.boite(RZ(TR(m, a*.17, .28, -.70), -a*.35), 0, 0, 0, .05, .36, .36, .02, c); eclats.push({ p: pt(m, a*.88, .10, -.18), c: a > 0 ? 0x6cf09a : 0xff6a50, t: .22, k: .7, f: 2.1 }); } D.cyl(m, 0, .10, -.92, .15, .16, .03, 0x2b3645, { rx: Math.PI/2 });
}
function dehors() {
  eclats.length = 0; const P = PLAN.D, L = PLAN.L, { x0, x1, z0, z1 } = PLAN.pont, y = -.78, J = RY(TR(ID, x1, 0, z1-2.0), Math.PI/2), B = (X, Y, Z, l, h, p, c, o) => D.boite(J, X, Y, Z, l, h, p, o && o.r || .04, c, o);
  // the pier, at the end of the lower deck: gangway, beacons, round head, two ships (frame J: z towards open space, x towards the station)
  B(0, y, 2.5, .80, .20, 4.4, COUL.coque, { mat: 9 }); B(0, y+.20, 2.5, .56, .03, 4.3, 0x77879a, { mat: 7, r: .01 }); for (const a of [-1, 1]) { B(a*.37, y+.20, 2.5, .05, .10, 4.4, COUL.coque2); B(a*.42, y+.08, 2.5, .02, .04, 4.1, 0x4fb6e8, { e: .55, r: .008 }); } for (const z of [1.1, 2.4]) { B(0, y-.42, z, .22, .44, .30, COUL.coque3); } D.membre(J, [0, y-.40, 2.4], [0, -1.6, .1], .09, COUL.coque2);
  D.cyl(J, 0, y-.12, 4.95, .74, .34, .06, COUL.coque); D.cyl(J, 0, y+.22, 4.95, .58, .04, .015, 0x8b9bad); D.cyl(J, 0, y+.26, 4.95, .30, .22, .05, 0xe3e8ed, { tp: .3 }); D.boule(J, 0, y+.53, 4.95, .06, 0xffb050, .9); eclats.push({ p: pt(J, 0, y+.56, 4.95), c: 0xffb050, t: .5, k: .6, f: 1.7 });
  for (const [a, z] of [[-1, 2.95], [1, 3.05]]) { B(a*.62, y+.06, z, .62, .14, .26, 0xe0954a); (a < 0 ? cargo : vedetteAmarree)(RY(TR(J, a*1.52, y, z), a < 0 ? 0 : -.05), a < 0 ? 0xe0954a : 0x5b8cc0); }
  // tanks lying under the hull, between the ribs
  const S = []; for (let q = 1.6; q+5.2 < L+.4; q += 5.2) if (q+4.6 < x0 || q+.6 > x1+5.8) S.push([q+2.6, P-.02]); for (let q = x0+1.5; q+4.6 < x1+.4; q += 4.6) S.push([q+2.3, z1-.07]);
  S.forEach(([X, Z], i) => { const c = i%3 === 1 ? 0xb9c3cd : 0x6d7d92, Y = -2.05, R = { rz: Math.PI/2 }, cy = (dx, r, h, b, hex) => D.cyl(ID, X+dx, Y-h/2, Z, r, h, b, hex, R); cy(0, .40, 3.3, .16, c); for (const a of [-1, 1]) { cy(a*1.05, .43, .14, .03, COUL.coque3); D.boite(ID, X+a*1.05, Y+.2, Z, .16, .6, .3, .04, COUL.coque3); } cy(0, .412, .24, .01, 0xe0954a); });
}
const enVue = (p, r) => { const e = ecran(...p), m = r*cam.k; return e[0] > -m && e[0] < cam.l+m && e[1] > -m && e[1] < cam.h+m; };
function dessineDehors(t) {
  if (reduit) return; for (const e of eclats) { const k = e.f ? Math.max(0, Math.sin(t*e.f+e.p[0]*3)) : .8+.2*Math.sin(t*5+e.p[0]); if (k > .1) halo(e.p, e.t, e.c, e.k*k); }
  // the maintenance robot goes along the hull of the lower deck, stops and welds
  { const c = (t*.021) % 2, u = c < 1 ? doux(0, 1, c) : 1-doux(0, 1, c-1), arret = Math.abs((c % 1)-.5) > .42, x = mel(PLAN.pont.x0+1.2, PLAN.pont.x1-1.2, u), z = PLAN.F+1.0, y = -.78+.05*Math.sin(t*1.3), M = RZ(TR(ID, x, y, z), arret ? 0 : (c < 1 ? -1 : 1)*.12); V.boite(M, 0, -.13, 0, .40, .26, .30, .09, 0xe3e8ed, { fin: 1 }); V.boite(M, 0, -.02, .13, .24, .10, .06, .03, 0x141d2a, { fin: 1 }); V.boule(M, .05, .03, .16, .022, 0xffd070, 1); V.boule(M, -.05, .03, .16, .022, 0xffd070, 1); for (const a of [-1, 1]) { V.boite(M, a*.29, -.03, 0, .16, .12, .16, .04, 0xe0954a, { fin: 1 }); halo(pt(M, a*.30, -.12, 0), .26, 0x6fc4ff, .5); }
    V.membre(M, [.08, -.06, -.12], [.14, .06, -.34], .022, 0x6d7d90); V.membre(M, [.14, .06, -.34], [.10, .10, -.52], .020, 0x8fa0b2); if (arret) { const k = .5+.5*Math.sin(t*43)*Math.sin(t*29); halo(pt(M, .10, .10, -.54), .55, 0xa8dcff, .9*k); } }
  // the ring station, very far: a large wheel turning slowly
  const a = LOIN[0]; if (a.p && enVue(a.p, a.r*1.3)) { const K = a.r, b = TR(RX(RZ(RY(TR(ID, ...a.p), .75), .32), .62), 0, 0, 0), m = RY(b, t*.05), c1 = 0x64748a, c2 = 0x3f4d61, n = 20;
    for (let i = 0; i < n; i++) { const w = i/n*Math.PI*2, q = RY(m, w); V.boite(q, 0, -.075*K, .86*K, .285*K, .15*K, .20*K, .04*K, i%5 ? c1 : c2); if (i%2) V.boite(q, 0, -.02*K, .963*K, .16*K, .035*K, .01*K, .002, 0xffd9a0, { e: .7 }); } for (let i = 0; i < 4; i++) { const w = i*Math.PI/2, S = Math.sin(w)*K, C = Math.cos(w)*K; V.membre(m, [S*.12, 0, C*.12], [S*.80, 0, C*.80], .030*K, c2); }
    V.cyl(m, 0, -.26*K, 0, .15*K, .52*K, .03*K, c1); V.cyl(m, 0, .26*K, 0, .09*K, .26*K, .02*K, c2); V.cyl(m, 0, -.02*K, 0, .19*K, .07*K, .02*K, 0xc08448); halo(pt(m, 0, .55*K, 0), .16*K, 0xff6a50, .7*Math.max(0, Math.sin(t*1.9))); halo(pt(m, 0, -.3*K, 0), .3*K, 0x6fb4ff, .35); }
  // a drifting satellite
  const s = LOIN[1]; if (s.p && enVue(s.p, s.r)) { const K = s.r*.42, m = RX(RY(TR(ID, s.p[0]+.4*K*Math.sin(t*.05), s.p[1]+.3*K*Math.sin(t*.07), s.p[2]), .9+.25*Math.sin(t*.06)), .35+t*.02 % 6.283); V.boite(m, 0, -.3*K, 0, .5*K, .6*K, .5*K, .06*K, 0xb99a5a); V.boite(m, 0, -.32*K, 0, .3*K, .64*K, .3*K, .03*K, 0x8fa0b2); for (const q of [-1, 1]) { V.boite(m, q*1.12*K, -.02*K, 0, 1.5*K, .035*K, .56*K, .01*K, 0x274a86, { mat: 11 }); V.membre(m, [q*.2*K, 0, 0], [q*.5*K, 0, 0], .03*K, 0x8fa0b2); } V.cyl(m, 0, .34*K, 0, .30*K, .06*K, .02*K, 0xdfe6ec, { tp: -.4 }); halo(pt(m, 0, .5*K, 0), .4*K, 0xff6a50, .7*(Math.sin(t*2.2) > .7)); }
}

// The passing ship: it drops out of warp, flies along the station, then warps away. Everything is computed from the time: nothing to remember from one
// frame to the next. e: a point of its route, as a share of the screen; bouts: where it appears and where it vanishes; liste: shifted when the open list would hide it.
const ROUTES = [{ e: [.25, .875], bouts: [.285, .58], liste: true, sens: 1, dec: -14, k: .95, p: null }, { e: [.70, .17], bouts: [.95, .49], sens: -1, dec: -52, k: .8, p: null }];   // below the front of the station; in front of the planet
const SAUT = { tour: 84, entre: .6, sort: .55, prepare: 1.7, reste: 1.3, loin: 17, elan: 1.5, v: .8 };   // seconds, metres, metres per second
const etire = (m, x, yz) => m.map((q, i) => i < 3 ? q*x : i < 9 ? q*yz : q);
function dessinePassant(v, t) {
  const c = (t+v.dec+SAUT.tour) % SAUT.tour-SAUT.entre; if (!v.p || !v.d) return; const S = SAUT, vit = Math.max(S.v, v.d/60), fin = Math.max(4, (v.d-S.elan)/vit), g = c-fin; if (g > S.sort+S.reste) return;
  const O = RY(TR(ID, v.p[0]+v.x0, v.p[1], v.p[2]), v.sens < 0 ? Math.PI : 0), k = v.k, y = .3*k, but = vit*fin+S.elan;   // frame of the route: x forward, 0 where it appears, but where it leaves
  const e = c < 0 ? 1+c/S.entre : 1, l = (1-e)**3, s = borne(g/S.sort, 0, 1), x = c < 0 ? -S.loin*l : g < 0 ? vit*c+S.elan*(1-Math.exp(-c*2.4)) : but+S.loin*s**3;
  const long = 1+7*l+7*s*s; if (s < 1) vaisseauPassant(etire(RX(TR(O, x+(long-1)*k*(c < 0 ? -2.9 : 2.4), 0, 0), Math.sin(t*.4)*.05), long, 1-.8*l-.85*s*s), k, t, long, 1+1.1*Math.exp(-Math.max(0, c)*1.8)+(g > -S.prepare ? 1.1*doux(-S.prepare, 0, g) : 0));
  if (c < S.reste) eclair(O, 0, y, c < 0 ? -1 : c, c < 0 ? doux(0, 1, e) : Math.exp(-c*3.4), -S.loin*.75, k);
  if (g > -S.prepare) { const p = doux(-S.prepare, 0, g); if (g < 0) halo(pt(O, x+2.9*k, y, 0), .3+1.1*p, 0x9fdcff, .7*p*p); else eclair(O, but+2*k, y, g-S.sort*.4, g < S.sort*.4 ? g/(S.sort*.4) : Math.exp(-(g-S.sort*.4)*3.4), S.loin*.75, k); }
}
// The warp flash: a glow, an opening ring and a streak of light towards where it comes from, or where it goes. u: seconds since the flash; f: its strength
function eclair(O, x, y, u, f, long, k) {
  if (f < .02) return; const c = pt(O, x, y, 0).map((q, i) => q+cam.E[i]*2); halo(c, 3.4*k*(.5+.5*f), 0x6fbcff, .85*f); halo(c, 1.5*k, 0xe6f7ff, f);
  V.boite(O, x+long*f/2, y-.05*f, 0, Math.abs(long)*f, .10*f, .10*f, .03*f, 0xbfe8ff, { e: 1.2 }); for (let i = 1; i < 12; i++) halo(pt(O, x+long*f*i/12, y, 0), .55*(1-i/14), 0x4a9cff, .42*f);
  if (u > 0) { const r = 2.5*k*(1-Math.exp(-u*3.2)); for (let i = 0; i < 40; i++) { const a = i*Math.PI/20; halo(pt(O, x, y+Math.cos(a)*r, Math.sin(a)*r), .30, 0x7fd0ff, .8*f); } }
}
function vaisseauPassant(M, k, t, long, feu) { // nose towards x; long: how much the warp stretches it; feu: engine power, 1 when cruising
  const c1 = 0x8796a8, c2 = 0x55657a; V.boite(M, 0, 0, 0, 4.2*k, .62*k, 1.0*k, .2, c1, { fin: 1, mat: 9 }); V.boite(M, 1.9*k, .04, 0, 2.0*k, .42*k, .64*k, .18, c1, { fin: 1 }); V.boite(M, -.9*k, .5*k, 0, 1.5*k, .42*k, .6*k, .12, c2, { fin: 1 }); V.boite(M, -.5*k, .86*k, 0, .5*k, .24*k, .4*k, .06, 0xffd9a0, { e: .7 });
  for (const s of [-1, 1]) { V.boite(M, -1.2*k, .05, s*.95*k, 2.2*k, .34*k, .5*k, .12, c2, { fin: 1 }); V.boite(M, -1.0*k, .22, s*1.1*k, 1.0*k, .06, .2*k, .02, 0xe0954a); for (let i = 0; i < 6; i++) V.boite(M, (.1+i*.32)*k, .26*k, s*.5*k, .16*k, .09*k, .03, .01, 0xffe0a8, { e: .9 });
    for (const y of [0, .3]) halo(pt(M, -2.45*k, y*k+.15, s*.85*k), (.75+.06*Math.sin(t*31))*(.6+.4*feu), 0x6fc4ff, .75*Math.min(1.3, feu)); halo(pt(M, 0, .3, s*.6*k), .3, s > 0 ? 0x6cf09a : 0xff6a50, .6*(Math.sin(t*3) > .3)); }
  halo(pt(M, (-2.45-.95/long)*k, .2, 0), 1.5*(.7+.3*feu), 0x4a90ff, .35*feu);
}
