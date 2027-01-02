// The little stories of the station: at night, one of them gets up and sneaks to the cafeteria; if the guard robot spots them, it
// chases them back to bed, scolding all the way. And some life: people greet each other, the cat visits those on a break, sleepers talk.
// Light on purpose: only characters already there, one story at a time, nothing while the human uses the computer nor in the small view. Read before studio.js.
'use strict';

const VIE = (() => {
  const DEMO = typeof location === 'object' && /[?&]montre=escapade\b/.test(location.search), COURT = 2.75, CHASSE = 2.45;   // the one who flees is always a little faster than the robot
  const E = { p: null, scene: null, garde: null, phase: '', but: null, pause: 3, devant: false, vu: 0 }, hasard = (a, b) => a+Math.random()*(b-a), un = L => L[Math.floor(Math.random()*L.length)];
  let reveur = 30, salut = 0, caresse = 60; const saluts = [];
  const nuit = () => etat.pc.nuit, rouge = () => !ALERTE.panne && (ALERTE.niveau === 2 || etat.pc.regime === 'fond'), loin = (a, b) => Math.hypot(a.x-b.x, a.z-b.z);
  const face = (p, q) => Math.atan2(q.x-p.x, q.z-p.z);

  // ── The midnight snack ──
  function long(p, q) { const ch = chemin(p.x, p.z, q.x, q.z); let l = 0; for (let i = 1; i < ch.length; i++) l += Math.hypot(ch[i][0]-ch[i-1][0], ch[i][1]-ch[i-1][1]); return l; }
  function enTete(p) { // closer to bed than the robot, and nobody in the way? otherwise the way is cut. Three times a second is enough: a path costs time
    if (temps-E.vu > .33 || temps < E.vu) { E.vu = temps; const g = E.garde, q = place(p, 'lits'), l = { x: q.ax, z: q.az }; E.devant = !g || long(p, l) < long(g, l)-.3 && !barre(p, l, g); } return E.devant;
  }
  function barre(p, l, g) { // is the robot on the first five metres of the path?
    const ch = chemin(p.x, p.z, l.x, l.z), d0 = Math.min(.95, loin(p, g)-.08); let s = 0; for (let i = 1; i < ch.length && s < 5; i++) { const [x0, z0] = ch[i-1], [x1, z1] = ch[i], d = Math.hypot(x1-x0, z1-z0), n = Math.ceil(d/.3); for (let k = 1; k <= n && s+d*k/n < 5; k++) if (Math.hypot(mel(x0, x1, k/n)-g.x, mel(z0, z1, k/n)-g.z) < d0) return true; s += d; } return false;
  }
  function cachette(p) { // the way is cut: the corner of the cafeteria farthest from the robot, without running past it
    const c = salle('#cafe'), g = E.garde, L = [c.comptoir, { x: c.passage.x, z: c.passage.z+.5 }, ...c.places.map(s => ({ x: s.ax, z: s.az }))]; let b = -1e9, r = L[0];
    for (const q of L) { if (!libre(q.x, q.z)) continue; let v = Math.min(4.5, loin(q, g))-.15*loin(q, p); for (const k of [.25, .5, .75]) v -= 2.5*Math.max(0, 1.3-Math.hypot(mel(p.x, q.x, k)-g.x, mel(p.z, q.z, k)-g.z)); if (v > b) { b = v; r = q; } } return r;
  }
  function* sortie(p) {
    const tant = () => E.p === p && nuit() && !p.part && !p.courses.length && !rouge() && veut(p) === 'lits', calme = () => tant() && E.phase !== 'vu', c = salle('#cafe').comptoir;
    p.lieu = 'route'; yield* lever(p); p.mode = 'debout'; if (!tant()) return; bulle(p, T('A little hungry…'), '', 2.4); p.geste = 'furtif'; let la = yield* aller(p, c.x+.55, c.z, { v: .95, tant: calme });
    if (la) { yield* tourner(p, Math.PI); p.geste = null; p.mode = 'cafe'; yield* attendre(p, 1.6, calme); p.mode = 'debout'; if (calme()) { p.encas = 1+Math.floor(p.al()*3); if (E.garde === null && (DEMO || p.al() < .6)) { bulle(p, T('Clink!'), 'caisse rate', 1.3); E.phase = 'bruit'; E.garde = persos.find(q => q.role === 'ronde' && q.outil === 'lampe' && q.vue) || null; } }
      yield* attendre(p, 1.4, calme); if (calme()) { bulle(p, T('Yum…'), 'ok', 1.8); p.geste = 'grignote'; yield* attendre(p, 5, calme); } }
    const q = place(p, 'lits'); if (calme()) { p.geste = 'grignote'; yield* aller(p, q.ax, q.az+.55, { v: 1.05, tant: calme }); }
    if (tant() && E.phase === 'vu') yield* fuit(p, q, tant);
    if (!p.couchette) { p.geste = null; p.y = 0; }   // chased, they are already in bed: do not put them back on the floor
  }
  function* fuit(p, q, tant) {
    p.geste = 'detale'; bulle(p, T('Oops!'), 'caisse rate', 1.3); for (let t = 0; t < .45; t += p.dt) { p.y = .22*Math.sin(Math.PI*Math.min(1, t/.4)); yield; } p.y = 0;
    for (let t = temps; tant() && !enTete(p) && temps-t < 14;) { const o = E.but = cachette(p), d = temps; if (loin(o, p) < .3) { yield* attendre(p, .2, () => tant() && !enTete(p)); continue; } yield* aller(p, o.x, o.z, { v: COURT, tant: () => tant() && !enTete(p) && (temps-d < 1.2 || loin(E.garde, o) > 1.6) }); }
    if (!tant() || !(yield* aller(p, q.ax, q.az, { v: COURT, tant }))) return; E.phase = 'lit'; p.geste = null; p.presse = true; if (yield* EQUIPAGE.monte(p, q, tant)) { p.lieu = 'lits'; bulle(p, T('I’m asleep! I’m asleep!'), '', 2.2); } p.presse = false;
  }

  // ── The guard robot ── (its round, in ambiances.js, asks at every step whether it is needed: pour, then garde)
  function voit(g, p) { // right ahead, with no wall nor closed door between them
    const d = loin(g, p); if (d > 11 || p.couche > .2 || d > 1.6 && Math.abs(angle(g.r+(g.balaye || 0)*1.25, face(g, p))) > .8) return false; return eclaire(paroisPres(g.x, g.z, d+.4), g.x, g.z)(p.x, p.z);
  }
  const pour = g => E.garde === g && !!E.p;
  function* garde(g, tant) {
    const p = E.p, oui = () => tant() && E.p === p && E.garde === g; g.balaye = 0;
    if (E.phase === 'bruit') { // it heard something: it goes and looks, and comes back empty-handed if nobody is left
      const c = salle('#cafe').passage, va = () => oui() && E.phase === 'bruit'; bulle(g, T('Hm? Who’s there?'), 'ok', 2); yield* attendre(g, .7, va); yield* aller(g, c.x, c.z+.3, { v: 1.7, tant: va }); for (let t = 0; t < 2.6 && va(); t += g.dt) { g.balaye = .8*Math.sin(t*2.4); yield; } g.balaye = 0;
      if (va()) { bulle(g, T('Odd…'), 'ok', 1.8); yield* attendre(g, 1, va); if (va()) { E.garde = null; E.phase = ''; } } if (!oui() || E.phase !== 'vu') return; }
    yield* tourner(g, face(g, p), 12); g.geste = 'gronde'; bulle(g, T('Hey! You, over there!'), 'caisse rate', 1.7); yield* attendre(g, .55, oui); let cri = temps+1.9;
    const gronde = () => { if (temps > cri) { cri = temps+hasard(2.2, 3.4); bulle(g, un([T('Come back here!'), T('Back to bed, right now!'), T('It’s bedtime!'), T('Put that plate down!')]), 'caisse rate', 1.9); } return oui(); };
    const fin = () => { const s = salle('#equipage').passage; return { x: s.x, z: s.z }; };
    while (gronde()) { const devant = E.devant || E.phase === 'lit', o = devant ? fin() : E.but || p, d = temps, du = E.but; if (loin(g, o) < .5) { if (devant) break; yield; continue; }
      yield* aller(g, o.x, o.z, { v: CHASSE, tant: () => gronde() && (devant || !E.devant && E.phase !== 'lit' && (E.but === du || temps-d < .5)) }); if (devant && loin(g, o) < .6) break; }
    for (let t = 0; t < 6 && oui() && p.scene; t += g.dt) { g.r += borne(angle(g.r, face(g, p)), -5*g.dt, 5*g.dt); yield; }   // while they climb
    if (oui()) { bulle(g, T('And don’t let me catch you again!'), 'caisse rate', 2.6); const L = [...EQUIPAGE.dormeurs].filter(q => q !== p && q.couchette && !q.bulle); yield* attendre(g, 1.5, oui); if (L.length && oui()) bulle(un(L), T('Shh!'), '', 1.6); yield* attendre(g, 1.5, oui); }
    if (E.garde === g) fini();
  }
  function fini() { if (E.p) { E.p.encas = 0; E.p.presse = false; } E.p = E.scene = E.garde = E.but = null; E.phase = ''; E.devant = false; E.vu = 0; E.pause = DEMO ? 5 : hasard(150, 330); }
  function pasEscapade(dt) {
    const p = E.p; if (p) { if (!nuit() || p.fini || p.part || !persos.includes(p)) return fini(); if (p.scene !== E.scene) { p.encas = 0; if (!E.garde || E.phase !== 'lit') fini(); return; }   // back safely, or called by a message
      if (E.phase !== 'vu' && E.phase !== 'lit' && (E.oeil = (E.oeil || 0)-dt) < 0) { E.oeil = .2; const g = persos.find(q => q.role === 'ronde' && q.outil === 'lampe' && q.vue); if (g && p.lieu === 'route' && !p.couchette && voit(g, p)) { E.garde = g; E.phase = 'vu'; E.vu = -9; E.but = null; } } return; }
    if (!nuit() || rouge()) { E.pause = Math.max(E.pause, DEMO ? 1 : 40); return; } if ((E.pause -= dt) > 0) return; E.pause = 3;
    const L = Object.values(devs).filter(q => q.lieu === 'lits' && q.couchette && q.couche > .98 && !q.scene && !q.part && !q.courses.length && !(q.ecoute > 0) && EQUIPAGE.dormeurs.has(q)); if (!L.length || !persos.some(q => q.role === 'ronde')) return;
    const q = un(L); E.phase = ''; E.garde = null; if (confie(q, sortie(q))) { E.p = q; E.scene = q.scene; }
  }

  // ── Some life ──
  function pasSaluts(dt) { // two who cross greet each other, once a minute each at most
    if ((salut -= dt) > 0) return; salut = .4; if (nuit() || rouge()) return;
    const L = [...Object.values(devs), ...Object.values(robots)].filter(p => p.vue && p.v > .5 && !p.scene && !p.geste && !p.porte && !p.bulle && temps > (p.poli || 0));
    for (let i = 0; i < L.length; i++) for (let j = i+1; j < L.length; j++) { const a = L[i], b = L[j]; if (a.poli > temps || b.poli > temps || loin(a, b) > 2.3 || a.genre === 'robot' && b.genre === 'robot' || Math.abs(angle(a.r, b.r)) < 1.7) continue; for (const p of [a, b]) { p.poli = temps+60; p.geste = p.genre === 'robot' ? 'leve' : 'salue'; saluts.push(p); p.fin = temps+1.1; } bulle(a, T('Hi!'), 'ok', 1.3); bulle(b, T('How’s it going?'), 'ok', 1.5); }
  }
  function* chat(a, p) { // the vacuum cat comes to rub against someone on a break
    const tant = () => !nuit() && !rouge() && !p.part && p.vue && p.lieu === 'cafe' && !p.v, q = aCote(p, a); if (q && (yield* aller(a, q.x, q.z, { v: .9, tant }))) { yield* tourner(a, face(a, p), 5); bulle(a, T('Meow?'), 'ok', 1.6); yield* attendre(a, 2, tant); if (tant()) { bulle(p, T('Oh, hello you!'), 'ok', 1.8); yield* attendre(a, 1.6, tant); } if (tant()) { bulle(a, T('Purr… purr…'), '', 3.4); for (let t = 0; t < 4 && tant(); t += a.dt) { a.r += .5*Math.cos(t*3)*a.dt; yield; } } }
    yield* aller(a, salle('#cafe').passage.x, PLAN.zc, { v: .8 });
  }
  function pasVie(dt) {
    pasSaluts(dt); if (nuit()) { if ((reveur -= dt) < 0) { reveur = hasard(50, 110); const L = [...EQUIPAGE.dormeurs].filter(p => p.couchette && !p.bulle && p.lieu === 'lits' && !p.scene); if (L.length && !E.p) bulle(un(L), un([T('…five more minutes…'), T('…just one more test…'), T('…it worked yesterday…'), T('…who turned off the reactor?…'), T('…a semicolon…')]), '', 3.2); } return; }
    if (rouge() || !aspi || aspi.scene || !aspi.vue || (caresse -= dt) > 0) return; caresse = hasard(120, 240); const L = Object.values(devs).filter(p => p.lieu === 'cafe' && p.siege && p.assis === 1 && !p.scene && !p.v); if (L.length) confie(aspi, chat(aspi, un(L)));
  }

  MODULES.push({
    nom: 'vie',
    batis() { for (const p of persos) p.encas = 0; saluts.length = 0; fini(); E.pause = DEMO ? 2 : 60; },
    recu(avant, apres, direct) { if (direct) { fini(); E.pause = DEMO ? 2 : 60; } },
    pas(dt) { for (let i = saluts.length-1; i >= 0; i--) if (temps > saluts[i].fin) { if (saluts[i].geste === 'salue' || saluts[i].genre === 'robot' && saluts[i].geste === 'leve') saluts[i].geste = null; saluts.splice(i, 1); }
      if (pcPris && !E.p || reduit && !E.p) return; pasEscapade(dt); pasVie(dt); },
    dessine() { // what they took: a biscuit, a doughnut or a slice of pie
      const p = E.p; if (!p || !p.encas || !p.vue || !p.mainD || p.couche > .9) return; const d = p.mainD; let M = RY(TR(ID, p.x+p.ox+p.ex, p.y, p.z+p.oz+p.ez), p.r); for (let i = 0; i < 9; i++) M[i] *= p.echelle; if (p.couche) M = RX(M, -Math.PI/2*p.couche); const m = RX(TR(M, d[0]+.03, d[1]+.07, d[2]+.07), .9);   // the snack follows the body as it lies down, then goes under the blanket
      if (p.encas === 1) { V.cyl(m, 0, 0, 0, .095, .03, .01, 0xd9a05a); for (let i = 0; i < 5; i++) V.boule(m, .055*Math.cos(i*1.3), .032, .055*Math.sin(i*1.3), .014, 0x4a2c1a); } else if (p.encas === 2) { V.cyl(m, 0, 0, 0, .10, .05, .022, 0xe2a860); V.cyl(m, 0, .035, 0, .092, .022, .01, 0xf08ab0); V.cyl(m, 0, .05, 0, .034, .012, .004, 0x8a5a34); } else { V.boite(m, 0, 0, 0, .15, .045, .17, .015, 0xd9a05a); V.boite(m, 0, .04, 0, .13, .025, .14, .01, 0xd9574e); }
    }
  });
  return { pour, garde, etat: E };
})();
