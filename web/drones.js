// Announcements: a session that writes to several others in a row does not walk the rounds, a small drone flies to each one.
// A single message is still carried by the dev (COURSES.message, studio.js).
// Read before studio.js: nothing is called at load time, everything happens in the module's functions.
//
// The messages of one batch arrive two to five seconds apart (measured on real sessions): so the first one waits ENSEMBLE seconds, long
// enough to know whether it is alone. A drone only keeps session ids: places are read again at each step, the studio may be rebuilt.
'use strict';

const DRONES = (() => {
  const ENSEMBLE = 8, SUITE = 25, HAUT = 3.3, VITESSE = 5.2, LIT = 4.6;   // seconds, seconds, metres, metres per second, seconds on the spot
  const groupes = new Map(), vols = [];                                  // per writing session: what waits, what has left; the drones in the air

  const dehors = id => { const d = devs[id]; return d && d.vue && !d.part && !d.arrive ? d : null; };
  // Above whom, or what, to stay: the dev wherever he is, else his room, else the sleep pods. null: nobody here
  function chez(id) {
    const d = dehors(id); if (d) return { x: d.x+d.ox+d.ex, z: d.z+d.oz+d.ez, d };
    const s = salle(id) || etat.eteintes.some(q => q.id === id) && salle('#eteintes'); return s ? { x: s.cx, z: s.cz, d: null } : null;
  }
  const connue = id => !!(salle(id) || etat.eteintes.some(q => q.id === id) && salle('#eteintes'));

  function lache(g, m) { // one more drone, or the same one if it is already on its way to this session
    const v = vols.find(q => q.de === g.de && q.vers === m.vers && q.phase !== 'rentre'); if (v) { if (v.texte !== m.texte && !v.suite.includes(m.texte)) v.suite.push(m.texte); return; }   // it will say both, one after the other
    const o = chez(g.de) || chez(m.vers); if (!o) return; const n = g.n++, a = n*2.4;   // the golden angle: they fan out, never one on top of another
    vols.push({ de: g.de, vers: m.vers, texte: m.texte, suite: [], phase: 'monte', t: -.32*(vols.filter(q => q.de === g.de && q.phase === 'monte').length), n, x: o.x, y: 1.5, z: o.z, ax: o.x, az: o.z, dx: Math.sin(a)*.62, dz: Math.cos(a)*.62, r: a, k: 0, vx: 0, vz: 0, ok: false, c: (LOOK[g.de] || {}).haut || 0x5b8cc0 });
    const d = dehors(g.de); if (d) { d.elan = 'hourra'; d.elanFin = temps+1.5; d.elanBond = 0; }   // he throws them, arms in the air
  }
  function dit(g) { // a single line for the whole batch, counting as it goes
    const n = g.pour.size, t = T`${n} sessions told by ${nomDe(g.de)}`; if (g.ligne && journalVie.includes(g.ligne)) { g.ligne.texte = t; etatChange = true; } else { raconte(t); g.ligne = journalVie[0]; }
  }

  // A new message, seen live
  function prend(de, m, date) {
    let g = groupes.get(de); if (!g) groupes.set(de, g = { de, attend: [], pour: new Set(), n: 0, ouvert: false, date, fin: 0, ligne: null });
    if (!g.ouvert && g.attend.length && date-g.date > ENSEMBLE) seul(g);
    g.date = date; g.pour.add(m.vers); g.attend.push(m);
    if (!g.ouvert && g.pour.size > 1) g.ouvert = true;
    if (g.ouvert) { g.fin = temps+SUITE; for (const q of g.attend) lache(g, q); g.attend.length = 0; dit(g); }
    else { raconte(T`Message from ${nomDe(de)} to ${nomDe(m.vers)}`); g.ligne = journalVie[0]; }
  }
  function seul(g, sauf) { for (const m of g.attend) if (m !== sauf && salle(m.vers)) envoie(devs[g.de], { quoi: 'message', ...m }); g.attend.length = 0; g.pour.clear(); g.ligne = null; }   // on foot, as before

  function pasVol(v, dt) {
    v.t += dt; if (v.t < 0) { const o = chez(v.de); if (o) { v.x = v.ax = o.x; v.z = v.az = o.z; } return false; }
    const x0 = v.x, z0 = v.z, passe = (p) => { v.phase = p; v.t = 0; v.ax = v.x; v.ay = v.y; v.az = v.z; v.bx = null; };
    if (v.phase === 'monte') { const u = doux(0, 1.1, v.t); v.k = doux(0, .45, v.t); v.x = v.ax+v.dx*u; v.z = v.az+v.dz*u; v.y = mel(1.5, HAUT, u); if (v.t >= 1.1) passe('vole'); }
    else if (v.phase === 'vole' || v.phase === 'rentre') {
      const va = v.phase === 'vole', b = chez(va ? v.vers : v.de); if (!b) { v.k -= dt*2; return v.k <= 0; }   // it has just closed: the drone fades out
      const w = va ? place(v) : [0, 0], q = v.bx === null ? 1 : 1-Math.exp(-dt*5); if (v.bx === null) v.bx = v.bz = 0; v.bx += (b.x+w[0]-v.bx)*q; v.bz += (b.z+w[1]-v.bz)*q;   // smoothed: its target may jump (a dev coming out of the airlock)
      const bx = v.bx, bz = v.bz, by = va ? b.d ? b.d.assis > .5 ? 2.15 : 2.35 : 1.9 : 1.55, L = Math.hypot(bx-v.ax, bz-v.az), T0 = Math.max(1.3, L/VITESSE+.7), u = doux(0, 1, v.t/T0);
      v.x = mel(v.ax, bx, u); v.z = mel(v.az, bz, u); v.y = mel(v.ay, HAUT, doux(0, .25, v.t/T0))+(by-HAUT)*doux(.72, 1, v.t/T0); if (!va) v.k = 1-doux(.9, 1, v.t/T0); if (v.t >= T0) { if (!va) return true; passe('dit'); }
    } else { // on the spot: it reads its message, the dev turns to it and answers
      const b = chez(v.vers), w = place(v); if (b) { v.x += (b.x+w[0]-v.x)*(1-Math.exp(-dt*5)); v.z += (b.z+w[1]-v.z)*(1-Math.exp(-dt*5)); v.vise = b; if (b.d && b.d.v < .05 && v.t > .2 && v.t < LIT-1.4 && !(b.d.ecoute >= .5)) { b.d.ecoute = .5; b.d.vu = v; } }
      if (v.suite.length && v.t > LIT-1.4) { v.texte = v.suite.shift(); v.t = .3; }
      if (!v.ok && v.t > LIT-1.3) { v.ok = true; if (b && b.d && !b.d.bulle) bulle(b.d, T('Got it!'), 'ok', 1.7); } if (v.t > LIT) passe('rentre');
    }
    const q = 1-Math.exp(-dt*7); v.vx += ((v.x-x0)/dt-v.vx)*q; v.vz += ((v.z-z0)/dt-v.vz)*q; const vise = v.phase === 'dit' && v.vise && Math.hypot(v.vise.x-v.x, v.vise.z-v.z) > .1 ? Math.atan2(v.vise.x-v.x, v.vise.z-v.z) : Math.hypot(v.vx, v.vz) > .4 ? Math.atan2(v.vx, v.vz) : v.r; v.r += angle(v.r, vise)*(1-Math.exp(-dt*6));
    return false;
  }
  // In front of the one it tells; two drones at the same place (the sleeping ones share one) stand on either side
  function place(v) { const lieu = q => salle(q.vers) ? q.vers : ''; let i = 0; for (const q of vols) { if (q === v) break; if (lieu(q) === lieu(v) && q.phase !== 'rentre' && q.phase !== 'monte') i++; } const a = [1.25, -1.35, 2.2, -2.3][i%4]; return [Math.sin(a)*1.05, Math.cos(a)*1.05]; }

  function montre(v, t) {
    if (v.k <= .01 || v.t < 0) return; const k = v.k*1.15, y = v.y+.035*Math.sin(t*2.6+v.n), av = Math.hypot(v.vx, v.vz), M = RX(RY(TR(ID, v.x, y, v.z), v.r), Math.min(.32, av*.06)); for (let i = 0; i < 9; i++) M[i] *= k;
    V.boite(M, 0, -.09, 0, .34, .17, .40, .07, 0xe3e8ed, { fin: 1 }); V.boite(M, 0, .06, -.02, .24, .05, .28, .02, v.c); V.boite(M, 0, -.05, .19, .22, .09, .05, .03, 0x141d2a, { fin: 1 }); const dit = v.phase === 'dit';
    for (const a of [-1, 1]) V.s.met(TR(M, a*.05, -.002, .222), .022, dit ? .012+.014*Math.abs(Math.sin(t*11)) : .022, .01, .009, 0x6fe8ff, 1.2);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const x = a*.30, z = b*.27; V.membre(M, [a*.12, .01, b*.12], [x, .05, z], .020, 0x6d7d90); V.cyl(M, x, .02, z, .035, .07, .012, 0x33404f); V.cyl(M, x, .085, z, .165, .012, .004, 0x9fb3c8); V.boite(RY(TR(M, x, .098, z), t*31*a*b+v.n), 0, 0, 0, .30, .008, .03, .003, 0x4d5c6e); }   // the propellers
    if (v.phase !== 'rentre') { V.boite(M, 0, -.30, .02, .30, .19, .035, .01, 0xf0c54c); V.boite(M, 0, -.29, .042, .24, .13, .008, .003, 0xfaf7ee, { e: .15 }); for (const a of [-1, 1]) V.membre(M, [a*.10, -.08, .02], [a*.10, -.13, .02], .012, 0x33404f); }   // the envelope, left on the spot
    halo(pt(M, 0, .02, .24), .42*k, 0x6fe8ff, .45*v.k); halo(pt(M, 0, .12, -.18), .30*k, v.n%2 ? 0xff8a5a : 0x6cf09a, .5*v.k*Math.max(0, Math.sin(t*6+v.n))); if (v.x > SAS+.3 && v.x < PLAN.L-.3 && v.z > .3 && v.z < PLAN.D-.3) taches.push([v.x, v.z, .034, .30*v.k]);
    if (dit) { const f = doux(0, .3, v.t)*(1-doux(LIT-.4, LIT, v.t)); lumiere(v.x, v.z, 1.7, 0x8fdcff, .5*f); if (v.t < LIT-.5) bulles.push(['mot', v.texte, v.x, y+.32, v.z]); }
  }

  const module = {
    nom: 'drones', connue, prend,
    aPied(sauf) { for (const g of groupes.values()) seul(g, sauf); groupes.clear(); },   // out of order: what was waiting leaves as before
    recu(av, n, direct) {
      if (direct) { groupes.clear(); vols.length = 0; return; }
      for (const [de, g] of groupes) if (!g.ouvert && g.attend.length && n.maintenant-g.date > ENSEMBLE) { seul(g); groupes.delete(de); }
    },
    pas(dt) {
      for (const [de, g] of groupes) if (g.ouvert && temps > g.fin) groupes.delete(de);
      for (let i = vols.length-1; i >= 0; i--) if (pasVol(vols[i], dt)) vols.splice(i, 1);
    },
    dessine(t) { for (const v of vols) montre(v, t); }
  };
  MODULES.push(module); return module;
})();
