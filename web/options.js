// The options panel. Each line of OPTIONS is one setting of settings.json (docs/SETTINGS.md); changes are saved by the engine at once.
// To add an option: the key in settings.example.json, in FROM_THE_PAGE (engine/config.py), and a line here.
'use strict';
const OPTIONS = (() => {
  const nameOf = c => { if (c === 'auto') return T('Same as the computer'); try { const n = new Intl.DisplayNames([c], { type: 'language' }).of(c); return n[0].toUpperCase()+n.slice(1); } catch { return c; } };
  const BROWSERS = { edge: 'Edge', chrome: 'Chrome', brave: 'Brave', chromium: 'Chromium', vivaldi: 'Vivaldi', opera: 'Opera', 'opera-gx': 'Opera GX' }, browserName = b => BROWSERS[b] || b;
  function browserChoices() {   // those of this computer, and the chosen one even when it has gone
    const found = CONTRACT.settings.browsers || [], mine = CONTRACT.settings.browser || 'auto'; return [['auto', found.length ? T`Automatic (${browserName(found[0])})` : T('Automatic')], ...found.map(b => [b, browserName(b)]), ...(mine === 'auto' || found.includes(mine) ? [] : [[mine, T`${browserName(mine)} (not found)`]])];
  }
  const list = () => [
    [T('Sound'), [
      { key: 'sound.on', kind: 'switch', label: T('Sound effects') },
      { key: 'sound.volume', kind: 'range', label: T('Volume'), min: 0, max: 1, step: .05, show: v => Math.round(v*100)+' %', needs: 'sound.on', test: 'finished' },
      { key: 'sound.alerts', kind: 'switch', label: T('Yellow and red alerts'), needs: 'sound.on', test: 'red' },
      { key: 'sound.waiting', kind: 'switch', label: T('A session waits for you'), needs: 'sound.on', test: 'waiting' },
      { key: 'sound.finished', kind: 'switch', label: T('A task is done or failed'), needs: 'sound.on', test: 'finished' },
      { key: 'sound.messages', kind: 'switch', label: T('Messages between sessions'), needs: 'sound.on', test: 'message' },
      { key: 'sound.arrivals', kind: 'switch', label: T('A session arrives or leaves'), needs: 'sound.on', test: 'arrives' },
      { key: 'sound.ambience', kind: 'switch', label: T('Hum of the station'), needs: 'sound.on' }]],
    [T('Alerts'), [
      { key: 'yellow_alert', kind: 'range', label: T('Yellow alert from'), min: 5, max: 100, step: 5, show: v => v+' %', help: T('Load of the processor or of the graphics card, over twenty seconds.') },
      { key: 'red_alert', kind: 'range', label: T('Red alert from'), min: 5, max: 100, step: 5, show: v => v+' %' }]],
    [T('Display'), [
      { key: 'language', kind: 'choice', label: T('Language'), choices: () => ['auto', ...(CONTRACT.settings.languages || ['en'])].map(c => [c, nameOf(c)]) },
      ...((CONTRACT.settings.browsers || []).length ? [{ key: 'browser', kind: 'choice', label: T('Browser'), choices: browserChoices, help: T('That of this window, from the next time the studio opens.') }] : []),
      { key: 'title', kind: 'text', label: T('Name of the studio') },
      { key: 'badge', kind: 'text', label: T('Small word before the name') },
      { key: 'max_rooms', kind: 'range', label: T('Rooms at most'), min: 1, max: 12, step: 1, show: v => v }]],
    [T('Engine room'), [
      { key: 'engine_room.processor', kind: 'switch', label: T('Processor') },
      { key: 'engine_room.graphics', kind: 'switch', label: T('Graphics card') },
      { key: 'engine_room.memory', kind: 'switch', label: T('Memory') },
      { key: 'engine_room.disks', kind: 'switch', label: T('Disks') },
      { key: 'engine_room.space', kind: 'switch', label: T('Room left on the disks'), needs: 'engine_room.disks' },
      { key: 'engine_room.network', kind: 'switch', label: T('Network'), help: T('The reactor always stays: it follows the load of the PC.') }]],
    [T('Delays'), [
      { key: 'sleep_after_hours', kind: 'number', label: T('A quiet session falls asleep after (hours)'), min: 1, max: 720 },
      { key: 'archive_days', kind: 'number', label: T('Finished tasks stay in the archives (days)'), min: 1, max: 90, help: T('Older ones are hidden, then erased after 90 days.') },
      { key: 'away_after_minutes', kind: 'number', label: T('You are away after (minutes)'), min: 1, max: 1440, help: T('Without touching the mouse or the keyboard.') },
      { key: 'night_after_minutes', kind: 'number', label: T('In bed after (minutes idle)'), min: 1, max: 1440, help: T('Night falls when nobody is working or in the cafeteria any more.') }]],
    [T('Sessions shown'), Object.keys(CONTRACT.settings.sources || {}).map(k => ({ key: 'sources.'+k, kind: 'switch', label: { reports: T('Reports from any AI'), claude_code: 'Claude Code' }[k] || k }))],
    ...(CONTRACT.settings.computers ? [[T('Your other computers'), [
      { key: 'use_computers', kind: 'switch', label: T('Send them computations'), help: T('Switched off: every computation runs on this computer.') }]]] : []),
    ...(CONTRACT.settings.can_reserve ? [[T('Computer'), [
      { key: 'reserve_computer', kind: 'switch', label: T('Button “I’m using the computer”'), help: T('While you use it, the programs started by the sessions are slowed down, then get their speed back. Nothing is stopped.') }]]] : [])];
  const get = key => key.split('.').reduce((o, k) => o && o[k], CONTRACT.settings), box = document.createElement('div'); let open = false, held = false, rows = [], sending = false, trying = 0;
  box.id = 'options'; box.hidden = true; box.setAttribute('role', 'dialog'); document.body.append(box);

  const el = (tag, o = {}, ...inside) => { const e = Object.assign(document.createElement(tag), o); e.append(...inside); return e; };
  const note = el('p', { className: 'wrong' }); note.setAttribute('role', 'alert'); const tell = t => { note.textContent = t; if (t) note.scrollIntoView({ block: 'center' }); };
  // A choice counts at once on screen, then goes to the engine: one request at a time, and only the last value of each setting
  function save(key, value) { CONTRACT.settings = CONTRACT.put(CONTRACT.settings, key, value); CONTRACT.pending.set(key, value); SOUND.apply(); tell(''); show(); refresh(); send(); }
  async function send() {
    if (sending) return; sending = true; let wrong = '', reload = false; const wait = CONTRACT.pending;
    while (wait.size) {
      const [key, value] = wait.entries().next().value, [a, b] = key.split('.'), error = await agir({ quoi: 'reglages', valeurs: { [a]: b ? { [b]: value } : value } }), again = wait.get(key) !== value;
      wait.delete(key); if (again) wait.set(key, get(key)); else if (error) wrong = error; else if (key === 'language') reload = true;   // changed again in the meantime: it leaves again, after the others
    }
    sending = false; if (reload) location.reload(); else if (wrong) { tell(wrong); if (!FICTIF) relire(); }   // the next reading brings back the value of the engine
  }
  const listen = name => { clearTimeout(trying); trying = setTimeout(() => SOUND.play(name, true), 250); };   // once, when the slider stops
  const named = v => !v || v === 'The studio' ? T('The studio') : v;   // the default name is translated
  function line(o) {
    const row = el('div', { className: 'opt' }), name = 'opt-'+o.key; row.append(el('label', { htmlFor: name, textContent: o.label })); let i, said = () => {}, b = null; const shown = v => o.key === 'title' ? named(v) : v ?? '';
    if (o.kind === 'switch') { i = el('input', { type: 'checkbox' }); i.onchange = () => { save(o.key, i.checked); if (o.key === 'sound.on' && i.checked) listen('finished'); }; }
    else if (o.kind === 'choice') { i = el('select'); i.onchange = () => save(o.key, i.value); }
    else if (o.kind === 'range') { const out = el('output'); i = el('input', { type: 'range', min: o.min, max: o.max, step: o.step }); said = v => { out.textContent = o.show(v); }; i.oninput = () => said(+i.value); i.onchange = () => { save(o.key, +i.value); if (o.key === 'sound.volume') listen('finished'); }; row.append(out); }
    else if (o.kind === 'number') { i = el('input', { type: 'number', min: o.min, max: o.max }); i.onchange = () => { const n = Math.round(+i.value); if (i.value && n >= o.min && n <= o.max) { i.value = n; save(o.key, n); } else { i.value = get(o.key); tell(T`“${o.label}”: between ${o.min} and ${o.max}`); } }; }
    else { i = el('input', { type: 'text', maxLength: 40 }); i.onchange = () => { const w = i.value.trim(); save(o.key, o.key === 'title' && (!w || w === T('The studio')) ? 'The studio' : w); i.value = shown(get(o.key)); }; }
    i.id = name; i.addEventListener('blur', () => setTimeout(refresh)); if (o.test && o.kind === 'switch') { b = el('button', { type: 'button', className: 'try', title: T('Listen'), textContent: '♪' }); b.setAttribute('aria-label', T('Listen')+' : '+o.label); b.onclick = () => SOUND.play(o.test, true); row.append(b); }
    row.append(i); rows.push(() => {   // brings the line up to date without rebuilding it, and never under the hand of the human
      const v = get(o.key), off = !!o.needs && !get(o.needs); row.classList.toggle('off', off); i.disabled = off; if (b) b.disabled = off;
      if (o.kind === 'choice' && document.activeElement !== i) { const all = o.choices(), s = JSON.stringify(all); if (i.dataset.choices !== s) { i.dataset.choices = s; i.replaceChildren(...all.map(([c, t]) => el('option', { value: c, textContent: t }))); } }   // those of this computer only come with the first reading
      if (o.kind === 'switch') i.checked = !!v; else if (!(o.kind === 'range' ? held : document.activeElement === i)) { i.value = shown(v); said(v); }
    });
    return o.help ? [row, el('small', { textContent: o.help })] : [row];
  }
  const refresh = () => { if (open) for (const r of rows) r(); };
  function build() {
    rows = []; const close = el('button', { type: 'button', id: 'optclose', textContent: '✕', title: T('Close') }); close.setAttribute('aria-label', T('Close')); close.onclick = () => toggle(false);
    const folder = el('button', { type: 'button', textContent: T('Open the folder of the reports') }); folder.onclick = async () => dire(await agir({ quoi: 'dossier' }));
    box.replaceChildren(close, el('h2', { textContent: T('Options') }), note, ...list().filter(([, l]) => l.length).flatMap(([t, l]) => [el('h3', { textContent: t }), ...l.flatMap(line)]), el('h3', { textContent: T('Going further') }), el('p', { className: 'pale', textContent: T('Everything can be changed: ask your AI to read AGENTS.md, in the folder of the studio.') }), folder);
  }
  function toggle(to = !open) { open = to; box.hidden = !open; $('bopt').setAttribute('aria-expanded', open); if (open) { note.textContent = ''; build(); refresh(); box.scrollTop = 0; $('optclose').focus(); } else $('bopt').focus(); }
  function show() { // the settings that the page itself uses
    const s = CONTRACT.settings, title = s.title && s.title !== 'The studio' ? s.title : T('The studio'); $('titre').textContent = title; $('insigne').textContent = s.badge || ''; document.title = title; document.documentElement.lang = LANG.code;
    $('bred').hidden = etat ? etat.reductible === false : false; document.querySelector('.boitepc').hidden = !(s.reserve_computer && s.can_reserve); $('etatpc').hidden = !s.reserve_computer;
  }
  box.addEventListener('pointerdown', () => { held = true; }); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { setTimeout(() => { held = false; refresh(); }); });   // after the 'change' of the slider
  $('bopt').onclick = () => toggle(); document.addEventListener('keydown', e => { if (e.key === 'Escape' && open) { toggle(false); e.stopPropagation(); } }, true);
  document.addEventListener('pointerdown', e => { if (open && !e.target.closest('#options,#bopt')) toggle(false); });
  const module = { nom: 'options', recu() { show(); refresh(); }, toggle }; MODULES.push(module); return module;
})();
