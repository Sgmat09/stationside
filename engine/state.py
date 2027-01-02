"""The state shown by the page (docs/PROTOCOL.md, part 2), made from the sources, the computer and what is remembered.

Remembered in <home>: rooms.json (order of the rooms, and the host of each conversation), done.json (archives), notes.json (left by the sessions that have finished), tasks.json (pace of the running tasks), rhythm.json (absence, night)."""
import importlib
import os
import threading
import time
import zlib

from . import computers, config, processes, texts
from .machine import Machine
from .reserve import Reserve
from .texts import duration, t

LIGHT, FULL = 3, 15      # seconds between two readings; between two readings of the programs
MESSAGES = 600           # a message is told for ten minutes
KIND_HELD = 30           # a kind of work is seen at least this long
KEPT_DAYS = config.LIMITS['archive_days'][1]  # the archives are erased after that; the setting only says what is shown
NOTE_CALM, NOTE_WORK, NOTES_MAX = 5, 60, 30  # a note: after this calm, for a work of at least a minute
BUSY = 0.3               # cores: from there, a program left by an idle session is at work


def clock(when, now):
    """An hour today, tomorrow, or a date."""
    a, b = time.localtime(when), time.localtime(now)
    hour = time.strftime('%H:%M', a)
    if a[:3] == b[:3]:
        return hour
    if a[:3] == time.localtime(now + 86400)[:3]:
        return t('tomorrow {0}', hour)
    return time.strftime('%d/%m', a) + ' ' + hour


def complete(s, now):
    """A session as every source must give it, whatever it left out."""
    if not isinstance(s, dict) or not isinstance(s.get('id'), str):
        raise ValueError('a session needs an id')
    updated = s.get('updated') or now
    out = {**dict(name=s['id'], state='working', activity='', question='', kind='', within='', aliases=[], pid=0, silent=False, last=None), **s, 'updated': updated, 'since': s.get('since') or updated}
    if out['state'] not in ('working', 'running', 'waiting', 'idle', 'closed'):
        raise ValueError(f'unknown state: {out["state"]}')
    out['agents'] = [{**dict(id=str(i), name='Agent', activity=''), **a} for i, a in enumerate(s.get('agents') or [])]
    out['messages'] = [{**dict(id=f'{s["id"]}-{i}', to='', text='', date=updated), **m} for i, m in enumerate(s.get('messages') or [])]
    out['tasks'] = [{**dict(id=str(i), title=x.get('id') or 'Task', state='running', progress=None, count=None, detail='', end=None, end_said=str(x.get('end') or ''), result='', on='', log=[], updated=updated), **x}
                    for i, x in enumerate(s.get('tasks') or [])]
    return out


class Tasks:
    """Pace of each running task: when it started, how it went, when it should end."""

    def __init__(self, known):
        self.known = {k: v for k, v in known.items() if self.sound(v)}
        self.changed = False

    @staticmethod
    def sound(m):
        pair = lambda p, *kinds: isinstance(p, list) and len(p) == 2 and isinstance(p[0], (int, float)) and isinstance(p[1], kinds)
        return isinstance(m, dict) and all(isinstance(m.get(k), (int, float)) for k in ('started', 'seen')) and isinstance(m.get('over'), bool) \
            and isinstance(m.get('points'), list) and all(pair(p, int, float) for p in m['points']) and isinstance(m.get('steps'), list) and all(pair(p, str) for p in m['steps'])

    def follow(self, room, x, updated, now):
        key = f'{room}|{x["id"]}'
        m = self.known.get(key)
        run = x.get('run')  # when this run started, if the report says it: the same id may serve twice between two readings
        if not m or m.get('over') and x['state'] == 'running' or run and m.get('run') and run != m['run']:
            m = self.known[key] = dict(started=x.get('started') or updated, points=[], steps=[], over=False)
            self.changed = True
        if run and m.get('run') != run:
            m['run'] = run
            self.changed = True
        if m.get('end_said') != x.get('end_said', ''):  # "16:30" is understood once: rewritten later, it stays the same end
            m['end_said'], m['end'] = x.get('end_said', ''), x['end']
            self.changed = True
        p = x['progress']
        if p is not None and (not m['points'] or abs(m['points'][-1][1] - p) > 1e-6):
            if m['points'] and p < m['points'][-1][1] - 1e-6:
                m['points'] = []  # went back: another part of the work, another pace
            m['points'] = m['points'][:1] + m['points'][1:][-60:] + [[updated, p]]
            self.changed = True
        said = ' · '.join(s for s in (t('Step {0} of {1}', *x['count']) if x.get('count') else '', x['detail']) if s)
        if said and (not m['steps'] or m['steps'][-1][1] != said):
            m['steps'] = m['steps'][-19:] + [[updated, said]]
            self.changed = True
        m['seen'] = now
        return m

    @staticmethod
    def expected(m, now):
        """The end at the pace seen so far, or None."""
        if len(m['points']) < 2:
            return None
        (t0, p0), (t1, p1) = m['points'][0], m['points'][-1]
        if p1 >= 1 or p1 - p0 < 0.01 or t1 - t0 < 30:
            return None
        pace = (p1 - p0) / max(t1 - t0, now - t1)  # silent for longer than all the rest: slower than thought
        return max(t1 + (1 - p1) / pace, now)

    def forget(self, now):
        old = [k for k, m in self.known.items() if now - m.get('seen', 0) > 3 * 86400]
        for k in old:
            del self.known[k]
            self.changed = True


