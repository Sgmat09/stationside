// The border between the protocol (docs/PROTOCOL.md, English names) and the page (French names inside). Nothing else translates field names.
'use strict';
const CONTRACT = (() => {
  const STATES = { working: 'travail', running: 'calcul', waiting: 'attend', idle: 'repos' }, COLORS = { good: 'bon', waiting: 'attente', alert: 'alerte' };
  const KINDS = { build: 'compile', tests: 'essais', simulation: 'simule', game: 'jeu', images: 'images', push: 'envoi' }, PLACES = { on: 'ouvert', off: 'eteint', paused: 'pause', unknown: 'inconnu' }, LEVELS = { calm: 'tranquille', normal: 'normal', busy: 'charge', full: 'fond' };
  const put = (s, key, v) => { const [a, b] = key.split('.'); return { ...s, [a]: b ? { ...s[a], [b]: v } : v }; }, pending = new Map();   // 'sound.volume' → value chosen in the options and not saved yet: no reading undoes it
  const list = v => Array.isArray(v) ? v : [], obj = v => v && typeof v === 'object' ? v : {};
  const task = t => ({ nom: t.name, titre: t.title, detail: t.detail, fraction: t.progress, fin: t.end, calculee: t.estimated, annoncee: t.announced, depasse: t.late, coeurs: t.cores, ailleurs: t.on,
    mesure: t.measure, pourquoi: t.why, couleur: COLORS[t.color] || 'bon', etapes: list(t.steps), journal: list(t.log) });
  const room = r => ({ id: r.id, nom: r.name, etat: STATES[r.state] || 'repos', genre: KINDS[r.kind] || '', depuis: r.since, pose: r.idle_since, geste: r.activity, question: r.question, sansDev: !!r.no_dev,
    prend: r.uses ? { processeur: r.uses.cpu, carte: r.uses.gpu, memoire: r.uses.memory } : null,
    agents: list(r.agents).map(a => ({ id: a.id, nom: a.name, geste: a.activity })), travaux: list(r.tasks).map(task) });
  return {
    put, pending,
    settings: { language: 'auto', title: 'The studio', badge: '', yellow_alert: 55, red_alert: 85, max_rooms: 12, sleep_after_hours: 24, archive_days: 14, night_after_minutes: 20, away_after_minutes: 10,
      sources: { reports: true, claude_code: true }, sound: { on: false, volume: .5, alerts: true, waiting: true, finished: true, messages: true, arrivals: true, ambience: false },
      engine_room: { processor: true, graphics: true, memory: true, disks: true, space: true, network: true }, reserve_computer: true, can_reserve: true, use_computers: true, computers: 0, browser: 'auto', browsers: ['edge', 'chrome'] },   // until the engine gives them; the page opened as a file keeps these
    read(s) {
      const p = obj(s.pc), b = p.back; CONTRACT.settings = obj(s.settings); for (const [k, v] of pending) CONTRACT.settings = put(CONTRACT.settings, k, v);
      return { version: s.version, mode: s.mode === 'compact' ? 'reduit' : 'grand', reductible: s.can_compact !== false, maintenant: s.now, heure: s.clock, enJeu: !!s.playing, caches: s.hidden, avis: s.notice,
        pc: { reserve: !!p.reserved, jusqua: p.until, ralentis: p.slowed, prochain: p.next, processeur: p.cpu, carte: p.gpu, memoire: p.memory, disques: list(p.disks).map(d => ({ nom: d.name, part: d.load, libre: d.free, total: d.total })),
          reseau: p.network ? { recu: p.network.received, envoye: p.network.sent } : null, gourmande: p.heaviest || null, regime: LEVELS[p.level] || 'normal', nuit: !!p.night, present: p.present !== false,
          retour: b ? { id: b.id, absence: b.absence, finis: b.done, rates: b.failed, attendent: b.waiting } : null, moments: list(p.schedule).map(m => ({ id: m.id, texte: m.text })) },
        sessions: list(s.rooms).map(room), eteintes: list(s.sleeping).map(r => ({ id: r.id, nom: r.name, depuis: r.since })),
        finis: list(s.done).map(f => ({ id: f.id, quand: f.when, date: f.date, duree: f.duration, session: f.room, sessionNom: f.room_name, titre: f.title, resultat: f.result, bon: f.ok })),
        ordinateurs: list(s.computers).map(c => ({ nom: c.name, etat: PLACES[c.state] || 'inconnu', processeur: c.cpu, memoire: c.memory, coeurs: c.cores, pris: c.used, pourquoi: c.why,
          taches: list(c.jobs).map(j => ({ id: j.id, titre: j.title, session: j.room, coeurs: j.cores, depuis: j.since })) })),
        notes: list(s.notes).map(n => ({ id: n.id, nom: n.name, date: n.date, quand: n.when, duree: n.worked, erreur: !!n.error, texte: n.text })),
        messages: list(s.messages).map(m => ({ id: m.id, de: m.from, vers: m.to, texte: m.text, date: m.date })) };
    },
    action(o) {
      const m = { prendre: () => ({ do: 'reserve', seconds: o.duree }), rendre: () => ({ do: 'release' }), prevoir: () => ({ do: 'schedule', from: o.de, to: o.a, days: o.jours }), oublier: () => ({ do: 'unschedule', id: o.id }),
        reduire: () => ({ do: 'compact' }), agrandir: () => ({ do: 'expand' }), dossier: () => ({ do: 'folder' }), vu: () => ({ do: 'seen', notes: o.notes }), reglages: () => ({ do: 'settings', values: o.valeurs }) };
      return (m[o.quoi] || (() => ({ do: '' })))();
    },
    result: r => ({ ok: !!(r && r.ok), erreur: r && r.error }),
  };
})();
