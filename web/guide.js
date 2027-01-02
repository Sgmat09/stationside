// The guide of the animations, opened by the button "Animations": the list of everything that can happen in the station, what each scene stands for,
// and the scene itself, played beside it. The demonstration is the demo page (exemple.js) in a frame of its own: nothing there touches the real
// studio, which rests meanwhile. Read after studio.js.
//
// To add a scene: one line here: [title, what it stands for, switches of the demo, room shown ('*': the whole station)].
'use strict';
const GUIDE = (() => {
  const LISTE = [
    [T('The sessions'), [
      [T('A dev at the desk'), T('Each room is a session, and each dev is always the same one. Typing means the session is thinking, reading or writing.'), 'montre=rien', 'website'],
      [T('The little robots'), T('One robot for each agent started by the session. It comes in through the airlock, works in the room, then leaves when it is done.'), 'montre=agents', 'analysis'],
      [T('The blinking racks'), T('A calculation is running for this session. The more power it takes, the more racks light up.'), 'montre=rien', 'analysis'],
      [T('A “?” in front of your desk'), T('The session asked you a question: its dev comes to wait in front of your desk.'), 'montre=attend', '#bureau'],
      [T('The note left for the night'), T('At night, the dev who needs your answer does not stay standing: it leaves a note with the question and goes to bed. The note stays until you answer, or until the morning.'), 'montre=mot&regime=tranquille', '#bureau'],
      [T('“Thanks!” and back to work'), T('You answered: the dev goes back to the room and resumes work.'), 'montre=repond', '#bureau'],
      [T('An orange “!” on the racks'), T('A task is stalled: it should be moving forward, but nothing is computing any more.'), 'montre=rien', 'release'],
      [T('The lightning bolt and the golden cable'), T('The session taking the most resources right now. The label says which one and how much.'), 'montre=rien', 'analysis'],
      [T('The break at the cafeteria'), T('The session has nothing to do: its dev is idle.'), 'montre=rien', '#cafe'],
      [T('A bed in the crew quarters'), T('The session has been idle for quite a while (half an hour, by default): its dev leaves the cafeteria and goes to bed. At night, everyone who is idle sleeps here.'), 'montre=rien', '#equipage'],
      [T('The sleep pods'), T('Sessions with nothing new for a long time, at the far end of the crew quarters. Their dev wakes up as soon as they resume.'), 'montre=rien', '#eteintes']]],
    [T('The work of a session'), [
      [T('The forge'), T('The session is building: two arms put a small ship together, piece by piece, at the pace of the computation.'), 'genre=compile', 'website'],
      [T('The shooting range'), T('The session is running tests. A green target is a test that passed, a target that stays red is a test that failed.'), 'genre=essais', 'website'],
      [T('The star map'), T('The session runs a simulation: ships travel between the stars.'), 'genre=simule', 'website'],
      [T('The flight simulator'), T('The session tries out the program or the game itself.'), 'genre=jeu', 'website'],
      [T('The photo set'), T('The session is making or looking at images and videos.'), 'genre=images', 'website'],
      [T('The delivery shuttle'), T('The session is publishing its work online: the crate is loaded and the shuttle flies off into space.'), 'genre=envoi', 'website']]],
    [T('What happens'), [
      [T('Confetti and dancing'), T('A task of the session is done, and everything went well.'), 'evenement=fini', 'analysis'],
      [T('The fireworks'), T('A long task, an hour or more, is done: the whole station applauds.'), 'evenement=fini-grand', '*'],
      [T('The note on your lectern'), T('A session has finished: its dev leaves a note in its color in front of your desk. It stays there until you look at it.'), 'montre=note', '#bureau'],
      [T('A crate carried to the archives'), T('The result of a finished task is put away. Click the archives to read them again.'), 'montre=fini', '#archives'],
      [T('A smoking rack'), T('A task failed: a robot comes with the fire extinguisher.'), 'evenement=rate', 'analysis'],
      [T('The firefighters'), T('A long task failed: flashing lights, and a rescue team rushes in from the airlock.'), 'evenement=rate-grand', '*'],
      [T('A dev paying a visit'), T('A session sends a message to another one: its dev walks over to deliver it.'), 'montre=message&avance=7', 'analysis'],
      [T('The messenger drones'), T('A session writes to several others at once: a drone leaves for each of them.'), 'annonce=1&avance=10', '*']]],
    [T('The use of the PC'), [
      [T('The reactor and the dials'), T('Processor, graphics card and memory: the needles show the reading, the reactor and the fans follow the load.'), 'montre=rien', '#machines'],
      [T('The spinning platters'), T('One platter per disk: the harder the disk works, the faster it spins. Below it, the room left.'), 'montre=rien&regime=charge', '#machines'],
      [T('The packets of light'), T('The network: blue ones are what the PC receives, orange ones what it sends. The more there are, the higher the traffic.'), 'montre=rien&regime=charge', '#machines'],
      [T('The small station next door'), T('Another of your computers, linked in the settings: its shuttle fetches a computation above the room and brings the results back. Dark: it does not answer.'), 'montre=ordinateur&ordinateurs=1', '*'],
      [T('The crates up to the ceiling'), T('Memory is almost full: a mechanic holds up the stack. Fuller still, and the whole team joins in.'), 'evenement=memoire', '#machines'],
      [T('Time to relax'), T('The PC is quiet: table football, chess, naps, and the robots clean up or dance.'), 'regime=tranquille', '#cafe'],
      [T('The yellow alert'), T('The PC is busy. You choose the level that sets it off in the options.'), 'montre=rien&regime=charge', '*'],
      [T('The red alert'), T('The PC is almost flat out: steam, red light, and everyone runs to their station.'), 'montre=rien&regime=fond', '*'],
      [T('The night'), T('Nobody is working or in the cafeteria any more: the lights go down, everyone sleeps, a robot does its rounds.'), 'nuit=1', '*'],
      [T('The midnight snack'), T('Nothing to report, just for a smile: at night, a dev sometimes gets up for a snack. If the guard robot spots them, it chases them back to bed.'), 'montre=escapade&nuit=1', '*']]],
    [T('You'), [
      [T('At your desk'), T('You are at the computer.'), 'montre=rien', '#bureau'],
      [T('The “busy” sign'), T('You took the computer with the button “I’m using the computer” (an option, on Windows): computations slow down to leave you room.'), 'montre=reserve', '#bureau'],
      [T('Resting in your quarters'), T('You have not touched the mouse or the keyboard for a while: you go through the door behind your desk.'), 'absent=1', '#quartiers'],
      [T('The robot with the folder'), T('You are back: a robot sums up what happened while you were away.'), 'retour=1', '#bureau']]]];
  const TOUT = LISTE.flatMap(([, l]) => l), el = (quoi, o = {}, ...dedans) => { const e = Object.assign(document.createElement(quoi), o); e.append(...dedans); return e; };
  const boite = el('div', { id: 'guide', hidden: true }); boite.setAttribute('role', 'dialog'); boite.setAttribute('aria-label', T('Animations')); let cadre = null, boutons = [], titre, sens, vue, choisi = 0;
  function joue(i) { // a new demo page each time: the scene always starts from the beginning
    choisi = i; const [nom, quoi, bascules, ou] = TOUT[i]; titre.textContent = nom; sens.textContent = quoi; boutons.forEach((b, k) => b.setAttribute('aria-current', k === i)); boutons[i].scrollIntoView({ block: 'nearest' });
    for (const c of vue.querySelectorAll('iframe:not(.la)')) c.remove(); vue.classList.add('attend'); cadre = el('iframe', { src: `index.html?exemple=1&${bascules}&vitrine=${encodeURIComponent(ou)}`, title: nom }); cadre.tabIndex = -1; vue.append(cadre); const c = cadre; setTimeout(() => { if (c === cadre && !c.classList.contains('la')) montre(); }, 6000);   // the old one stays until the new one is drawn
  }
  const DERRIERE = () => document.querySelectorAll('header,#cadre,#plan,#gauche,#fiche,#coin,#options');
  const autre = d => joue((choisi+d+TOUT.length) % TOUT.length);
  function batis() {
    const bouton = (texte, fait, o = {}) => { const b = el('button', { type: 'button', textContent: texte, ...o }); b.onclick = fait; return b; };
    const liste = el('div', { id: 'guideliste' }, el('h2', { textContent: T('Animations') })); let n = 0;
    for (const [nom, scenes] of LISTE) { liste.append(el('h3', { textContent: nom })); for (const [t] of scenes) { const i = n++, b = bouton(t, () => joue(i)); boutons.push(b); liste.append(b); } }
    titre = el('h2'); sens = el('p'); vue = el('div', { id: 'guidevue' }); vue.dataset.attend = T('The scene is getting ready…');
    boite.append(liste, el('div', { id: 'guidescene' }, vue, el('div', { id: 'guidemots' }, el('div', {}, titre, sens), bouton(T('Previous'), () => autre(-1)), bouton(T('Replay'), () => joue(choisi)), bouton(T('Next'), () => autre(1)))), bouton('✕', () => bascule(false), { id: 'guideferme', title: T('Close') }));
    boite.lastChild.setAttribute('aria-label', T('Close')); document.body.append(boite);
  }
  function bascule(vers = !guideOuvert) {
    if (vers && (reduit || !etat || etat.enJeu) || vers === guideOuvert) return; if (vers && !boutons.length) batis(); guideOuvert = vers; boite.hidden = !vers; for (const e of DERRIERE()) e.inert = vers;   // neither mouse nor keyboard reach what is hidden behind
    if (vers) { if (ouvert) ferme(); montrePC(false); joue(choisi); boutons[choisi].focus(); } else { vue.replaceChildren(); cadre = null; aDessiner = 2; reveille(); $('banim').focus(); }
  }
  const montre = () => { for (const c of [...vue.querySelectorAll('iframe')]) if (c !== cadre) c.remove(); cadre.classList.add('la'); vue.classList.remove('attend'); };
  addEventListener('message', e => { if (cadre && e.source === cadre.contentWindow && e.data === 'studio pret') montre(); });
  // A full-screen program starts: the demonstration stops
  const module = { nom: 'guide', recu(avant, apres) { if (guideOuvert && apres.enJeu) bascule(false); }, bascule, joue, TOUT };
  $('banim').onclick = () => bascule(true);
  document.addEventListener('keydown', e => { if (!guideOuvert) return; if (e.key === 'Escape') { bascule(false); e.stopPropagation(); } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { autre(e.key === 'ArrowDown' ? 1 : -1); boutons[choisi].focus(); e.preventDefault(); } }, true);
  MODULES.push(module); return module;
})();