class Engine:
    def __init__(self, settings, home, keep=True):
        self.settings, self.home, self.keep = settings, home, keep
        os.makedirs(os.path.join(home, 'reports'), exist_ok=True)
        read = lambda name: config.read_json(os.path.join(home, name + '.json'), {})
        order = read('rooms').get('order')
        self.order = [i for i in order if isinstance(i, str)] if isinstance(order, list) else []
        hosts = read('rooms').get('hosts')  # conversation → what it runs in: going back changes the first, never the second
        self.hosts = {i: h for i, h in hosts.items() if isinstance(h, str)} if isinstance(hosts, dict) else {}
        self.archives = {i: a for i, a in read('done').items() if isinstance(a, dict) and isinstance(a.get('date'), (int, float))
                         and 0 < a['date'] < time.time() + 86400 and 'ok' in a and 'duration' in a
                         and all(isinstance(a.get(k), str) for k in ('title', 'result', 'room', 'room_name'))}
        self.tasks, self.rhythm = Tasks(read('tasks')), read('rhythm')
        number = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
        kept = {k: v if isinstance(v, dict) else {} for k, v in ((k, read('notes').get(k)) for k in ('notes', 'working'))}
        self.notes = {i: n for i, n in kept['notes'].items() if isinstance(n, dict) and number(n.get('date')) and number(n.get('worked'))
                      and isinstance(n.get('error'), bool) and all(isinstance(n.get(k), str) for k in ('name', 'text'))}
        self.working = {i: v for i, v in kept['working'].items() if number(v)}  # session at work → since when
        self.calm, self.seen_working = {}, {}  # just quiet → since when; at work → seen so for the last time
        self.asked, self.errors = {}, {}  # waiting for the human → date of its question; date of the last error already counted
        self.machine = Machine(settings, self.rhythm)
        self.reserve = Reserve(home, bool(settings['reserve_computer']))
        self.window, self.trouble, self.last, self.kinds, self.sent = None, {}, {}, {}, {}
        self.processes, self.watch, self.busy, self.full_at, self.saved = {}, processes.Watch(), {}, 0, {}
        self.asked_at = time.time  # when the page last asked: said by the loop
        self.computers = computers.Computers(lambda: time.time() - self.asked_at() < 20)
        self.settings_date = self.date_of_settings()
        self.load_sources()

    def load_sources(self):
        """engine/sources/<name>.py, for each name that is true in the settings."""
        self.sources = []
        for name, on in self.settings['sources'].items():
            if on and not name.isidentifier():
                self.trouble[name] = 2, 'letters, digits and _ only'
            elif on:
                source = self.attempt(name, lambda: importlib.import_module(f'{__package__}.sources.{name}').Source(self.settings, self.home))
                if source:
                    self.sources.append((name, source))
                elif name in self.trouble:
                    self.trouble[name] = 2, self.trouble[name][1]  # tried only once: told at once
            else:
                self.trouble.pop(name, None)
        names = [n for n, _ in self.sources]
        self.last = {n: found for n, found in self.last.items() if n in names}

    def attempt(self, what, action):
        """A source that cannot be read keeps what it said before; told on screen when it lasts."""
        try:
            r = action()
            self.trouble.pop(what, None)
            return r
        except Exception as e:
            self.trouble[what] = (self.trouble.get(what, (0,))[0] + 1, f'{type(e).__name__}: {e}')
            if os.environ.get('STATIONSIDE_DEBUG'):
                raise
            return None

    # Readings ----------------------------------------------------------------------------------------------------------

    def sessions(self, now):
        """{id: session}. The same id in two sources is one session: the first keeps its state, the tasks and messages of both count."""
        out = {}
        for name, source in self.sources:
            found = self.attempt(name, lambda: [complete(s, now) for s in source.read(now)])
            if found is not None:
                self.last[name] = found
        for name in sorted((n for n, _ in self.sources), key=lambda n: n == 'reports'):
            for s in self.last.get(name, []):
                if s['within'] in self.last and s['within'] != name and s['id'] not in out:  # a report of a session that another source follows: it is over there
                    s = dict(s, state='closed', tasks=[x for x in s['tasks'] if x['state'] != 'running'])
                if s['id'] not in out:
                    out[s['id']] = dict(s)
                else:
                    o = out[s['id']]
                    if o['state'] == 'closed':
                        o['state'] = s['state']
                    for k in ('tasks', 'messages', 'agents'):
                        o[k] = o[k] + s[k]
                    o['kind'] = s.get('kind') or o.get('kind', '')
        return out

    def read_programs(self, now, sessions):
        self.processes = processes.snapshot()
        self.watch.update(self.processes, now)
        busy = {}
        for i, s in sessions.items():
            if s.get('pid') in self.processes:
                cores = sum(self.watch.cores(p) or 0 for p in processes.descendants(s['pid'], self.processes) - {s['pid']})
                busy[i] = (cores, self.busy.get(i, (0, 0))[1] + 1 if cores >= BUSY else 0)
        self.busy = busy
        roots = {i: s['pid'] for i, s in sessions.items() if s.get('pid') and s['state'] != 'closed'}
        self.machine.shares.programs(processes.families(roots, self.processes), self.processes, self.watch.cores, os.cpu_count() or 1, self.machine.total_memory())
        if self.window:
            self.machine.ignore = set(self.window.pids())

    def read(self, now=None):
        now = now or time.time()
        sessions = self.sessions(now)
        roots = {s['pid'] for s in sessions.values() if s.get('pid')}
        reserved = self.reserve.available and self.reserve.state(now)['reserved']
        if not 0 <= now - self.full_at < (LIGHT if reserved else FULL) - 0.5:  # the clock may go back
            self.full_at = now
            self.attempt('programs', lambda: self.read_programs(now, sessions))
        if self.reserve.available and self.keep:
            self.attempt('reserve', lambda: self.reserve.apply(now, roots, self.processes))
        self.attempt('computer', lambda: self.machine.measure(now))
        self.attempt('settings', self.read_computers)
        state = self.compose(now, sessions)
        self.save()
        return state

    @staticmethod
    def date_of_settings():
        try:
            return os.path.getmtime(config.path_of_settings())
        except OSError:
            return 0

    def read_computers(self):
        """remote.py adds and removes computers while the window is open."""
        date = self.date_of_settings()
        if date != self.settings_date:
            self.settings_date, new = date, config.load()
            self.settings.update(computers=new['computers'], use_computers=new['use_computers'])

    # The state ---------------------------------------------------------------------------------------------------------

    def compose(self, now, sessions):
        s, rooms = self.settings, {}
        self.trouble = {k: v for k, v in self.trouble.items() if not k.startswith('session ') or k[8:] in sessions}
        for i, x in list(sessions.items()):
            room = self.attempt('session ' + i, lambda: self.room(now, x))
            if room and x['state'] != 'closed':
                rooms[i] = room
            else:
                del sessions[i]
        sent = {}
        for r in rooms.values():
            for x in r['tasks']:
                if x['on']:
                    sent.setdefault(x['on'], set()).add(x['name'])
        self.computers.news(sent)
        self.attempt('order', lambda: self.follow(sessions))
        self.attempt('notes', lambda: self.take_notes(now, sessions, rooms))
        for i in [i for i in self.kinds if i not in rooms]:
            del self.kinds[i]
        since = {i: x.get('since') or now for i, x in sessions.items()}
        rank = {'waiting': 0, 'working': 1, 'running': 2, 'idle': 3}
        lit = sorted((i for i, r in rooms.items() if r['state'] != 'idle' or now - since[i] < s['sleep_after_hours'] * 3600),
                     key=lambda i: (rank[rooms[i]['state']], -since[i]))[:int(s['max_rooms'])]
        active = any(r['state'] in ('working', 'running') for r in rooms.values())
        waiting = sum(r['state'] == 'waiting' for r in rooms.values())
        # still up: at the cafeteria, or waiting at the desk for not too long (lieuVoulu, web/studio.js). An unknown date does not hold the night back
        up = any(rooms[i]['state'] in ('idle', 'waiting') and sessions[i].get('since') and now - sessions[i]['since'] <= s['night_after_minutes'] * 60 for i in lit)
        self.tasks.forget(now)
        self.archives = {i: a for i, a in self.archives.items() if now - a['date'] <= KEPT_DAYS * 86400}
        pc = self.attempt('computer', lambda: self.machine.state(now, active, up)) or dict(cpu=0, gpu=None, memory=0, disks=[], network=None, level='normal', night=False, present=True, playing=False)
        playing = pc.pop('playing', False)
        r = self.attempt('computer', lambda: self.machine.returned(now))
        back = None
        if r:
            ok = [bool(a['ok']) for a in self.archives.values() if r['since'] <= a['date'] <= r['until']]
            back = dict(id='%x' % int(r['since']), absence=duration(r['until'] - r['since']), done=sum(ok), failed=len(ok) - sum(ok), waiting=waiting)
        return dict(now=now, clock=time.strftime('%H:%M', time.localtime(now)), playing=playing,
                    settings=self.public_settings(),
                    pc=dict(pc, heaviest=self.machine.shares.heaviest(lit), back=back, **self.reserve.state(now)), rooms=[rooms[i] for i in self.in_order(lit)],
                    sleeping=[dict(id=i, name=rooms[i]['name'], since=rooms[i]['since']) for i in sorted(rooms, key=lambda i: -since[i]) if i not in lit],
                    done=self.done(now), messages=self.messages(now, sessions), notes=self.shown_notes(now, rooms), computers=self.attempt('computers', lambda: self.computers.state(self.settings, now)) or [], hidden=0, notice=self.notice())

    def public_settings(self):
        shown = {k: v for k, v in self.settings.items() if k not in ('home', 'port', 'window', 'problems', 'computers')}  # an address is not to be shown
        return dict(shown, computers=len(self.settings['computers']), languages=texts.available(), language_used=texts.code, can_reserve=os.name == 'nt',
                    browsers=list(self.window.browsers) if self.window else [])

    def room(self, now, x):
        i, state = x['id'], x['state']
        cores, seen = self.busy.get(i, (0, 0))
        tasks = [self.task(now, x, y, cores if n == 0 else 0) for n, y in enumerate([y for y in x.get('tasks', []) if y['state'] == 'running'])]
        for y in x.get('tasks', []):
            if y['state'] != 'running':
                self.archive(now, x, y)
        if state == 'idle' and seen >= 2 and not tasks:  # a program goes on after the session has stopped talking
            state = 'running'
            tasks.append(dict(name='#programs', title=t('Program running'), detail='', progress=None, end='', estimated=False, announced='', late=False, on='',
                              cores=round(cores, 1), measure='', why=t('Started by this session'), color='good', steps=[], log=[]))
        kind, held = self.kinds.get(i, ('', 0))
        new = x.get('kind', '') if state in ('working', 'running') or x.get('kind') == 'push' else ''
        if new != kind and not (kind and now - held < KIND_HELD):
            self.kinds[i] = kind, held = new, now
        activity = x.get('activity', '')
        if state == 'running' and not activity:
            activity = t('Waits for a program')
        return dict(id=i, name=x['name'], state=state, kind=kind, since=duration(now - (x.get('since') or now)), idle_since=(x.get('since') or None) if state == 'idle' else None, activity=activity, question=x.get('question', ''), no_dev=False,
                    agents=[dict(id=a['id'], name=a['name'], activity=a['activity']) for a in x.get('agents', [])] if state != 'idle' else [], tasks=tasks, uses=self.machine.shares.uses(i))

    def task(self, now, x, y, cores):
        m = self.tasks.follow(x['id'], y, y['updated'], now)
        p, given, seen = y['progress'], m['end'], self.tasks.expected(m, now)
        over = p is not None and p >= 1
        late = bool(given and not over and now > given + 60)
        end = seen if late or not given else given
        why = t('Nothing new for {0}', duration(now - x['updated'])) if x.get('silent') else ''
        return dict(name=y['id'], title=y['title'], on=y['on'], detail=y['detail'], progress=p, end=clock(end, now) if end and not over else '', estimated=bool(end and end != given),
                    announced=clock(given, now) if given and end != given else '', late=late, cores=round(cores, 1),
                    measure=t('Step {0} of {1}', *y['count']) if y.get('count') else '', why=why, color='alert' if x.get('silent') else 'waiting' if late else 'good',
                    steps=[[time.strftime('%H:%M', time.localtime(q)), s] for q, s in m['steps'][-10:]], log=y.get('log', []))

    def archive(self, now, x, y):
        updated = min(now, y.get('ended') or y['updated'])
        m = self.tasks.follow(x['id'], y, updated, now)
        if m['over']:
            return
        m['over'] = self.tasks.changed = True
        i = '%08x' % zlib.crc32(f'{x["id"]}|{y["id"]}|{m["started"]}'.encode())
        self.archives[i] = dict(date=updated, duration=round(updated - m['started']) if updated - m['started'] >= 1 else None, room=x['id'], room_name=x['name'],
                                title=y['title'], result=y['result'], ok=y['state'] == 'done')

    def done(self, now):
        today = time.localtime(now)[:3]
        return [dict(a, id=i, when=time.strftime('%H:%M' if time.localtime(a['date'])[:3] == today else '%d/%m', time.localtime(a['date'])))
                for i, a in sorted(self.archives.items(), key=lambda x: -x[1]['date']) if now - a['date'] <= self.settings['archive_days'] * 86400]

    def take_notes(self, now, sessions, rooms):
        """A session that has finished leaves a note, kept until the human looks at it (the page says so: seen) or answers the session.
        Not for an answer of less than a minute, nor when the human stopped it, nor when only a program left behind has moved while the
        session said nothing; one that asks something already stands in front of the desk."""
        for i, r in rooms.items():
            last = self.last_word(sessions[i])
            if i in self.notes and last['human'] > self.notes[i]['date']:
                del self.notes[i]
            asked = None if r['state'] == 'waiting' else self.asked.pop(i, None)
            known = self.errors.setdefault(i, last['date'] if last['error'] else 0)
            if r['state'] in ('working', 'running'):
                self.working.setdefault(i, now if last['over'] else min(now, last['turn'] or now))
                if asked is not None and last['human'] > asked:  # answered: the time spent waiting does not count
                    self.working[i] = min(now, last['human'])
                self.seen_working[i] = now
                self.calm.pop(i, None)
            elif r['state'] == 'waiting':  # its start is kept: it may go on by itself and finish without asking again
                self.calm.pop(i, None)
                self.asked.setdefault(i, last['date'])
                continue
            elif sessions[i].get('silent'):  # nobody knows whether it has finished
                self.calm.pop(i, None), self.working.pop(i, None)
                continue
            if last['quick'] and last['date'] > known:  # stopped as soon as it woke up, between two readings
                self.working.setdefault(i, last['date'])
            if r['state'] == 'idle' and i in self.working and now - self.calm.setdefault(i, now) >= NOTE_CALM:
                self.errors[i] = last['date'] if last['error'] else known
                self.finished(i, r['name'], last, self.working.pop(i), self.calm.pop(i), self.seen_working.pop(i, 0))
        for kept in (self.working, self.calm, self.seen_working, self.asked, self.errors):  # closed in the middle of its work
            for i in [i for i in kept if i not in rooms]:
                del kept[i]
        recent = sorted(((i, n) for i, n in self.notes.items() if now - n['date'] <= KEPT_DAYS * 86400), key=lambda x: -x[1]['date'])
        self.notes = dict(recent[:NOTES_MAX])

    @staticmethod
    def last_word(x):
        """What the session said last. A source may give it: last = {text, error, date, turn: start of its last work, over: that work is over,
        human: date of the last message of the human}. Otherwise: the result of its last finished task."""
        if isinstance(x.get('last'), dict):
            last = {**dict(text='', error=False, date=x['updated'], turn=0, over=False, human=0), **x['last']}
            return dict(last, spoke=bool(last['text'] or last['error']), quick=bool(last['error']))
        ended = max((y for y in x['tasks'] if y['state'] != 'running'), key=lambda y: y.get('ended') or y['updated'], default=None)
        text = ' · '.join(v for v in (ended['title'], ended['result']) if v) if ended else x.get('activity') or ''
        return dict(text=text, error=bool(ended) and ended['state'] == 'failed', date=x['updated'], turn=0, over=False, human=0, spoke=True, quick=False)

    def finished(self, i, name, last, start, calm, seen):
        """start may come from a run before this one; seen: its last time at work, 0 if that was before this run."""
        before = self.notes.get(i)
        if last['turn'] > start and last['human'] >= last['turn'] or not seen and last['human'] > start:  # the human spoke to it meanwhile: only what it did since counts
            start, before = last['turn'], None
        if not last['spoke'] or last['date'] < start - 1:
            return
        end = max(start, min(calm, max(last['date'], seen)))
        if end - start >= NOTE_WORK or last['error'] or before:
            self.notes[i] = dict(name=name, date=end, worked=max(end - start, before['worked'] if before else 0), error=bool(last['error']), text=last['text'])

    def forget_notes(self, seen):
        """The human has looked at them: {session: date of the note seen}. A newer one, not seen yet, stays."""
        self.notes = {i: n for i, n in self.notes.items() if not (i in seen and n['date'] <= seen[i])}

    def shown_notes(self, now, rooms):
        """Most recent first; the one of a session back at work waits until it has finished."""
        today = time.localtime(now)[:3]
        return [dict(id=i, name=rooms[i]['name'] if i in rooms else n['name'], date=n['date'], error=n['error'], text=n['text'], worked=duration(n['worked']) if n['worked'] >= 60 else '',
                     when=time.strftime('%H:%M' if time.localtime(n['date'])[:3] == today else '%d/%m', time.localtime(n['date'])))
                for i, n in sorted(self.notes.items(), key=lambda x: -x[1]['date']) if i not in rooms or rooms[i]['state'] == 'idle']

    def messages(self, now, sessions):
        names = {}
        for i, x in sessions.items():
            for n in (i, x['name'], *x.get('aliases', [])):
                names.setdefault(n.lower(), i)
        out = []
        for i, x in sessions.items():
            for m in x.get('messages', []):
                if not 0 <= now - m['date'] < MESSAGES and not -60 < now - m['date'] < 0:
                    continue
                everybody = self.sent.setdefault((i, m['id']), [now, [j for j in sessions if j != i]]) if m['to'] == '*' else None  # those present then
                for to in [j for j in everybody[1] if j in sessions] if everybody else [names.get(m['to'].lower())]:
                    if to and to != i:
                        out.append({'id': f'{m["id"]}>{to}', 'from': i, 'to': to, 'text': m['text'], 'date': m['date']})
        self.sent = {k: v for k, v in self.sent.items() if now - v[0] < 2 * MESSAGES}
        return sorted(out, key=lambda m: m['date'])[-60:]

    def follow(self, sessions):
        """Going back gives a session another conversation: it keeps its room, and its old note has been read."""
        first = {self.hosts[i]: i for i in reversed(self.order) if i in self.hosts}
        for i, host in [(i, x['host']) for i, x in sessions.items() if x.get('host')]:
            before = first.get(host)
            if i in self.order or before in sessions:
                before = None
            if before:
                self.order[self.order.index(before)] = first[host] = i
                self.notes.pop(before, None)
            if before or self.hosts.get(i) != host:
                self.hosts.pop(i, None)
                self.hosts[i] = host
        for i in [i for i in self.hosts if i not in sessions][:max(0, len(self.hosts) - 200)]:
            del self.hosts[i]

    def in_order(self, lit):
        """Each room keeps its place; a new one goes at the end."""
        new = [i for i in lit if i not in self.order]
        if new:
            self.order = self.order + new
            while len(self.order) > 200:
                self.order.remove(next(i for i in self.order if i not in lit))
        return sorted(lit, key=self.order.index)

    def notice(self):
        wrong = [what for what, (n, _) in self.trouble.items() if n >= 2]
        wrong += [s.problem for _, s in self.sources if getattr(s, 'problem', '')]
        return t('Cannot be read for now: {0}', ', '.join(wrong)) if wrong else (self.settings.get('problems') or [''])[0]

    def save(self):
        if not self.keep:
            return
        for name, d in (('rooms', dict(order=self.order, hosts=self.hosts)), ('done', self.archives), ('notes', dict(notes=dict(self.notes), working=dict(self.working))), ('tasks', self.tasks.known if self.tasks.changed else None), ('rhythm', self.machine.keep())):
            if d is not None and (name == 'tasks' or self.saved.get(name) != d):
                try:
                    config.write_json(os.path.join(self.home, name + '.json'), d)
                    self.saved[name] = dict(d) if name != 'rooms' else dict(order=list(self.order), hosts=dict(self.hosts))
                    if name == 'tasks':
                        self.tasks.changed = False
                except (OSError, ValueError):
                    pass  # next time

    def close(self):
        self.computers.close()
        self.reserve.close()
        self.save()


