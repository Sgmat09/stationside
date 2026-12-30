// The notes: a session that has finished its work leaves a note on the lectern, in front of the human's desk. It stays there until the human
// looks at it: a click on the room of the session, or on the note in the panel of the desk. engine/state.py decides of the notes and keeps them
// from one start to the next (etat.notes, most recent first); here, the walk of the dev, the lectern and the words. Read before studio.js.
'use strict';

const NOTES = (() => {
  const OR = 0xffcf4a, VERT = 0x2f9e5f, ROUGE = 0xd9483e, PAPIER = 0xfdf6e3, ENCRE = 0xb9ae98, PLACES = 8, vues = new Map(), connues = new Set(); let P = null, M = null, X = 0, depot = null, lue = null, affichee = '', k = 0;
  const cle = n => n.id+'@'+n.date, toutes = () => etat ? etat.notes.filter(n => !(vues.get(n.id) >= n.date)) : [];
  const enRoute = n => persos.some(p => [p.cours, ...(p.courses || [])].some(c => c && c.quoi === 'note' && c.cle === cle(n) && !c.remis));
  const couleur = id => { if (LOOK[id]) return LOOK[id].haut; const v = VISAGES.find(q => Array.isArray(q) && q[0] === id); return v ? TEINTES[v[1]] : TEINTES[empreinte(id) % TEINTES.length]; };
  const mots = n => n.erreur ? T('Stopped on an error') : T('Finished'), quand = n => n.duree ? T`${ech(n.quand)}, after ${ech(n.duree)} of work` : ech(n.quand);
  function signe(d, m, erreur, t, e) { // a tick, or an exclamation mark; t: its size
    if (erreur) { d.boite(m, 0, -.12*t, 0, .24*t, .66*t, .02, .006, ROUGE, { e }); d.boite(m, 0, -.50*t, 0, .24*t, .22*t, .02, .006, ROUGE, { e }); }
    else { d.boite(RZ(TR(m, -.26*t, -.10*t, 0), .80), 0, -.24*t, 0, .20*t, .48*t, .02, .006, VERT, { e }); d.boite(RZ(TR(m, .14*t, .06*t, 0), -.62), 0, -.46*t, 0, .20*t, .92*t, .02, .006, VERT, { e }); }
  }
  function feuille(d, m, n, t, e = .25) { // an upright sheet in the plane x, y of m: a band in the colour of the session, some lines, and the sign
    d.boite(m, 0, -.42*t, 0, t, .84*t, .016, .006, PAPIER, { e }); d.boite(m, 0, .24*t, .008, t, .18*t, .016, .006, couleur(n.id), { e: .45 });
    signe(d, TR(m, -.22*t, -.08*t, .016), n.erreur, .46*t, .4); for (const [y, l] of [[.06, .34], [-.08, .34], [-.22, .22]]) d.boite(m, .12*t+l*t/2-.02*t, y*t, .010, l*t, .05*t, .01, .003, ENCRE, { e: .15 });
  }
  const module = {
    nom: 'notes', toutes, couleur,
    de: id => toutes().find(n => n.id === id),
    // The human looks at it: it leaves the lectern at once, and the engine forgets it. Its text stays readable as long as the panel is open.
    regarde(id, montree) { const n = module.de(id); if (!n || montree && cle(n) !== affichee) return; lue = n; vues.set(n.id, n.date); etatChange = true; reveille(); agir({ quoi: 'vu', notes: { [n.id]: n.date } }); },
    oublie() { lue = null; },   // the panel closes
    toutVu() { const L = toutes(); if (!L.length) return; for (const n of L) vues.set(n.id, n.date); etatChange = true; reveille(); agir({ quoi: 'vu', notes: Object.fromEntries(L.map(n => [n.id, n.date])) }); },
    // In the panel of a session: what it said when it finished
    fiche(id) { const n = module.de(id) || lue && lue.id === id && lue; if (n) affichee = cle(n); return n ? `<div class="demande fini${n.erreur ? ' rate' : ''}"><h3>${mots(n)}</h3>${n.texte ? `<p>${ech(n.texte)}</p>` : ''}<small>${quand(n)}</small></div>` : ''; },
    // In the panel of the desk: every note
    liste() {
      const L = toutes(); if (!L.length) return ''; return `<h3>${L.length > 1 ? T`${L.length} notes on your lectern` : T`${L.length} note on your lectern`}</h3>`+L.map(n => `<div class="bloc va c-${n.erreur ? 'alerte' : 'travail'}" data-note="${ech(n.id)}"><div class="ti"><i class="past" data-f="${hexa(couleur(n.id))}"></i>${ech(n.nom)}</div><p class="r-${n.erreur ? 'alerte' : 'bon'}">${mots(n)}</p>${n.texte ? `<p>${ech(salle(n.id) ? abrege(n.texte, 260) : n.texte)}</p>` : ''}<p class="pale">${quand(n)}</p></div>`).join('')
        +`<button type="button" class="plat" data-note="*">${L.length > 1 ? T('All seen') : T('Seen')}</button>`;
    },
    clic(id) { if (id === '*') module.toutVu(); else if (salle(id)) ouvre(id); else module.regarde(id); },
    // The errand of the dev: to the lectern, the sheet in hand
    *depose(p, c) {
      const tant = () => !p.part && toutes().some(n => cle(n) === c.cle); if (c.remis || !depot || !tant()) return; p.porte = 'dossier'; p.etiq = ['port', T('Note')]; yield* attendre(p, .3);
      const la = yield* aller(p, depot.x-(p.n % 2)*.22, depot.z+((p.n % 3)-1)*.16, { v: 1.6, tant }); if (la) { yield* tourner(p, depot.r); p.mode = 'pose'; yield* attendre(p, .5); } p.porte = null; p.etiq = null; c.remis = true; if (!la) return; bulle(p, c.erreur ? T('It did not work') : T('I’m done!'), c.erreur ? 'caisse rate' : 'ok', 2.4); yield* attendre(p, 1.3, tant); p.mode = 'debout';
    },
    batis() { // the lectern, tilted towards us, between the desk and the corridor; the devs come to its left
      const s = salle('#bureau'); if (!s) return; M = repere(s); X = s.l-1.95; const z = 4.42, bois = COUL.boisFonce; P = RX(TR(M, X, .84, z), -1.0);
      D.boite(M, X, 0, z, 1.5, .50, .34, .03, nuance(bois, .9)); D.boite(M, X, .02, z+.175, 1.3, .42, .02, .006, 0xd9b45a); D.boite(M, X, .04, z+.182, 1.24, .38, .02, .006, nuance(bois, .95)); D.boite(P, 0, -.50, -.07, 2.10, 1.0, .06, .03, bois); D.boite(P, 0, -.46, -.03, 2.0, .92, .03, .015, 0x2c4468); D.boite(P, 0, -.52, -.01, 2.10, .05, .07, .015, 0xd9b45a);
      obstacle(s.x+X-1.02, s.z+z-.42, s.x+X+1.02, s.z+z+.40); depot = { x: s.x+X-1.50, z: s.z+4.36, r: Math.PI/2 };   // to the left: there is no room to stand between the lectern and the desk
    },
    recu(avant, apres, direct) {
      if (vues.size > 200) vues.clear(); for (const n of toutes()) { const c = cle(n); if (connues.has(c)) continue; connues.add(c); if (!avant) continue; raconte(n.erreur ? T`${n.nom} stopped on an error` : T`${n.nom} has finished: a note is waiting for you`); if (!direct) envoie(devs[n.id], { quoi: 'note', cle: c, erreur: n.erreur }); }
      if (direct) k = toutes().length ? 1 : 0;
    },
    pas(dt) { k = borne(k+(toutes().some(n => !enRoute(n)) ? dt/.6 : -dt/.5), 0, 1); },
    dessine(t) {
      if (!P) return; const L = toutes().filter(n => !enRoute(n)); L.slice(0, PLACES).forEach((n, i) => feuille(V, RZ(TR(P, -.72+(i%4)*.48, .24-(i >> 2)*.44, .012), .05*Math.sin(empreinte(n.id) % 7)), n, .42));
      if (k < .02) return; const n = L[0], y = 1.95+.07*Math.sin(t*1.8), C = RY(TR(M, X+.40, y, 4.42), cam.az+.30*Math.sin(t*.8)), q = doux(0, 1, k); if (n) feuille(V, C, n, .62*q, .45); halo(pt(C, 0, 0, -.1), 1.7*q, OR, .42*q); const c = pt(M, X, 1, 4.42); lumiere(c[0], c[2], 1.9, OR, .55*q);
    }
  };
  MODULES.push(module); return module;
})();
