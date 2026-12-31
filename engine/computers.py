"""The other computers: talking to them through SSH, and what the window knows about them. The far end is relay.py; the command is remote.py.

Nothing here listens, and nothing is sent anywhere unless `computers` has been filled in settings.json, by the human."""
import json
import os
import re
import shutil
import subprocess
import threading
import time

from . import relay
from .texts import duration, t

FROZEN = 60               # seconds without a single byte: that connection is cut (ssh may hang before its own delays apply)
SEEN, UNSEEN, LOST = 15, 60, 90  # seconds between two looks: somebody watches the window, nobody does, it does not answer
NO_PYTHON = 'Python did not start there: '  # known by cause()
MOST = 4                  # shown in the window
NO_WINDOW = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


class Unreachable(Exception):
    """No answer. refused: SSH itself did not get there (off, asleep, network, key not accepted)."""
    refused = False


class Refused(Exception):
    def __init__(self, cause, text):
        super().__init__(text)
        self.cause = cause


# One request ------------------------------------------------------------------------------------------------------------


def ssh():
    """The program that opens the connection; STATIONSIDE_SSH may name another one (a JSON list with its first arguments, or a path)."""
    mine = os.environ.get('STATIONSIDE_SSH')
    if mine:
        return json.loads(mine) if mine.startswith('[') else [mine]
    if os.name == 'nt':
        of_windows = os.path.join(os.environ.get('SystemRoot', r'C:\Windows'), 'System32', 'OpenSSH', 'ssh.exe')
        if os.path.exists(of_windows):
            return [of_windows]
    return [shutil.which('ssh') or 'ssh']


def line_for(computer, source):
    """What the other computer is asked to run: it reads relay.py from us, then follows it. The same words suit sh, cmd and PowerShell."""
    return f'{computer.get("python") or "python3"} -c "import sys;SOURCE=sys.stdin.buffer.read({len(source)});exec(SOURCE)"'


def source():
    with open(relay.__file__, 'rb') as f:
        return f.read()


def ask(computer, what, body=None, into=None, frozen=FROZEN, **q):
    """One request, one answer. body: a file to send; into: a file for the bytes received. Otherwise they are in the answer, under `data`."""
    code = source()
    command = [*ssh(), '-T', '-a', '-x', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=6', '-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=3', '-o', 'LogLevel=ERROR',
               '-o', 'ClearAllForwardings=yes', computer['ssh'], line_for(computer, code)]
    q = dict(q, ask=what, offer=computer.get('cores') or 0)
    if body:
        q['bytes'] = os.path.getsize(body)
    try:
        p = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, creationflags=NO_WINDOW)
    except OSError as e:
        raise Unreachable(f'ssh: {e.strerror or e}')
    moved, over, said, cut, spoke = [time.monotonic(), frozen], threading.Event(), [], threading.Event(), False

    def watch():
        while not over.wait(1):
            if time.monotonic() - moved[0] > moved[1]:
                cut.set()
                try:
                    p.kill()
                except OSError:
                    pass
                return
    listener = threading.Thread(target=lambda: said.append(p.stderr.read(100_000)), daemon=True)  # read all along: a full pipe would block everything
    listener.start()
    threading.Thread(target=watch, daemon=True).start()
    try:
        try:
            p.stdin.write(code + json.dumps(q).encode('ascii') + b'\n')
            p.stdin.flush()
            if body:
                with open(body, 'rb') as f:
                    while piece := f.read(relay.PIECE):
                        p.stdin.write(piece)
                        moved[0] = time.monotonic()
            p.stdin.close()
        except OSError:
            pass  # it may refuse before the end: its answer says so
        moved[:] = time.monotonic(), max(frozen, 600) if body or into else frozen + float(q.get('wait') or 0)  # it writes, or packs, before answering
        mark = relay.MARK.encode()
        for _ in range(200):  # what the shell of that computer says at the start does not count
            l = p.stdout.readline(1_000_000)
            if not l or l.startswith(mark):
                break
            spoke = True
        moved[:] = time.monotonic(), frozen
        if not l.startswith(mark) or not l.endswith(b'\n'):
            try:
                p.wait(3)
            except subprocess.TimeoutExpired:
                cut.set()
                p.kill()
            listener.join(3)
            words = b''.join(said).decode('utf-8', 'replace').strip().splitlines()
            why = next((w.strip() for w in reversed(words) if w.strip()), '')
            if p.returncode != 255 and not cut.is_set() and (why or spoke):  # 255: the code ssh keeps for itself. Any other: we did get in, unless ssh was killed here
                why = NO_PYTHON + (why or 'something else answered; is this key limited to one program there?')
            e = Unreachable(why or 'no answer')
            e.refused = p.returncode == 255
            raise e
        try:
            r = json.loads(l[len(mark):])
            if not isinstance(r, dict):
                raise ValueError
        except ValueError:
            raise Unreachable('answer not understood')
        if not r.get('ok'):
            raise Refused(str(r.get('cause') or ''), str(r.get('error') or 'refused')[:300])
        left = int(r.get('bytes') or 0) if what in ('follow', 'fetch') else 0
        out, data = open(into, 'wb') if into else None, []
        try:
            while left:
                piece = p.stdout.read(min(relay.PIECE, left))
                if not piece:
                    raise Unreachable('the answer was cut')
                out.write(piece) if out else data.append(piece)
                left -= len(piece)
                moved[0] = time.monotonic()
        finally:
            if out:
                out.close()
        return dict(r, data=b''.join(data))
    finally:
        over.set()
        try:
            p.wait(0.5)
        except subprocess.TimeoutExpired:
            pass
        try:
            p.kill()
        except OSError:
            pass
        p.wait()
        listener.join(3)
        for f in (p.stdin, p.stdout, *(() if listener.is_alive() else (p.stderr,))):
            try:
                f.close()
            except OSError:
                pass