class Loop(threading.Thread):
    """Reads everything again and again; the page only ever gets the last state ready."""

    def __init__(self, engine):
        super().__init__(daemon=True, name='engine')
        self.engine, self.wake, self.stopped = engine, threading.Event(), False
        self.ready, self.state, self.read_at, self.asked = threading.Condition(), None, 0, time.time()
        engine.asked_at = lambda: self.asked
        self.work = threading.RLock()  # an action of the page and a reading never mix

    def run(self):
        while not self.stopped:
            self.wake.clear()
            began = time.monotonic()
            try:
                with self.work:
                    state = self.engine.read()
            except Exception as e:  # the loop never stops
                if os.environ.get('STATIONSIDE_DEBUG'):
                    import traceback
                    traceback.print_exc()
                state = dict(self.state, notice=t('Cannot be read for now: {0}', type(e).__name__)) if self.state else None
            with self.ready:
                self.state, self.read_at = state, began
                self.ready.notify_all()
            nobody = state and state['playing'] or time.time() - self.asked > 12
            self.wake.wait(max(0.5, (FULL if nobody else LIGHT) - (time.monotonic() - began)))

    def get(self):
        self.asked = time.time()
        if self.state and time.monotonic() - self.read_at > LIGHT + 1.5:  # nobody was asking: read slowly until now
            self.refresh()
        with self.ready:
            self.ready.wait_for(lambda: self.state, 20)
            return self.state

    def refresh(self):
        """A new reading at once, after an action."""
        began = time.monotonic()
        with self.ready:
            self.wake.set()
            self.ready.wait_for(lambda: self.read_at >= began, 3)

    def finish(self):
        self.stopped = True
        self.wake.set()
        self.join(5)
        with self.work:
            self.engine.close()
