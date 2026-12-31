"""Reports: what a session says about itself (docs/PROTOCOL.md, part 1). Everything read here comes from outside: checked, cut, never trusted."""
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import time
from datetime import datetime

from . import config, processes

ID = re.compile(r'[A-Za-z0-9][A-Za-z0-9._-]{0,79}')
STATES = ('working', 'running', 'waiting', 'idle', 'closed')
KINDS = ('build', 'tests', 'simulation', 'game', 'images', 'push')
FIELDS = ('name', 'state', 'activity', 'question', 'kind', 'agents', 'tasks', 'messages', 'pid', 'within')
MOST = {'agents': 24, 'tasks': 40, 'messages': 50}  # the last ones are kept
SIZE_MAX = 1_000_000


def text(v, n=200):
    """A plain text of at most n characters, on one line."""
    if isinstance(v, bool) or not isinstance(v, (str, int, float)):
        return ''
    v = ' '.join(re.sub(r'[\x00-\x1f\x7f-\x9f\u2028\u2029\u202a-\u202e\u2066-\u2069\ud800-\udfff]', ' ', str(v)).split())
    return v if len(v) <= n else v[:n - 1].rstrip() + '…'


def number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool) and v == v and abs(v) < 1e15


def progress(v):
    """0.4, "3/8" or "40%" → 0 to 1, or None."""
    if number(v):
        return min(1.0, max(0.0, float(v)))
    if isinstance(v, str):
        m = re.fullmatch(r'\s*(\d{1,12}(?:\.\d{1,6})?)\s*/\s*(\d{1,12}(?:\.\d{1,6})?)\s*', v)
        if m and float(m.group(2)):
            return min(1.0, float(m.group(1)) / float(m.group(2)))
        m = re.fullmatch(r'\s*(\d{1,3}(?:[.,]\d{1,6})?)\s*%\s*', v)
        if m:
            return min(1.0, float(m.group(1).replace(',', '.')) / 100)
        m = re.fullmatch(r'\s*([01]?\.\d{1,9}|[01])\s*', v)
        if m:
            return min(1.0, float(m.group(1)))
    return None


def moment(v, written):
    """An end: seconds since 1970, or "16:30" (the first 16:30 after the report was written, a quarter of an hour of delay allowed)."""
    if number(v):
        v = float(v) / 1000 if v > 1e11 else float(v)  # JavaScript counts in milliseconds
        return v if abs(v - written) < 366 * 86400 else None
    m = re.fullmatch(r'\s*([01]?\d|2[0-3])[:hH]([0-5]\d)\s*', v) if isinstance(v, str) else None
    if not m:
        return None
    d = datetime.fromtimestamp(written).replace(hour=int(m.group(1)), minute=int(m.group(2)), second=0, microsecond=0).timestamp()
    return d + 86400 if d < written - 900 else d


def _date(v, written):
    """A date written by update: when a task started, when it ended."""
    return min(moment(v, written) or 0, written) or None if number(v) else None


def items(v, n):
    return [x for x in v if isinstance(x, dict)][-n:] if isinstance(v, list) else []


def clean(id, d, written):
    """A report as the engine uses it."""
    tasks = []
    for i, x in enumerate(items(d.get('tasks'), MOST['tasks'])):
        state = x.get('state') if x.get('state') in ('running', 'done', 'failed') else 'running'
        steps = re.fullmatch(r'\s*(\d{1,9})\s*/\s*(\d{1,9})\s*', x['progress']) if isinstance(x.get('progress'), str) else None
        tasks.append(dict(id=text(x.get('id'), 80) or str(i), title=text(x.get('title'), 160) or text(x.get('id'), 80) or 'Task', state=state,
                          progress=progress(x.get('progress')), count=[int(steps.group(1)), int(steps.group(2))] if steps else None,
                          detail=text(x.get('detail'), 300), end=moment(x.get('end'), written), end_said=text(x.get('end'), 20),
                          run=x['started'] if number(x.get('started')) else None, started=_date(x.get('started'), written), ended=_date(x.get('ended'), written), result=text(x.get('result'), 400), on=text(x.get('on'), 40),
                          log=[text(l, 300) for l in x['log'][-12:]] if isinstance(x.get('log'), list) else []))
    question = text(d.get('question'), 1000)
    state = d.get('state') if d.get('state') in STATES else ''
    if state != 'closed':
        state = 'waiting' if question else state or ('running' if any(x['state'] == 'running' for x in tasks) else 'working')
    pid = d.get('pid')
    return dict(id=id, name=text(d.get('name'), 80) or id, state=state, activity=text(d.get('activity')), question=question,
                kind=d.get('kind') if d.get('kind') in KINDS else '',
                agents=[dict(id=text(a.get('id'), 80) or str(i), name=text(a.get('name'), 80) or 'Agent', activity=text(a.get('activity')))
                        for i, a in enumerate(items(d.get('agents'), MOST['agents']))],
                tasks=tasks,
                messages=[dict(id=text(m.get('id'), 80) or '%s-%d-%s' % (id, i, text(m.get('text'), 40)), to=text(m.get('to'), 80), text=text(m.get('text')),
                               date=float(m['date']) if number(m.get('date')) else written) for i, m in enumerate(items(d.get('messages'), MOST['messages']))],
                pid=pid if isinstance(pid, int) and not isinstance(pid, bool) and pid > 0 else 0, within=text(d.get('within'), 40),
                updated=written, aliases=[])


