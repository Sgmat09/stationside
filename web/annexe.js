// The other computers of the human (settings: computers): each one is a small station moored behind ours, with its reactor and its robots. When a computation
// leaves for it, its shuttle comes to fetch a crate above the room, and brings the results back at the end. None linked: nothing at all is drawn.
// Read before studio.js: nothing is called at load time.
'use strict';

const ANNEXES = (() => {
  const MAX = 4, ALLER = 3.4, CHARGE = 1.7, HAUT = 3.0, etiq = new Map();   // seconds of flight, seconds above the room, metres
  let L = [], n = 0;                                                       // each: what is known of the computer, its place, its shuttle
  const nomme = id => L.find(a => a.id === id), taches = a => a.o.taches, pctA = v => T`${Math.round(v)}%`;
  const mots = o => ({ ouvert: taches({ o }).length ? taches({ o }).length > 1 ? T`${o.taches.length} jobs` : T('1 job') : T('free'), eteint: T('off'), pause: T('not used'), inconnu: T('calling…') })[o.etat];
  // The task of a room that is this job: the room knows how far it is
  const suivi = t => { for (const e of etat.sessions) for (const w of e.travaux) if (w.nom === t.id) return [e, w]; return [sess(t.session) || null, null]; };

  // At the top right of the station whatever its size: a part of the screen in the base view, then a fixed place in space, a little behind
  function place(c, glisse) { // c: the base camera
    n = L.length; if (!n) return; const r = Math.min((n < 3 ? .098 : .070)*c.h, (n < 3 ? .054 : .0375)*c.l)/c.k, { R, U, E } = c, pas = Math.min(n < 3 ? .118 : .078, r*2.3*c.k/c.l);
    L.forEach((a, i) => { const u = (.957-pas*(n-.5-i)-.5)*c.l/c.k, w = (.5-(n < 3 ? .158 : .168))*c.h/c.k; a.g = r/2.25; a.but = [0, 1, 2].map(j => [c.x, c.y, c.z][j]+R[j]*u+U[j]*w-E[j]*24); if (!glisse || !a.p) a.p = [...a.but]; });   // the view has turned: they glide to their new place
  }
  const quai = a => { const M = repereA(a, 0); return pt(M, 1.42, .52, .30); };
  function repereA(a, t) { const M = RY(TR(ID, a.p[0], a.p[1]+a.g*.10*Math.sin(t*.7+a.r), a.p[2]), .10+.04*Math.sin(t*.31+a.r)); for (let i = 0; i < 9; i++) M[i] *= a.g; return M; }

  // The shuttle: errands one after the other; six waiting at most
  function course(a, id, retour) { if (!salle(id) || a.courses.length > 5) return; a.courses.push({ vers: id, retour }); }
  function vol(a, dt) {
    const v = a.v; v.t += dt; if (v.phase === 'quai') { if (a.courses.length && a.o.etat === 'ouvert') Object.assign(v, a.courses.shift(), { phase: 'va', t: 0 }); return; }
    if (!salle(v.vers)) { v.phase = 'quai'; v.t = 0; return; }
    if (v.phase === 'va' && v.t >= ALLER) { v.phase = 'la'; v.t = 0; } else if (v.phase === 'la' && v.t >= CHARGE) { v.phase = 'rentre'; v.t = 0; } else if (v.phase === 'rentre' && v.t >= ALLER) { v.phase = 'quai'; v.t = 0; a.recu = v.retour ? 0 : 1; }
  }
  function navette(a, t) {
    const v = a.v, q = quai(a), s = salle(v.vers), g0 = a.g*.62, au = v.phase === 'quai' || !s; let p = [q[0], q[1]+a.g*.10*Math.sin(t*.7+a.r), q[2]], g = g0, cap = Math.PI*.5, u = 0, vite = 0;
    if (!au) { const b = [s.cx, HAUT+.05*Math.sin(t*2.1), s.cz]; u = v.phase === 'la' ? 1 : doux(0, 1, v.t/ALLER); if (v.phase === 'rentre') u = 1-u; vite = v.phase === 'la' ? 0 : Math.sin(Math.PI*Math.min(1, v.t/ALLER));
      const devant = 40*doux(0, .10, u)*(1-doux(.80, 1, u)); p = [0, 1, 2].map(i => mel(q[i], b[i], u)+cam.E[i]*devant); p[1] += Math.sin(Math.PI*u)*1.4; g = mel(g0, .92, u); const dx = b[0]-q[0], dz = b[2]-q[2]; cap = Math.atan2(dx, dz)+(v.phase === 'rentre' ? Math.PI*doux(0, .25, v.t/ALLER) : 0); }   // along the line of sight, nothing moves on screen: in front of the station while it crosses it
    const M = RX(RY(TR(ID, ...p), cap), .22*vite); for (let i = 0; i < 9; i++) M[i] *= g; const c = a.o.etat === 'ouvert' ? 0xe0954a : 0x6a5a4c;
    V.boite(M, 0, 0, -.10, .62, .40, 1.05, .14, 0xe3e8ed, { fin: 1 }); V.boite(M, 0, .04, .62, .44, .30, .50, .13, 0xe3e8ed, { fin: 1 }); V.boite(M, 0, .22, .62, .34, .16, .34, .06, 0x24507a, { fin: 1, e: .15 }); for (const k of [-1, 1]) { V.boite(M, k*.42, .06, -.30, .22, .22, .62, .08, c, { fin: 1 }); V.cyl(M, k*.42, .10, -.66, .09, .14, .02, 0x2b3645, { rx: Math.PI/2 }); if (!au) halo(pt(M, k*.42, .17, -.78), g*(.5+.5*vite), 0x5aa9f0, .5+.4*vite); }
    const porte = !au && (v.retour ? v.phase === 'va' || v.phase === 'la' && v.t < CHARGE*.5 : v.phase === 'rentre' || v.phase === 'la' && v.t >= CHARGE*.5);   // the crate hangs under the shuttle
    if (porte || !au && v.phase === 'la') { const k = porte ? 1 : 0, h = v.phase === 'la' ? 1.25*(1-Math.abs(v.t/CHARGE*2-1)) : 0, C = TR(M, 0, -.42-h, -.05); if (porte) { V.boite(C, 0, 0, 0, .46, .36, .46, .04, v.retour ? 0x6cc28a : 0x5b8cc0, { fin: 1 }); V.boite(C, 0, .15, 0, .48, .06, .48, .01, 0xf0f3f6); } if (h > .02) { V.membre(M, [0, 0, -.05], [0, -.42-h+.36*k, -.05], .014, 0x9fb3c8); lumiere(s.cx, s.cz, 1.8, 0x8fdcff, .45*h); } }
    if (!au && v.phase !== 'la') halo(pt(M, 0, .1, .9), g*.5, 0xfff0c8, .5);
  }

  function station(a, t, dt) {
    const o = a.o, M = repereA(a, t), F = { fin: 1 }, on = o.etat === 'ouvert', cpu = on ? (o.processeur ?? (o.coeurs ? 100*o.pris/o.coeurs : 20))/100 : 0; a.k += ((on ? 1 : 0)-a.k)*(1-Math.exp(-dt*2)); a.w += dt*(.3+3.4*cpu)*a.k; const k = a.k, C = (vif, mort) => k > .5 ? vif : mort, blanc = C(0xd3dbe3, 0x5b6777), gris = C(0x6d7d92, 0x3a4656);
    V.boite(M, 0, -.02, 0, 2.6, .30, 2.1, .16, blanc, F); V.boite(M, 0, -.34, 0, 1.9, .36, 1.5, .14, gris, F); V.boite(M, 0, -.62, 0, .9, .32, .8, .12, C(0x55677d, 0x323d4b), F); V.boite(M, 0, .28, 0, 2.36, .03, 1.86, .01, C(0x8b9bad, 0x465364));
    V.boite(M, 0, .30, -.86, 2.36, .92, .12, .04, blanc, F); V.boite(M, -1.14, .30, -.10, .10, .62, 1.52, .04, blanc, F); V.boite(M, -.30, .78, -.79, 1.1, .26, .02, .01, 0x16304a, { e: .25*k });
    V.cyl(M, 1.42, .28, .30, .62, .12, .04, gris); V.cyl(M, 1.42, .40, .30, .50, .02, .005, C(0xe0954a, 0x6a5a4c)); V.boite(M, 1.18, .02, .30, .5, .22, .5, .06, gris, F);   // the pad of the shuttle
    // the reactor, at the pace of its processor
    V.cyl(M, -.55, .31, -.32, .36, .14, .03, C(0x3d4a5b, 0x2c3542)); V.cyl(M, -.55, .45, -.32, .22, .52, .04, 0x2f8fd0, { e: (.25+.95*cpu)*k }); V.cyl(M, -.55, .97, -.32, .30, .12, .03, C(0x3d4a5b, 0x2c3542)); for (let i = 0; i < 3; i++) { const w = a.w+i*2.094; V.boite(M, -.55+Math.cos(w)*.32, .46, -.32+Math.sin(w)*.32, .07, .50, .07, .02, C(0xb9c3cd, 0x4a5768)); }
    if (k > .05) { const chaud = cpu > .85 ? 0xff7a4a : cpu > .55 ? 0xffc45a : 0x5fc8ff; halo(pt(M, -.55, .72, -.1), a.g*(1.2+.8*cpu), chaud, (.28+.22*cpu)*k); }
    // the racks: as many lamps as cores at work
    const pris = on && o.coeurs ? o.pris/o.coeurs : 0; for (let i = 0; i < 2; i++) { const x = .35+i*.46; V.boite(M, x, .30, -.62, .36, .78, .30, .03, C(0x22303f, 0x1c2530), F); for (let j = 0; j < 5; j++) for (const q of [-1, 1]) { const la = (i*5+j+.5)/10 < pris, b = la && Math.sin(t*(5+i)+j*2.3+q) > -.4; V.boite(M, x+q*.08, .38+j*.13, -.465, .10, .05, .012, .004, la ? 0x6cf09a : 0x3b5166, { e: la ? (b ? 1 : .25) : .10*k }); } }
    // one robot for each job, three at most; none when it is off
    const T0 = on ? Math.min(3, taches(a).length) : 0; for (let i = 0; i < 3; i++) { a.b[i] += ((i < T0 ? 1 : 0)-a.b[i])*(1-Math.exp(-dt*3)); const e = a.b[i]; if (e < .03) continue; const w = t*.6+i*2.2, x = [.55, -.05, -.62][i]+.10*Math.sin(w), z = [-.12, .42, .42][i]+.06*Math.cos(w*1.3), R = RY(TR(M, x, .31, z), Math.PI+.7*Math.sin(w)); for (let j = 0; j < 9; j++) R[j] *= e; V.boite(R, 0, .06, 0, .22, .24, .18, .07, 0xe3e8ed, F); V.boite(R, 0, .32, 0, .26, .20, .22, .08, 0xe3e8ed, F); V.boite(R, 0, .37, .105, .18, .09, .02, .01, 0x141d2a, F); for (const q of [-1, 1]) { V.boule(R, q*.045, .415, .115, .018, 0x6fe8ff, 1); V.membre(R, [q*.12, .24, 0], [q*.15, .16+.06*Math.sin(t*7+q+i), .14], .024, 0x8fa0b2); } }
    // solar panel, antenna and its lamp: green, red when it does not answer
    V.membre(M, [-1.18, .12, .2], [-1.45, .12, .2], .04, gris); V.boite(RX(TR(M, -1.78, .12, .2), .5), 0, 0, 0, .66, .03, 1.5, .01, C(0x274a86, 0x1d2b42), { mat: 11 });
    V.membre(M, [1.02, 1.2, -.86], [1.02, 1.85, -.86], .02, gris); const vert = on ? .5+.5*Math.sin(t*2+a.r) : o.etat === 'eteint' ? Math.max(0, Math.sin(t*1.6)) : .15; V.boule(M, 1.02, 1.88, -.86, .05, on ? 0x6cf09a : 0xff6a50, vert); halo(pt(M, 1.02, 1.88, -.86), a.g*.6, on ? 0x6cf09a : 0xff6a50, .6*vert);
  }

  function etiquettes(t) {
    for (const [id, d] of etiq) if (!nomme(id)) { d.remove(); etiq.delete(id); }
    for (const a of L) { let d = etiq.get(a.id); if (!d) { d = document.createElement('div'); d.className = 'eti petite annexe'; d.onclick = () => ouvre(a.id); plan.append(d); etiq.set(a.id, d); a.lE = 0; }
      if (metHTML(d, `<div class="in">${ech(a.o.nom)}<span>${ech(mots(a.o))}</span></div>`) || !a.lE) a.lE = d.offsetWidth; d.classList.toggle('vue', ouvert === a.id); const [x, y] = ecran(...a.p), h = `translate(${Math.round(x/ratio-a.lE/2)}px,${Math.round((y+a.g*cam.k*1.02)/ratio)}px)`; if (h !== a.h) d.style.transform = a.h = h; }
  }

  const module = {
    nom: 'annexes', combien: () => L.length, de: nomme,
    place, points: id => { const a = nomme(id), g = a.g*2.3; return [[-1, 0], [1, 0], [0, -1], [0, 1]].map(([x, y]) => a.p.map((v, i) => v+cam.R[i]*x*g+cam.U[i]*y*g*.8)); },
    sous(x, y) { if (reduit || module.panne) return null; for (const a of L) { const [X, Y] = ecran(...a.p); if (Math.hypot(x*ratio-X, (y*ratio-Y)*1.25) < a.g*cam.k*1.9) return a.id; } return null; },
    recu(avant, e, direct) {
      const O = e.ordinateurs.slice(0, MAX), memes = O.length === L.length && O.every((o, i) => L[i].o.nom === o.nom);
      if (!memes) L = O.map((o, i) => { const id = '@'+o.nom, a = nomme(id); return a || { id, o, p: [0, 0, 0], g: 1, r: i*2.1, k: o.etat === 'ouvert' ? 1 : 0, w: 0, b: [0, 0, 0], courses: [], v: { phase: 'quai', t: 0, vers: '' }, vus: null }; });
      L.forEach((a, i) => { a.o = O[i]; if (a.o.etat !== 'ouvert') return; const la = new Map(taches(a).map(t => [t.id, t.session])), vus = a.vus; a.vus = la; if (!vus || direct) { a.courses.length = 0; if (direct) { a.v.phase = 'quai'; a.b = [0, 1, 2].map(i => i < la.size ? 1 : 0); } return; }
        for (const [id, s] of la) if (!vus.has(id)) { course(a, s, false); if (nomDe(s)) raconte(T`${nomDe(s)} sends a job to ${a.o.nom}`); } for (const [id, s] of vus) if (!la.has(id)) { const c = a.courses.findIndex(c => c.vers === s && !c.retour); if (c >= 0) a.courses.splice(c, 1); else course(a, s, true); if (nomDe(s)) raconte(T`${a.o.nom} has finished a job of ${nomDe(s)}`); } });
      if (!memes && avant) { if (ouvert && ouvert[0] === '@' && !nomme(ouvert)) ferme(); if (!reduit) { placeRoutes(); recadre(true); } }
    },
    pas(dt) { for (const a of L) { if (a.but) for (let i = 0; i < 3; i++) a.p[i] += (a.but[i]-a.p[i])*(1-Math.exp(-dt*3)); vol(a, dt); } },
    dessine(t) { if (reduit) return; for (const a of L) { station(a, t, dtVu); navette(a, t); } etiquettes(t); },
    arret() { for (const d of etiq.values()) d.remove(); L = []; },
    fiche(id) {
      const a = nomme(id), o = a.o; let h = `<h2>${ech(o.nom)}</h2><div class="st c-${{ ouvert: taches(a).length ? 'calcul' : 'bon', eteint: 'alerte', pause: 'repos', inconnu: 'repos' }[o.etat]}">${{ ouvert: taches(a).length ? T('Computing for you') : T('Ready, nothing to do'), eteint: T('It does not answer'), pause: T('Not used'), inconnu: T('Calling it…') }[o.etat]}</div>`;
      h += `<div class="geste">${{ ouvert: T('Another of your computers: the sessions can send it their long computations.'), eteint: T('Off, asleep or out of reach. In the meantime, the computations run on this computer.'), pause: T('Switched off in the options: every computation runs on this computer.'), inconnu: T('The answer should come in a few seconds.') }[o.etat]}</div>`; if (o.etat === 'eteint' && o.pourquoi) h += `<div class="bloc"><p class="pale">${ech(o.pourquoi)}</p></div>`; if (o.etat !== 'ouvert') return h;
      const mes = (nom, v) => v === null ? '' : `<div class="mes c-${v >= 85 ? 'alerte' : v >= 55 ? 'or' : 'calcul'}"><p>${nom} <b>${pctA(v)}</b></p>${jauge({ fraction: v/100 })}</div>`; h += `<div class="bloc">${mes(T('Processor'), o.processeur)}${mes(T('Memory'), o.memoire)}<p class="pale">${T`Cores at work: ${o.pris} of the ${o.coeurs} lent`}</p></div>`;
      if (taches(a).length) h += `<h3>${T('What runs there')}</h3>`; for (const t of taches(a)) { const [e, w] = suivi(t); h += `<div class="bloc${e ? ' va' : ''} c-calcul"${e ? ` data-s="${ech(e.id)}"` : ''}><div class="ti">${ech(t.titre)}</div>${w && w.fraction !== null ? `<div class="gros"><b>${pct(w.fraction)}</b><span>${w.fin ? T`Estimated end: ${ech(w.fin)}` : ''}</span></div>${jauge(w)}` : ''}<p class="pale">${[e ? ech(e.nom) : '', t.depuis ? T`for ${ech(t.depuis)}` : ''].filter(Boolean).join(' · ')}</p></div>`; } return h;
    }
  };
  MODULES.push(module); return module;
})();
