// The session that uses the most (etat.pc.gourmande, chosen by engine/machine.py): the one with the largest share of the processor, graphics card or
// memory. Recognised at a glance from afar: a lightning bolt and a figure under its label, a golden cable around its room, a bolt floating in the
// middle. Read before studio.js: nothing is called at load time.
'use strict';

const GOURMANDE = (() => {
  const OR = 0xffcf4a, CLAIR = 0xfff0b8, ECLAIR = [[.02, .27, -.54, .62], [0, 0, 1.47, .40], [-.02, -.27, -.54, .62]];   // x, y, tilt, length: three bars make the lightning bolt
  let id = null, montre = null, k = 0, phase = 0;
  const NOMS = [['processeur', T('of the processor')], ['carte', T('of the graphics card')], ['memoire', T('of the memory')]];
  const module = {
    nom: 'gourmande',
    // The tag under the label of this session, or nothing: what it uses the most, in plain words
    mention(e) {
      if (!e || e.id !== etat.pc.gourmande || !e.prend) return ''; const [cle, nom] = NOMS.reduce((a, b) => e.prend[b[0]] > e.prend[a[0]] ? b : a);
      return `<div class="fort" title="${T('The session using the most resources right now')}"><i></i><b>${T`${Math.round(e.prend[cle])}%`}</b> ${nom}</div>`;
    },
    recu(avant, apres, direct) { id = salle(apres.pc.gourmande) ? apres.pc.gourmande : null; if (direct) { montre = id; k = id ? 1 : 0; } },
    pas(dt) { // one goes out, then the other lights up
      if (montre !== id || !id) { k = Math.max(0, k-dt/.7); if (!k) montre = id; } else k = Math.min(1, k+dt/1.1); phase = (phase+dt*.22) % 1;
    },
    dessine(t) {
      const s = k > .01 && montre && salle(montre); if (!s) return; const M = repere(s), a = .10, l = s.l-2*a, p = s.p-2*a, tour = 2*(l+p), q = doux(0, 1, k);
      for (const [x, z, w, d] of [[s.l/2, a, l, .11], [s.l/2, s.p-a, l, .11], [a, s.p/2, .11, p], [s.l-a, s.p/2, .11, p]]) V.boite(M, x, .036, z, w, .018, d, .006, OR, { e: .8*q });
      for (let i = 0; i < 10; i++) { let u = ((phase+i/10) % 1)*tour, x, z; if (u < l) [x, z] = [a+u, a]; else if ((u -= l) < p) [x, z] = [s.l-a, a+u]; else if ((u -= p) < l) [x, z] = [s.l-a-u, s.p-a]; else [x, z] = [a, s.p-a-(u-l)]; V.boule(M, x, .07, z, .12*q, CLAIR, 1.2); halo(pt(M, x, .10, z), 1.1, OR, .55*q); }
      const y = 2.35+.10*Math.sin(t*1.6), C = RY(TR(M, s.l/2, y, s.p/2+.2), cam.az+.35*Math.sin(t*.9)); for (const [x, h, r, long] of ECLAIR) V.boite(RZ(TR(C, x*q, h*q, 0), r), 0, -long/2*q, 0, .15*q, long*q, .12*q, .02, OR, { e: 1 });
      halo(pt(C, 0, 0, 0), 2.1, OR, .34*q*(.8+.2*Math.sin(t*3))); lumiere(s.cx, s.cz, 3.2, OR, .35*q);
    }
  };
  MODULES.push(module); return module;
})();
