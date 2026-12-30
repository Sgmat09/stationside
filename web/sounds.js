// Sound effects, off until turned on in the options. Everything is made of pure notes, computed here: no file, and no noise generator (no hiss).
// To change a sound: SOUNDS below. To add one: a line in SOUNDS, then play('name') where it happens (see recu).
'use strict';
const SOUND = (() => {
  // A note: at (s), f (Hz), to (Hz it slides to), long (s), loud (0 to 1), wave, soft (low-pass, Hz), rise (s)
  const n = (at, f, long, loud = .5, o = {}) => ({ at, f, long, loud, wave: 'sine', rise: .008, ...o });
  const bell = (at, f, loud = .5, long = .9) => [n(at, f, long, loud), n(at, f*2.01, long*.55, loud*.28), n(at, f*3.02, long*.3, loud*.10)];
  const SOUNDS = {
    red:      { group: 'alerts', every: 60, notes: [0, .85, 1.7].flatMap(t => [n(t, 330, .62, .42, { to: 620, wave: 'sawtooth', soft: 1500, rise: .05 }), n(t, 165, .62, .30, { to: 310, wave: 'triangle', rise: .05 })]) },
    yellow:   { group: 'alerts', every: 60, notes: [...bell(0, 587, .40), ...bell(.24, 440, .40, 1.2)] },
    calm:     { group: 'alerts', every: 60, notes: [...bell(0, 523, .30), ...bell(.20, 392, .30), ...bell(.40, 262, .34, 1.6)] },
    waiting:  { group: 'waiting', every: 4, notes: [...bell(0, 659, .46, .8), ...bell(.26, 523, .46, 1.3)] },
    finished: { group: 'finished', every: 2, notes: [523, 659, 784, 1047].flatMap((f, i) => bell(i*.10, f, .32, i === 3 ? 1.2 : .5)) },
    failed:   { group: 'finished', every: 2, notes: [392, 370, 311].flatMap((f, i) => [n(i*.19, f, i === 2 ? .8 : .24, .34, { wave: 'triangle', soft: 1400, rise: .02 })]) },
    message:  { group: 'messages', every: 1.2, notes: [n(0, 880, .09, .24, { to: 1320 }), n(.11, 1175, .13, .24, { to: 1568 })] },
    arrives:  { group: 'arrivals', every: 3, notes: [n(0, 82, .50, .42, { to: 147, wave: 'triangle', soft: 700, rise: .10 }), n(.42, 494, .16, .20), n(.54, 740, .30, .20)] },
    leaves:   { group: 'arrivals', every: 3, notes: [n(0, 740, .16, .18), n(.12, 494, .22, .18), n(.26, 147, .55, .40, { to: 73, wave: 'triangle', soft: 700, rise: .08 })] } };
  const EVEN_HIDDEN = ['alerts', 'waiting', 'finished'];   // heard even when the window is behind another one
  const options = () => VITRINE ? {} : CONTRACT.settings.sound || {}   /* the guide of the animations is silent */, last = {}; let ctx = null, out = null, hum = null, rest = 0, ran = false;

  function schedule(c, to, sound, at) { // also used with an OfflineAudioContext by the tests
    for (const s of sound.notes) {
      const o = c.createOscillator(), g = c.createGain(), t = at+s.at, end = t+s.long; o.type = s.wave; o.frequency.setValueAtTime(s.f, t); if (s.to) o.frequency.exponentialRampToValueAtTime(s.to, end);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(s.loud*.5, t+s.rise); g.gain.setTargetAtTime(0, s.to ? t+s.long*.72 : t+s.rise, s.to ? s.long*.08 : s.long*.24); g.gain.linearRampToValueAtTime(0, end+.15);
      if (s.soft) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = s.soft; o.connect(f).connect(g); } else o.connect(g);
      g.connect(to); o.start(t); o.stop(end+.2);
    }
  }
  function ready() {
    if (!ctx) { ctx = new AudioContext(); const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -10; limit.ratio.value = 8; out = ctx.createGain(); out.gain.value = volume(); out.connect(limit).connect(ctx.destination); }
    out.gain.setTargetAtTime(volume(), ctx.currentTime, .05); clearTimeout(rest); if (!hum) rest = setTimeout(() => { if (!hum) ctx.suspend().catch(() => {}); }, 6000);   // nothing to say: the sound card is given back, so that the computer can go to sleep
    const go = ctx.state === 'running' ? Promise.resolve() : ctx.resume(); go.then(() => { ran = true; }, () => {}); return go;
  }
  const volume = () => { const v = +options().volume; return v >= 0 && v <= 1 ? v*v*1.4 : .35; };   // squared: the slider follows the ear
  function play(name, force) {
    const s = SOUNDS[name], o = options(), now = performance.now()/1000; if (!s || !force && (!o.on || o[s.group] === false || etat && etat.enJeu || document.hidden && !EVEN_HIDDEN.includes(s.group))) return false;
    if (!force && now-(last[name] ?? -1e9) < s.every) return false;
    last[name] = now; ready().then(() => { if (performance.now()/1000-now < 2) schedule(ctx, out, s, ctx.currentTime+.03); }, () => {}); return true;   // a browser waits for a first click: what happened before it stays silent
  }
  // The background: a low hum of three notes that breathes, a little higher when the computer works hard
  function ambience(want) {
    if (want && !hum) { ready().catch(() => {}); clearTimeout(rest); const g = ctx.createGain(), beat = ctx.createOscillator(), depth = ctx.createGain(); g.gain.value = 0; beat.frequency.value = .09; depth.gain.value = .012; beat.connect(depth).connect(g.gain); beat.start();
      const notes = [[55, .5], [82.6, .32], [110.4, .16]].map(([f, k]) => { const o = ctx.createOscillator(), a = ctx.createGain(); o.frequency.value = f; a.gain.value = k; o.connect(a).connect(g); o.start(); return o; }); g.connect(out); g.gain.setTargetAtTime(.055, ctx.currentTime, 1.5); hum = { g, beat, notes }; }
    else if (!want && hum) { const h = hum; hum = null; h.g.gain.setTargetAtTime(0, ctx.currentTime, .4); for (const o of [h.beat, ...h.notes]) o.stop(ctx.currentTime+2.5); ready().catch(() => {}); }
    if (hum) hum.notes.forEach((o, i) => o.detune.setTargetAtTime(PC.charge*180+PC.fond*170+i, ctx.currentTime, 1.5));
  }

  const RANK = { tranquille: 0, normal: 0, charge: 1, fond: 2 }; let seen = null, level = 0, low = 0, wait = 0, away = false, heard = false;   // heard: the alert of the moment made its sound
  const module = { nom: 'sounds', SOUNDS, schedule, play, hush() { ambience(false); },   // the studio stands still: a game has started, or there is no news
    recu(before, s) {
      const now = { states: new Map(s.sessions.filter(e => !e.sansDev).map(e => [e.id, e.etat])), asleep: new Set(s.eteintes.map(e => e.id)), done: new Set(s.finis.map(f => f.id)), messages: new Set(s.messages.map(m => m.id)) };
      const l = RANK[s.pc.regime] || 0, rises = seen && l > level; if (!seen || rises) level = l; if (s.enJeu) ambience(false);
      if (seen) {
        const done = s.finis.filter(f => !seen.done.has(f.id) && !ancien(f, s)), happened = [   // one sound per reading: the first that can be heard
          rises && (l === 2 ? 'red' : 'yellow'),
          s.sessions.some(e => !e.sansDev && e.etat === 'attend' && seen.states.get(e.id) !== 'attend') && 'waiting', done.length && (done.some(f => !f.bon) ? 'failed' : 'finished')];
        if (!away) happened.push(s.messages.some(m => !seen.messages.has(m.id)) && 'message', [...now.states.keys()].some(i => !seen.states.has(i) && !seen.asleep.has(i)) && 'arrives', [...seen.states.keys()].some(i => !now.states.has(i) && !now.asleep.has(i)) && 'leaves');
        const played = happened.find(n => n && play(n)); if (played === 'red' || played === 'yellow') heard = true;
      }
      away = document.hidden || s.enJeu;   // the first reading after coming back may tell half a minute at once
      seen = now; if (l === level) low = 0; else if (document.hidden || s.enJeu) level = l; if (!level) heard = false;
    },
    pas(dt) { // the alert ends after ten quieter seconds, like the light (alerte.js)
      const l = RANK[etat.pc.regime] || 0; if (l < level && (low += dt) > 10) { level = l; low = 0; if (!l) { if (heard) play('calm'); heard = false; } }
      if ((wait -= dt) < 0) { wait = 1; const o = options(); ambience(!!(o.on && o.ambience && !etat.enJeu && !document.hidden)); }
    },
    apply() { if (ctx && ctx.state === 'running') ready(); if (!options().on) ambience(false); }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) ambience(false); });
  document.addEventListener('pointerdown', () => { if (options().on && (!ran || hum && ctx.state !== 'running')) ready().catch(() => {}); });   // browsers allow sound only after a first click
  MODULES.push(module); return module;
})();