def folder(home):
    return os.path.join(home, 'reports')


def path_of(home, id):
    if not isinstance(id, str) or not ID.fullmatch(id) or id.lower().endswith(('.json', '.tmp')):
        raise ValueError('"id" must be 1 to 80 characters among A-Z a-z 0-9 . _ -')
    return os.path.join(folder(home), id + '.json')


def _merge_list(old, new, complete=lambda before, x: dict(before, **x)):
    """Items with the same id are completed, the others added; "remove": true takes one away."""
    out = [dict(x) for x in old if isinstance(x, dict)] if isinstance(old, list) else []
    for x in new:
        if not isinstance(x, dict):
            raise ValueError('each agent, task or message must be an object')
        same = next((o for o in out if 'id' in x and o.get('id') == x['id']), None)
        if x.get('remove') is True:
            out = [o for o in out if o is not same]
        elif same is not None:
            out[out.index(same)] = complete(same, x)
        else:
            out.append(complete({}, x))
    return out


def _busy(v):
    return isinstance(v, list) and any(isinstance(x, dict) and x.get('remove') is not True and x.get('state') not in ('done', 'failed') for x in v)


def _named(v):
    """Lists are merged by id: without one, each report would add another item."""
    if any(isinstance(x, dict) and not text(x.get('id')) for x in v):
        raise ValueError('each agent and each task needs an "id", the same in every report')


