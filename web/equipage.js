// The crew quarters: six bunk beds and a small lounge. A session idle for more than half an hour sleeps here, and at night all the idle
// ones (lieuVoulu, studio.js). At the far end, the door of the sleep pods. Loaded before studio.js: nothing is called while loading.
'use strict';

const EQUIPAGE = (() => {
  const N = 6, PAS = 1.045, X0 = .68, L = .90, TETE = 2.20, HAUTS = [.50, 1.20], ALLEE = 2.66;   // N beds, their spacing, the middle of the first, their width, their end on the aisle side, the height of both bunks, where you stand before climbing in
  const ORDRE = [5, 3, 1, 4, 2, 0, 4, 2, 0, 5, 3, 1];   // two who follow each other never climb at the same spot
  const PI = Math.PI, dormeurs = new Set();          // everyone asleep, here or elsewhere (ambiances.js draws their Zs)
  function meuble(s) {
    const M = repere(s), F = { fin: 1 }, bois = 0xa9805a, metal = 0x4b5b6e; s.lits = [];
    for (let i = 0; i < N; i++) { const x = X0+i*PAS;
      for (const a of [-1, 1]) for (const z of [.20, TETE]) D.boite(M, x+a*(L/2-.01), 0, z, .07, 1.44, .07, .015, metal);
      HAUTS.forEach((y, h) => { D.boite(M, x, y-.20, (TETE+.16)/2, L, .09, TETE-.12, .02, bois); D.boite(M, x, y-.12, (TETE+.16)/2, L-.12, .12, TETE-.20, .05, 0xe9e6de, F); D.boite(M, x, y-.03, .62, L-.14, .07, .78, .03, 0x5f7f8c, F); D.boite(M, x, y-.02, TETE-.30, L-.32, .10, .34, .05, 0xfbfaf6, F); for (const a of [-1, 1]) D.boite(M, x+a*(L/2-.02), y-.14, (TETE+.16)/2, .05, .17, TETE-.14, .015, nuance(bois, .86)); D.boite(M, x, y-.16, TETE+.02, L-.08, .11, .05, .015, nuance(bois, .92)); });
      if (i % 2 === 0 && i < N) { const e = x+PAS/2; for (const a of [-1, 1]) D.boite(M, e+a*.13, 0, TETE+.09, .035, 1.34, .035, .01, 0x8fa0b2); for (let k = 0; k < 4; k++) D.boite(M, e, .26+k*.28, TETE+.09, .28, .03, .03, .01, 0x8fa0b2); }   // one ladder for two beds
    }
    for (let k = 0; k < 2*N; k++) { const i = ORDRE[k], h = k < N ? 1 : 0, x = s.x+X0+i*PAS; s.lits.push({ x, z: s.z+.34, r: PI, y: HAUTS[h], h, ax: h ? x+(i%2 ? -PAS/2 : PAS/2) : x, az: s.z+ALLEE }); }   // the upper bunks first (easier to see), starting from the door
    bloc(s, .12, .1, X0+(N-1)*PAS+L/2+.02, TETE+.06, .2);
    // the lounge, in front: sofa against the wall of the pods, low table, armchair, lockers
    D.cyl(M, 2.05, 0, 4.28, .92, .025, .01, 0x2f6f68); D.cyl(M, 2.05, .026, 4.28, .80, .006, .002, 0x3d8279);
    canape(M, .60, 4.28, PI/2, 1.42, 0x4f8f88); bloc(s, .12, 3.60, .98, 4.98); D.cyl(M, 1.72, 0, 4.28, .22, .03, .01, 0x3d4a5b); D.cyl(M, 1.72, .03, 4.28, .04, .33, .01, 0x3d4a5b); D.cyl(M, 1.72, .36, 4.28, .36, .05, .02, COUL.bois); blocRond(s, 1.72, 4.28, .36, .2); livres(M, 1.66, .41, 4.36, 3, 17); tasse(M, 1.86, .41, 4.14, 0xe5b53a);
    fauteuil(M, 2.82, 4.36, -1.9, 0xd98a4a); bloc(s, 2.44, 3.98, 3.20, 4.76); plante(M, 3.62, 4.72, .85, 1); bloc(s, 3.44, 4.54, 3.80, 4.90);
    for (let i = 0; i < 4; i++) { const x = 4.40+i*.54; D.boite(M, x, 0, 4.74, .52, 1.02, .46, .025, [0x5b8a84, 0x4f7f79][i%2]); D.boite(M, x, .06, 4.505, .44, .88, .02, .01, [0x6b9a93, 0x5f8f88][i%2]); for (let k = 0; k < 3; k++) D.boite(M, x, .78-k*.05, 4.49, .22, .018, .012, .003, 0x33404f); D.boite(M, x+.15, .48, 4.485, .03, .09, .02, .006, 0xe0b34d); } D.boite(M, 5.21, 1.02, 4.74, 2.20, .035, .50, .012, COUL.bois); livres(M, 4.45, 1.055, 4.72, 4, 23); D.cyl(M, 5.25, 1.055, 4.74, .09, .14, .02, 0x4b6b8c); D.boule(M, 5.25, 1.27, 4.74, .13, COUL.vert3); D.boite(M, 5.86, 1.055, 4.74, .36, .20, .22, .04, 0xb8483e, F); D.boite(M, 5.86, 1.10, 4.855, .24, .10, .01, .004, 0xffe0a0, { e: .7 }); bloc(s, 4.12, 4.50, 6.34, 5.0);   // lockers, books and a small radio
  }
  // Going to bed (k = 0 standing in the aisle, 1 lying, head towards us): climbs first for an upper bunk, then slides in feet first
  function etend(p, q, k) {
    const g = q.h ? .42 : 0, m = g ? borne(k/g, 0, 1) : 1, u = doux(g, 1, k), y0 = q.h ? (q.y-.06)*doux(0, 1, m) : 0; p.couchette = q; p.siege = null; p.assis = 0; p.v = p.ox = p.oz = p.ex = p.ez = 0; p.mode = 'debout'; p.porte = null; p.regard = 0;
    p.x = mel(q.ax, q.x, doux(0, .4, u)); p.z = mel(q.az-.16*Math.min(1, m), q.z, u); p.y = mel(y0, q.y+.10, u); p.r = q.r; p.couche = u; p.geste = q.h && u < .05 && k > .02 ? 'leve' : u > .1 ? 'allonge' : null; p.haut = mel(1.86, .55, u); p.lit01 = k;
  }
  // somebody is climbing there, or coming down: wait in the aisle, or in bed
  const pris = (p, q) => Object.values(devs).some(o => o !== p && (o.couchette && o.lit01 > 0 && o.lit01 < 1 && Math.abs(o.couchette.ax-q.ax) < .7 || o.vise && o.lieu === 'route' && !o.scene && Math.abs(o.vise.ax-q.ax) < .7 && Math.hypot(o.x-o.vise.ax, o.z-o.vise.az) < 1));
  function* approche(p, q, tant) {
    p.vise = null; if (!(yield* aller(p, q.ax, q.az+.55, { tant }))) return false; while (pris(p, q)) { if (!tant()) return false; yield; }
    p.vise = q; return yield* aller(p, q.ax, q.az, { tant });
  }
  function* monte(p, q, tant) {
    yield* tourner(p, q.r); yield* attendre(p, .3); let k = 0; const d = (q.h ? 2.6 : 1.5)*(p.presse ? .55 : 1); while (k < 1) { if (!tant()) return yield* descend(p), false; k = Math.min(1, k+p.dt/d); etend(p, q, k); yield; } dort(p); return true;
  }
  function pose(p, q) { etend(p, q, 1); dort(p); }   // at once, when nobody was watching
  function dort(p) { const dit = p.ecoute > 0; p.yeux = !dit; p.geste = 'allonge'; if (dit) dormeurs.delete(p); else dormeurs.add(p); }   // a message: the eyes open, just long enough to hear it
  function* descend(p) {
    const q = p.couchette; if (!q) return; p.lieu = 'route'; dormeurs.delete(p); p.yeux = false; yield* attendre(p, .35); while (p.lit01 === 1 && pris(p, q)) yield; let k = p.lit01; const d = q.h ? 2.2 : 1.2; while (k > 0) { k = Math.max(0, k-p.dt/d); etend(p, q, k); yield; }
    p.couchette = null; p.couche = p.y = p.assis = 0; p.haut = undefined; p.x = q.ax; p.z = q.az-.16; p.geste = 'etire'; yield* attendre(p, .9); p.geste = null;
  }
  MODULES.push({
    nom: 'equipage',
    dessine() { // each blanket, in the colour of its session
      for (const k in devs) { const p = devs[k], q = p.couchette; if (!q || !p.vue || p.couche < .6) continue; const u = doux(.6, 1, p.couche), res = .010*Math.sin(p.t*1.2), M = TR(ID, q.x, q.y, q.z), c = p.look.haut, F = { fin: 1 };
        V.boite(M, 0, -.02, .48, L-.13, (.30+res)*u, .72, .11, c, F); V.boite(M, 0, -.02, .36, L-.13, (.43+res)*u, .74, .15, c, F); V.boite(M, 0, -.02, .90, L-.12, (.33+res)*u, .20, .07, 0xf3efe6, F); }   // higher over the feet
    }
  });
  return { dormeurs, meuble, approche, monte, descend, pose, dort };
})();