# What the window knows --------------------------------------------------------------------------------------------------


def cause(why):
    """What SSH said, in plain words and without any address: this goes to the page."""
    if why.startswith(NO_PYTHON):
        return t('It lets us in, but Python does not start there: not installed, or a key limited to one program.')
    for words, text in ((r'timed out|no route|unreachable|no answer', t('No answer: off, asleep, or not on this network.')), (r'refused', t('Its SSH server does not run.')),
                        (r'permission denied', t('It does not let us in: the key is not accepted.')), (r'resolve hostname', t('Its name is not known on this network.')),
                        (r'host key', t('Its fingerprint is unknown or has changed.'))):
        if re.search(words, why, re.I):
            return text
    return ''


def number(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


class Look(threading.Thread):
    """Asks one computer how it is doing, now and then, without ever making the window wait."""

    def __init__(self, computer, asked):
        super().__init__(daemon=True, name='computer ' + computer['name'])
        self.computer, self.asked, self.status, self.why, self.at, self.on = computer, asked, None, '', 0, True
        self.wake = threading.Event()

    def run(self):
        while self.on:
            try:
                self.status, self.why = ask(self.computer, 'status', frozen=25), ''
            except (Unreachable, Refused) as e:
                self.status, self.why = None, str(e)
            except Exception as e:  # this thread never stops on its own
                self.status, self.why = None, type(e).__name__
            self.at = time.time()
            self.wake.wait(LOST if not self.status else SEEN if self.asked() else UNSEEN)
            self.wake.clear()

    def stop(self):
        self.on = False
        self.wake.set()


class Computers:
    def __init__(self, asked=lambda: True, look=Look):
        self.asked, self.look, self.looks, self.sent = asked, look, [], {}

    def follow(self, settings):
        """The computers of the settings, no more, no less; none is ever called when they are switched off."""
        wanted = settings['computers'][:MOST] if settings['use_computers'] else []
        if [l.computer for l in self.looks] != wanted:
            for l in self.looks:
                l.stop()
            self.looks = [self.look(dict(c), self.asked) for c in wanted]
            for l in self.looks:
                l.start()

    def news(self, sent):
        """{name: ids of the jobs our rooms have there}: looked at again at once when that changes."""
        for l in self.looks:
            if self.sent.get(l.computer['name']) != sent.get(l.computer['name']):
                l.wake.set()
        self.sent = sent

    def state(self, settings, now):
        """For the page. No address: only the name the human gave."""
        self.follow(settings)
        if not settings['use_computers']:
            return [dict(name=c['name'], state='paused', cpu=None, memory=None, cores=0, used=0, jobs=[], why='') for c in settings['computers'][:MOST]]
        out = []
        for l in self.looks:
            s, name = l.status, l.computer['name']
            if not isinstance(s, dict):
                out.append(dict(name=name, state='off' if l.at else 'unknown', cpu=None, memory=None, cores=0, used=0, jobs=[], why=cause(l.why)))
                continue
            shift = l.at - s['now'] if number(s.get('now')) else 0  # its clock may be wrong
            share = lambda v: min(100, max(0, round(v))) if number(v) else None
            cores, free = (s[k] if number(s.get(k)) else 0 for k in ('cores', 'free'))
            jobs = [j for j in s['jobs'] if isinstance(j, dict) and j.get('state') in ('starting', 'running')] if isinstance(s.get('jobs'), list) else []
            out.append(dict(name=name, state='on', cpu=share(s.get('cpu')), memory=share(s.get('memory')), cores=cores, used=max(0, cores - free), why='',
                            jobs=[dict(id=str(j.get('id'))[:80], title=str(j.get('title') or t('Task'))[:160], room=str(j.get('session') or '')[:80], cores=j['cores'] if number(j.get('cores')) else 0,
                                       since=duration(max(0, now - j['sent'] - shift)) if number(j.get('sent')) else '') for j in jobs[:12]]))
        return out

    def close(self):
        for l in self.looks:
            l.stop()
        self.looks = []