def _task(before, x, now):
    """A task just received: what cannot be understood is said at once, and "16:30" becomes a date that no longer moves."""
    if x.get('state') is not None and x['state'] not in ('running', 'done', 'failed'):
        raise ValueError('the "state" of a task must be one of: running, done, failed')
    if x.get('progress') is not None and progress(x['progress']) is None:
        raise ValueError('"progress" must look like 0.4, "3/8" or "40%"')
    x = {k: v for k, v in x.items() if k not in ('started', 'ended')}
    over = before.get('state') in ('done', 'failed')
    if not before or over and (x.get('state') == 'running' or 'state' not in x and x.get('progress') is not None):
        before = dict({k: before[k] for k in ('id', 'title') if k in before}, started=now)  # new, or started again
        over = False
    if x.get('end'):
        end, known = moment(x['end'], now), before.get('end')
        if end is None:
            raise ValueError('"end" must look like "16:30", or be seconds since 1970')
        same_hour = isinstance(x['end'], str) and number(known) and (end - known // 60 * 60) % 86400 in (0, 3600, 82800) and \
            time.localtime(end)[3:5] == time.localtime(known)[3:5]
        x['end'] = known if same_hour else end  # said again at each step: late is late, not tomorrow
    after = dict(before, **x)
    if after.get('state') in ('done', 'failed') and not over:
        after['ended'] = now
    return after


def _shorten(v, n):
    """At most n: the oldest finished tasks go first."""
    while len(v) > n:
        v.remove(next((x for x in v if x.get('state') in ('done', 'failed')), v[0]))
    return v


def update(home, d):
    """Merges into the report of a session: absent fields keep their value, null clears one. Used by report.py, HTTP and MCP."""
    if not isinstance(d, dict):
        raise ValueError('a report is a JSON object')
    path = path_of(home, d.get('id'))
    if d.get('state') is not None and d['state'] not in STATES:
        raise ValueError(f'"state" must be one of: {", ".join(STATES)}')
    if d.get('kind') and d['kind'] not in KINDS:
        raise ValueError(f'"kind" must be one of: {", ".join(KINDS)}')
    now = time.time()
    with _Lock(path):
        r = config.read_json(path, {})
        if r.get('state') == 'closed' or d.get('state') == 'closed':
            r.pop('question', None)  # nobody is there to hear the answer
            r.pop('agents', None)
        if r.get('state') == 'closed' and d.get('state') is None:
            r.pop('state')  # it speaks again: open
        if r.get('state') == 'waiting' and d.get('state') is None and 'question' in d and not d['question']:
            r.pop('state')  # it has its answer
        if 'pid' not in d and isinstance(r.get('pid'), int) and not processes.same(r['pid'], os.path.getmtime(path)):
            r.pop('pid')  # that program is gone, but the session speaks
        busy = _busy(r.get('tasks'))
        if r.get('state') == 'idle' and d.get('state') is None and (d.get('activity') or d.get('question') or _busy(d.get('agents')) or _busy(d.get('tasks'))):
            r.pop('state')  # back to work
        for k in FIELDS:
            if k not in d:
                continue
            v = d[k]
            if v is None:
                r.pop(k, None)
            elif k in MOST:
                if not isinstance(v, list):
                    raise ValueError(f'"{k}" must be a list')
                if k == 'agents' and not v:
                    r.pop(k, None)  # no helper left
                    continue
                if k == 'messages':
                    v = [dict(m, date=m['date'] if number(m.get('date')) else now, id=m.get('id') or secrets.token_hex(8)) for m in v if isinstance(m, dict)]
                else:
                    _named(v)
                r[k] = _shorten(_merge_list(r.get(k), v, *[lambda before, x: _task(before, x, now)] if k == 'tasks' else []), MOST[k])
            else:
                r[k] = v
        if d.get('state') in ('working', 'running', 'idle') and 'question' not in d:
            r.pop('question', None)  # back to work: it has its answer
        if busy and 'kind' not in d and not _busy(r.get('tasks')):
            r.pop('kind', None)  # the kind of work ends with the last task
        if len(json.dumps(r)) > SIZE_MAX:
            raise ValueError('the report is too long')
        config.write_json(path, r)
    return r


PROGRESS = re.compile(r'(\d+)\s*/\s*(\d+)|(\d+(?:\.\d+)?)\s*%')


class Teller:
    """Tells the studio how one command is going, from what it writes. Used by examples/follow.py and remote.py. Never stops the work: a report that fails is lost."""

    def __init__(self, home, id, title, task='command', name=None, kind=None, on='', within=''):
        self.home, self.id, self.title, self.task, self.name, self.kind, self.on, self.within = home, id, title, task, name, kind, on, within
        self.last, self.half, self.said = '', b'', 0
        there = config.read_json(path_of(home, id), {}) if self.known() else {}
        self.joined = bool(there) and there.get('state') != 'closed'  # the room of someone else: its name and its program stay
        self.mine = not within and not (self.joined and there.get('pid') and processes.alive(there['pid']))

    def known(self):
        return bool(self.id) and bool(ID.fullmatch(self.id))

    def tell(self, **task):
        if not self.known():
            return
        over = task['state'] != 'running'
        d = dict(id=self.id, tasks=[dict(task, id=self.task, title=self.title, on=self.on)])
        if self.within:
            d['within'] = self.within
        elif self.name or not self.joined:
            d['name'] = self.name or self.title
        if self.kind and not over:
            d['kind'] = self.kind
        if self.mine:
            d['pid'] = None if self.joined and over else os.getpid()
        self.said = time.time()
        try:
            update(self.home, d)
        except (OSError, ValueError):
            pass

    def output(self, data):
        """A piece of what the command writes: "3/8" or "40%" in a line is the progress."""
        lines = (self.half + data).replace(b'\r', b'\n').split(b'\n')
        self.half, found = lines.pop()[-2000:], None
        for raw in lines:
            line = raw.decode('utf-8', 'replace').strip()
            if line:
                self.last = line
        if self.last and lines and time.time() - self.said > 2:
            for found in PROGRESS.finditer(self.last[-400:]):
                pass
            task = dict(state='running', detail=self.last[:200])
            if found and (found[3] and float(found[3]) <= 100 or found[2] and 0 < int(found[2]) >= int(found[1])):
                task['progress'] = found[0].replace(' ', '')
            self.tell(**task)

    def alive(self):
        """A command may write nothing for a long time."""
        if time.time() - self.said > 60:
            self.tell(state='running')

    def end(self, state, result):
        self.tell(state=state, result=result)

    def over(self, code, more=''):
        last = self.half.decode('utf-8', 'replace').strip() or self.last
        self.end('failed' if code or more else 'done', ' · '.join(x for x in (more, last[:200] or f'exit code {code}') if x))

    def run(self, command):
        """The command, here; its output goes through unchanged. Returns its exit code."""
        self.tell(state='running', progress=None)
        try:
            program = subprocess.Popen([shutil.which(command[0]) or command[0], *command[1:]], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=0)
        except OSError as e:
            self.end('failed', f'Could not start: {e}')
            print(e, file=sys.stderr)
            return 127
        try:
            while True:
                data = program.stdout.read(65536)
                if not data:
                    break
                sys.stdout.buffer.write(data)
                sys.stdout.buffer.flush()
                self.output(data)
            code = program.wait()
        except KeyboardInterrupt:
            program.terminate()
            raise
        self.over(code)
        return code


class _Lock:
    """Two agents of the same session may report at the same moment."""

    def __init__(self, path):
        self.path = path + '.lock'

    def __enter__(self):
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        end = time.monotonic() + 3
        while True:
            try:
                os.close(os.open(self.path, os.O_CREAT | os.O_EXCL))
                return
            except (FileExistsError, PermissionError):
                try:
                    if time.time() - os.path.getmtime(self.path) > 10:  # its owner was stopped
                        os.remove(self.path)
                        continue
                except OSError:
                    pass
                if time.monotonic() > end:
                    raise ValueError('the report is busy, try again')
                time.sleep(0.02)

    def __exit__(self, *_):
        try:
            os.remove(self.path)
        except OSError:
            pass
