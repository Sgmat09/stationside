"""The other end of `remote.py`: this file runs on the other computer. Nothing is installed there but Python 3.9 or later.

Each request comes through SSH: the whole text of this file, then one line of JSON, then bytes if the request has some. The answer: one line that starts with
MARK, then bytes. A long command does not live in that connection: `runner` runs it on its own, in <base>/jobs/<id>, and the next requests ask how it goes.
A job is a folder: request.json (what is wanted), payload.tgz (files received), state.json, output.log (what the command shows), files/ (where it runs),
runner (held locked while its runner lives), stop (somebody wants it stopped), client (touched each time somebody asks for it).

Only the standard library, and nothing from the other files of Stationside: this one travels alone."""
import ctypes
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tarfile
import threading
import time
import uuid
import zlib

MARK = 'stationside:'
ALONE = __name__ == '__main__' and '__file__' in globals()  # the runner: kept in <base>, it reads this very file there
BASE = os.path.dirname(os.path.abspath(__file__)) if ALONE else os.path.abspath(os.path.expanduser(os.environ.get('STATIONSIDE_RELAY') or os.path.join('~', '.stationside-relay')))
JOBS = os.path.join(BASE, 'jobs')
ID = re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,79}')
WINDOWS = os.name == 'nt'
TRIES = 3                 # a job cut by a restart of the computer starts again from the beginning, that many times in all
KEPT = 3 * 86400          # results nobody came for
ORPHAN = 6 * 3600        # nobody asks for it any more: stopped
STARTING = 30             # seconds left to a runner to show up
PIECE = 1 << 20
MOST = 4 * PIECE          # of output, in one answer
ROOM = 1 << 30            # bytes that must stay free on the disk
NO_WINDOW = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


class Refused(Exception):
    """A no; cause: full, unknown, request, disk, busy."""

    def __init__(self, cause, text):
        super().__init__(text)
        self.cause = cause


# Files ------------------------------------------------------------------------------------------------------------------


def read_json(path):
    for _ in range(20):
        try:
            with open(path, encoding='utf-8') as f:
                d = json.load(f)
            return d if isinstance(d, dict) else None
        except (FileNotFoundError, NotADirectoryError, ValueError):
            return None
        except OSError:  # being replaced
            time.sleep(0.02)
    return None


def replace(a, b):
    for _ in range(60):
        try:
            return os.replace(a, b)
        except PermissionError:  # Windows: a reader or an antivirus holds it for an instant
            time.sleep(0.05)
    os.replace(a, b)


def write_json(path, d):
    temporary = f'{path}.{os.getpid()}.{threading.get_ident()}.tmp'
    try:
        with open(temporary, 'w', encoding='utf-8') as f:
            json.dump(d, f)
            f.flush()
            os.fsync(f.fileno())  # a power cut must not leave an empty file
        replace(temporary, path)
    except OSError:
        discard(temporary)
        raise


def discard(path):
    try:
        os.remove(path)
    except OSError:
        pass


def settle(folder, state):
    """Writes the end of a job, whatever happens: on a full disk, what it was made of goes first, then its results."""
    path = os.path.join(folder, 'state.json')
    for room in (lambda: discard(os.path.join(folder, 'payload.tgz')), lambda: delete(os.path.join(folder, 'files'))):
        try:
            return write_json(path, state)
        except OSError:
            room()
    try:
        write_json(path, dict(state, code=state['code'] or 1, why='full'))
    except OSError:  # its place is freed all the same
        discard(path)


def touch(path):
    with open(path, 'w') as f:
        f.write(str(time.time()))


def long(path):
    """Windows: a path of more than 260 characters, on a disk or on a network share."""
    path = os.path.abspath(path) if WINDOWS else path
    if not WINDOWS or path.startswith('\\\\?\\'):
        return path
    return '\\\\?\\UNC\\' + path[2:] if path.startswith('\\\\') else '\\\\?\\' + path


def _force(do, path, _):
    """A read-only file, or a file of a read-only folder (git makes some): made writable, then deleted."""
    for p in (os.path.dirname(path), path):
        try:
            if not os.path.islink(p):  # never what a link shows
                os.chmod(p, 0o700)
        except OSError:
            pass
    if do in (os.unlink, os.remove, os.rmdir):
        try:
            do(path)
        except (OSError, TypeError):
            pass  # delete() tries again


def delete(folder):
    for _ in range(6):
        shutil.rmtree(long(folder), **{'onexc' if sys.version_info >= (3, 12) else 'onerror': _force})
        if not os.path.exists(folder):
            return True
        time.sleep(0.3)
    return False


def inside(path, root):
    path, root = os.path.normcase(os.path.realpath(path)), os.path.normcase(os.path.realpath(root))
    return path == root or path.startswith(root.rstrip(os.sep) + os.sep)


def below(name, tops):
    """Is this relative name (with /) one of these, or in one of them? '' stands for everything."""
    return any(t in ('', name) or name.startswith(t + '/') for t in tops)


def pack(root, names, path, failed=None):
    """The files `names` (relative, with /) of root in a compressed archive. What a link shows outside of root never leaves: those names are given back.
    failed: a list for those that could not be read."""
    left, total = [], 0
    with tarfile.open(path, 'w:gz', compresslevel=1, dereference=True) as tar:
        for name in names:
            p = os.path.join(root, *name.split('/'))
            if os.path.islink(p) and not inside(p, root) or not inside(os.path.dirname(p), root):
                left.append(name)
                continue
            try:
                info = tar.gettarinfo(p, name)
                if info is None or not info.isfile():  # also a folder: a submodule, or a link to a folder
                    left.append(name)
                    continue
                info.uid = info.gid = 0
                info.uname = info.gname = ''
                info.type, info.linkname = tarfile.REGTYPE, ''  # the same file under two names: twice the content
                with open(p, 'rb') as f:
                    info.size = os.fstat(f.fileno()).st_size
                    if WINDOWS and f.read(2) == b'#!':
                        info.mode |= 0o111  # Windows does not know that a script can be run
                    while f.read(PIECE):  # a file that cannot be read to its end must not arrive in part
                        pass
                    f.seek(0)
                    content = _Exactly(f, info.size)
                    tar.addfile(info, content)
                total += info.size
                if content.bad:
                    raise OSError('changed while it was read')
            except FileNotFoundError:
                continue
            except OSError:
                left.append(name)
                if failed is not None:
                    failed.append(name)
    return total, left


class _Exactly:
    """A file that may be growing or shrinking while it is read: always the size that was announced."""

    def __init__(self, f, size):
        self.f, self.left, self.bad = f, size, False

    def read(self, n):
        n = min(n, self.left)
        try:
            data = b'' if self.bad else self.f.read(n)
        except OSError:  # the size was announced: the files after this one would be lost
            data, self.bad = b'', True
        self.left -= n
        return data + b'\0' * (n - len(data))


def walk(root, top):
    """Every file below root/top, relative to root, with /. Links to folders are not followed."""
    p = os.path.join(root, *top.split('/')) if top else root
    if not os.path.isdir(p):
        return [top] if os.path.lexists(p) else []
    out = []
    for d, folders, names in os.walk(p):
        names = names + [n for n in folders if os.path.islink(os.path.join(d, n))]  # told as not sent, by pack()
        out += [os.path.relpath(os.path.join(d, n), root).replace(os.sep, '/') for n in names]
    return sorted(out)


def unpack(path, root, tops=('',), failed=None):
    """Only ordinary files, only below root, only in `tops`: an archive from another computer is never trusted. Names that could not be written are given back;
    failed: a list for those that might be another time (file held by a program, disk full)."""
    left = []
    with tarfile.open(path, 'r:gz') as tar:
        for info in tar:
            parts = info.name.split('/')
            if not info.isfile() or any(p in ('', '.', '..') or '\\' in p or '\0' in p for p in parts) or WINDOWS and any(':' in p for p in parts) or not below(info.name, tops):
                left.append(info.name)
                continue
            p = os.path.join(root, *parts)
            try:
                os.makedirs(long(os.path.dirname(p)), exist_ok=True)
                if not inside(os.path.dirname(p), root):
                    raise OSError('outside')
                if os.path.islink(p):
                    os.remove(p)  # the link, not what it shows
                source = tar.extractfile(info)
                with open(long(p), 'wb') as f:
                    shutil.copyfileobj(source, f, PIECE)
                if not WINDOWS:
                    os.chmod(p, 0o755 if info.mode & 0o100 else 0o644)
                os.utime(long(p), (info.mtime, info.mtime))
            except OSError:
                left.append(info.name)
                if failed is not None:
                    failed.append(info.name)
    return left


class Lock:
    """One job accepted, or started again, at a time."""

    def __enter__(self):
        os.makedirs(BASE, exist_ok=True)
        self.path, end = os.path.join(BASE, 'lock'), time.monotonic() + 20
        self.f = open(self.path, 'a')
        while not hold(self.f):
            if time.monotonic() > end:
                self.f.close()
                raise Refused('busy', 'another request is being handled')
            time.sleep(0.05)
        return self

    def __exit__(self, *_):
        self.f.close()


def hold(f):
    """Locks an open file; the system lets go of it when the program ends, whatever happens to it."""
    try:
        if WINDOWS:
            import msvcrt
            f.seek(0)
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return True
    except OSError:
        return False


# The jobs ---------------------------------------------------------------------------------------------------------------


def folder_of(id):
    if not isinstance(id, str) or not ID.fullmatch(id):
        raise Refused('request', 'wrong job id')
    return os.path.join(JOBS, id)


def runs(folder):
    """Does the runner of this job live?"""
    try:
        with open(os.path.join(folder, 'runner'), 'a') as f:
            return not hold(f)
    except OSError:
        return False


def jobs():
    """[(id, request, state)], oldest first."""
    out = []
    for n in os.listdir(JOBS) if os.path.isdir(JOBS) else []:
        if ID.fullmatch(n):
            r, s = read_json(os.path.join(JOBS, n, 'request.json')), read_json(os.path.join(JOBS, n, 'state.json'))
            if r and s:
                out.append((n, r, s))
    return sorted(out, key=lambda x: x[1].get('sent', 0))


def used(known=None):
    return sum(r['cores'] for _, r, s in (jobs() if known is None else known) if s['state'] in ('starting', 'running'))


def offered(q):
    """Cores this computer lends: what the settings say, otherwise all but two."""
    n = q.get('offer')
    return max(1, min(os.cpu_count() or 1, n if isinstance(n, int) and n > 0 else (os.cpu_count() or 1) - 2))


def tidy():
    known = set()
    for n, r, s in jobs():
        known.add(n)
        if s['state'] == 'ended' and time.time() - s.get('ended', 0) > KEPT:
            delete(os.path.join(JOBS, n))
    for n in os.listdir(JOBS) if os.path.isdir(JOBS) else []:
        p = os.path.join(JOBS, n)
        if n not in known and time.time() - os.path.getmtime(p) > 86400:  # a transfer cut in the middle, a job half deleted
            delete(p)


def launch(folder):
    """The runner, on its own: it goes on when this connection ends."""
    program = os.path.join(BASE, 'relay-%08x.py' % zlib.crc32(SOURCE))
    if not os.path.exists(program):
        with open(program + '.tmp', 'wb') as f:
            f.write(SOURCE)
        replace(program + '.tmp', program)
    command = [sys.executable, program, os.path.basename(folder)]
    nothing = dict(stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, cwd=BASE)
    if not WINDOWS:
        return subprocess.Popen(command, start_new_session=True, **nothing)
    # The SSH server of Windows ends all that a connection started. 0x01000000: out of its reach, when it allows it; otherwise Windows itself starts the program.
    try:
        return subprocess.Popen(command, creationflags=0x01000000 | 0x00000200 | NO_WINDOW, **nothing)
    except OSError:
        env = dict(os.environ, STATIONSIDE_LINE=subprocess.list2cmdline(command))
        r = subprocess.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', "$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ShowWindow = [uint16]0};"
                            "$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine = $env:STATIONSIDE_LINE; ProcessStartupInformation = $s};"
                            "if ($null -eq $r -or $r.ReturnValue -ne 0) { exit 1 }"],
                           env=env, stdin=subprocess.DEVNULL, capture_output=True, creationflags=NO_WINDOW)
        if r.returncode:
            subprocess.Popen(command, creationflags=0x00000200 | NO_WINDOW, **nothing)


def check(folder, state, request):
    """A job whose runner is gone (computer restarted, program killed) starts again, or ends there."""
    if state['state'] == 'ended' or state['state'] == 'starting' and 0 <= time.time() - state.get('since', 0) < STARTING or runs(folder):
        return state
    with Lock():
        state = read_json(os.path.join(folder, 'state.json')) or state
        if state['state'] == 'ended' or state['state'] == 'starting' and 0 <= time.time() - state.get('since', 0) < STARTING or runs(folder):
            return state
        end_family(state)
        if request.get('once') or state['tries'] >= TRIES or os.path.exists(os.path.join(folder, 'stop')):
            state = dict(state, state='ended', code=1, why='stopped' if os.path.exists(os.path.join(folder, 'stop')) else 'cut', ended=time.time())
            settle(folder, state)
        else:
            again = dict(state='starting', since=time.time(), tries=state['tries'] + 1)
            try:
                write_json(os.path.join(folder, 'state.json'), again)
            except OSError:
                state = dict(state='ended', tries=state['tries'], code=1, why='full', ended=time.time())
                settle(folder, state)
            else:
                state = again
                launch(folder)
    return state


def born(pid):
    """Something that never changes for a program, and differs when its number is given to another one."""
    try:
        with open(f'/proc/{pid}/stat', 'rb') as f:
            return f.read().rsplit(b')', 1)[1].split()[19].decode()
    except (OSError, IndexError):
        pass
    try:
        return subprocess.run(['ps', '-o', 'lstart=', '-p', str(pid)], stdin=subprocess.DEVNULL, capture_output=True, text=True).stdout.strip()
    except OSError:
        return ''


def end_family(state):
    """What a killed runner left behind (never on Windows: there, all of it ends with the runner)."""
    pid = state.get('pid')
    if not WINDOWS and isinstance(pid, int) and pid > 1 and state.get('born') and state['born'] == born(pid):
        try:
            os.killpg(pid, signal.SIGKILL)
        except OSError:
            pass


# The requests -----------------------------------------------------------------------------------------------------------


def do_status(q, _):
    os.makedirs(JOBS, exist_ok=True)
    tidy()
    known = [(n, r, check(os.path.join(JOBS, n), s, r)) for n, r, s in jobs()]
    offer, cpu, memory = offered(q), load(), memory_used()
    return dict(system='windows' if WINDOWS else 'mac' if sys.platform == 'darwin' else 'linux', python='%d.%d' % sys.version_info[:2], cores=offer,
                free=max(0, offer - used(known)), cpu=cpu, memory=memory, room=shutil.disk_usage(BASE).free, now=time.time(),
                jobs=[dict(id=n, title=r.get('title', ''), session=r.get('session', ''), cores=r['cores'], sent=r['sent'], state=s['state'], ended=s.get('ended'), code=s.get('code'))
                      for n, r, s in known])


def do_send(q, stdin):
    r = q.get('job')
    folder = folder_of(r.get('id') if isinstance(r, dict) else None)
    words = lambda v: isinstance(v, list) and all(isinstance(x, str) for x in v)
    if not words(r.get('command')) or not r['command'] or not words(r.get('out')) or not words(r.get('folders')) or not isinstance(r.get('env'), dict) or not isinstance(q.get('bytes'), int):
        raise Refused('request', 'the job is not described as it should be')
    os.makedirs(JOBS, exist_ok=True)
    tidy()
    offer = offered(q)
    r['cores'] = max(1, min(offer, r['cores'])) if isinstance(r.get('cores'), int) and r['cores'] > 0 else offer
    if shutil.disk_usage(BASE).free < 4 * q['bytes'] + ROOM:
        raise Refused('disk', 'its disk is almost full')

    def place():
        if not os.path.exists(folder) and offer - used() < r['cores']:
            raise Refused('full', 'all its cores are taken')
    place()  # before the bytes: they may take a while
    temporary = os.path.join(JOBS, '.' + uuid.uuid4().hex)
    os.makedirs(temporary)
    try:
        receive(stdin, q['bytes'], os.path.join(temporary, 'payload.tgz'))
        with Lock():
            if os.path.exists(folder):  # sent twice, its first answer was lost
                delete(temporary)
                return dict(id=r['id'])
            place()
            r['sent'] = time.time()
            write_json(os.path.join(temporary, 'request.json'), r)
            write_json(os.path.join(temporary, 'state.json'), dict(state='starting', since=time.time(), tries=1))
            touch(os.path.join(temporary, 'client'))
            replace(temporary, folder)
            launch(folder)
    except BaseException:
        delete(temporary)
        raise
    return dict(id=r['id'])


def receive(stdin, n, path):
    """The bytes announced, no more, no less: a connection cut in the middle is never taken for a whole file."""
    with open(path, 'wb') as f:
        while n:
            piece = stdin.read(min(PIECE, n))
            if not piece:
                raise Refused('cut', 'the transfer was cut')
            f.write(piece)
            n -= len(piece)


def do_follow(q, _):
    """The state of a job and what it has shown since `read`. Waits a little when there is nothing new: fewer connections, faster news."""
    folder = folder_of(q.get('id'))
    request, until = read_json(os.path.join(folder, 'request.json')), time.monotonic() + min(30, float(q.get('wait') or 0))
    if not request:
        raise Refused('unknown', 'this job is no longer there')
    touch(os.path.join(folder, 'client'))
    while True:
        state = read_json(os.path.join(folder, 'state.json'))
        if not state:
            raise Refused('unknown', 'this job is no longer there')
        state = check(folder, state, request)
        read, data, size = int(q.get('read') or 0) if q.get('tries') == state['tries'] else 0, b'', 0
        if state['state'] != 'starting':
            try:
                with open(os.path.join(folder, 'output.log'), 'rb') as f:
                    size = os.fstat(f.fileno()).st_size
                    f.seek(read)
                    data = f.read(MOST)
            except OSError:
                pass
        if data or state['state'] == 'ended' or q.get('tries') != state['tries'] or time.monotonic() >= until:
            return dict(state=state['state'], tries=state['tries'], code=state.get('code'), why=state.get('why', ''), start=read, bytes=len(data), more=read + len(data) < size), data
        time.sleep(0.4)


def do_fetch(q, _):
    """The results: what is in the folders asked for with --out."""
    folder = folder_of(q.get('id'))
    request, state = read_json(os.path.join(folder, 'request.json')), read_json(os.path.join(folder, 'state.json'))
    if not request or not state:
        raise Refused('unknown', 'this job is no longer there')
    if state['state'] != 'ended':
        raise Refused('busy', 'this job is not over')
    touch(os.path.join(folder, 'client'))
    root, path = os.path.join(folder, 'files'), os.path.join(folder, 'results.tgz')
    names = sorted({n for top in request['out'] for n in walk(root, top)}) if os.path.isdir(root) else []
    sent = read_json(os.path.join(folder, 'sent.json')) or {}
    names = [n for n in names if n not in sent or sent[n] != stamp(os.path.join(root, *n.split('/')))]  # what it did not touch may have changed at home meanwhile
    failed = []
    _, left = pack(root, names, path, failed)
    return dict(files=len(names) - len(left), left=left[:50], failed=len(failed), bytes=os.path.getsize(path)), open(path, 'rb')


def stamp(path):
    try:
        s = os.stat(long(path))
        return [s.st_size, s.st_mtime_ns]
    except OSError:
        return None


def do_stop(q, _):
    folder = folder_of(q.get('id'))
    request = read_json(os.path.join(folder, 'request.json'))
    if not request:
        raise Refused('unknown', 'this job is no longer there')
    touch(os.path.join(folder, 'stop'))
    end = time.monotonic() + 15
    while True:
        state = read_json(os.path.join(folder, 'state.json')) or {}
        state = check(folder, state, request) if state else dict(state='ended')
        if state['state'] == 'ended' or time.monotonic() > end:
            return dict(stopped=state['state'] == 'ended')
        time.sleep(0.2)


def do_clean(q, _):
    folder = folder_of(q.get('id'))
    if runs(folder):
        raise Refused('busy', 'this job is not over')
    return dict(gone=not os.path.exists(folder) or delete(folder))


def do_leave(q, _):
    """Takes away everything Stationside put on this computer."""
    if any(check(os.path.join(JOBS, n), s, r)['state'] != 'ended' for n, r, s in jobs()):
        raise Refused('busy', 'a job is still running there')
    return dict(gone=not os.path.exists(BASE) or delete(BASE))


def load():
    """Load of the processors, 0 to 100, over a quarter of a second."""
    def times():
        if WINDOWS:
            v = [ctypes.c_uint64() for _ in range(3)]
            ctypes.windll.kernel32.GetSystemTimes(*map(ctypes.byref, v))
            idle, kernel, user = (x.value for x in v)
            return idle, kernel + user
        with open('/proc/stat') as f:
            v = [int(x) for x in f.readline().split()[1:9]]
        return v[3] + v[4], sum(v)
    try:
        if sys.platform == 'darwin':
            out = subprocess.run(['ps', '-A', '-o', '%cpu='], stdin=subprocess.DEVNULL, capture_output=True, text=True).stdout
            return min(100, round(sum(float(x.replace(',', '.')) for x in out.split()) / (os.cpu_count() or 1)))
        a = times()
        time.sleep(0.25)
        b = times()
        return round(100 * (1 - (b[0] - a[0]) / (b[1] - a[1]))) if b[1] > a[1] else 0
    except (OSError, ValueError, IndexError):
        return None


def memory_used():
    """0 to 100, or None."""
    try:
        if WINDOWS:
            class Status(ctypes.Structure):
                _fields_ = [('length', ctypes.c_uint32), ('load', ctypes.c_uint32)] + [(f'v{i}', ctypes.c_uint64) for i in range(7)]
            s = Status(length=ctypes.sizeof(Status))
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(s))
            return int(s.load)
        if sys.platform == 'darwin':
            out = subprocess.run(['memory_pressure', '-Q'], stdin=subprocess.DEVNULL, capture_output=True, text=True).stdout
            m = re.search(r'free percentage:\s*(\d+)', out)
            return 100 - int(m.group(1)) if m else None
        with open('/proc/meminfo') as f:
            v = {l.split(':')[0]: int(l.split()[1]) for l in f}
        return round(100 * (1 - v['MemAvailable'] / v['MemTotal']))
    except (OSError, ValueError, KeyError, ZeroDivisionError):
        return None


REQUESTS = dict(status=do_status, send=do_send, follow=do_follow, fetch=do_fetch, stop=do_stop, clean=do_clean, leave=do_leave)


def desk():
    stdin, stdout = sys.stdin.buffer, sys.stdout.buffer

    def answer(d, body=b''):
        stdout.write(('\n' + MARK + json.dumps(d) + '\n').encode('ascii'))
        if isinstance(body, bytes):
            stdout.write(body)
        else:
            with body:
                shutil.copyfileobj(body, stdout, PIECE)
        stdout.flush()
    try:
        try:
            q = json.loads(stdin.readline(1_000_000))
            what = REQUESTS[q['ask']]
        except (ValueError, KeyError, TypeError):
            raise Refused('request', 'request not understood')
        r = what(q, stdin)
        answer(dict(r[0], ok=True), r[1]) if isinstance(r, tuple) else answer(dict(r, ok=True))
    except Refused as e:
        answer(dict(ok=False, cause=e.cause, error=str(e)))
    except Exception as e:
        answer(dict(ok=False, cause='failure', error=f'{type(e).__name__}: {e}'))


# The runner -------------------------------------------------------------------------------------------------------------


def tie():
    """Windows: whatever happens to this program, all that it started ends with it."""
    class Limits(ctypes.Structure):
        _fields_ = [('times', ctypes.c_int64 * 2), ('flags', ctypes.c_uint32), ('sizes', ctypes.c_size_t * 2), ('active', ctypes.c_uint32), ('affinity', ctypes.c_size_t),
                    ('priority', ctypes.c_uint32), ('scheduling', ctypes.c_uint32), ('io', ctypes.c_uint64 * 6), ('memory', ctypes.c_size_t * 4)]
    k = ctypes.WinDLL('kernel32')
    k.CreateJobObjectW.restype = k.GetCurrentProcess.restype = ctypes.c_void_p
    k.CreateJobObjectW.argtypes = [ctypes.c_void_p] * 2
    k.SetInformationJobObject.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p, ctypes.c_uint32]
    k.AssignProcessToJobObject.argtypes = [ctypes.c_void_p] * 2
    group, limits = k.CreateJobObjectW(None, None), Limits(flags=0x2000)  # ended when its last handle closes, that is with us
    return bool(group and k.SetInformationJobObject(group, 9, ctypes.byref(limits), ctypes.sizeof(limits)) and k.AssignProcessToJobObject(group, k.GetCurrentProcess()))


def prepare(command, where):
    """What to start for this command, here."""
    first = command[0]
    if re.fullmatch(r'python(3(\.\d+)?)?(\.exe)?|py', first):
        command = [sys.executable, *command[1:]]  # its name changes from one computer to the next
    if WINDOWS:
        if os.path.dirname(command[0]):  # a program of the project, or a full path
            first = os.path.normpath(os.path.join(where, command[0]))
            return [shutil.which(first) or first, *command[1:]]
        return [shutil.which(command[0], path=where + os.pathsep + os.environ.get('PATH', '')) or command[0], *command[1:]]
    shell = os.environ.get('SHELL') or '/bin/sh'
    if os.path.basename(shell) not in ('sh', 'bash', 'zsh', 'dash', 'ksh'):
        shell = '/bin/sh'
    return [shell, '-lc', 'cd "$0" && exec "$@"', where, *command]  # as in a terminal: the tools added by the profile are found


def runner(id):
    folder = folder_of(id)
    held, end = open(os.path.join(folder, 'runner'), 'a'), time.monotonic() + 10
    while not hold(held):  # somebody is only looking whether we live, or another runner does
        if time.monotonic() > end:
            return
        time.sleep(0.05)
    request, state = read_json(os.path.join(folder, 'request.json')), read_json(os.path.join(folder, 'state.json'))
    if not request or not state or state['state'] == 'ended':
        return
    path = os.path.join(folder, 'state.json')

    def over(code, why=''):
        settle(folder, dict(state='ended', tries=state['tries'], code=code, why=why, ended=time.time()))
    if WINDOWS:
        tie()
    root, program = os.path.join(folder, 'files'), None
    with open(os.path.join(folder, 'output.log'), 'wb', buffering=0) as log:
        try:
            delete(root)
            os.makedirs(root)
            for n in unpack(os.path.join(folder, 'payload.tgz'), root)[:20]:
                log.write(f'(not written on this computer: {n})\n'.encode('utf-8', 'replace'))
            write_json(os.path.join(folder, 'sent.json'), {n: stamp(os.path.join(root, *n.split('/'))) for n in walk(root, '')})
            for n in request['folders']:
                os.makedirs(os.path.join(root, *[p for p in n.split('/') if p not in ('', '.', '..')]), exist_ok=True)
            where = os.path.join(root, *[p for p in str(request.get('where') or '').split('/') if p not in ('', '.', '..')])
            env = dict(os.environ, PYTHONUNBUFFERED='1', PYTHONIOENCODING='utf-8', STATIONSIDE_JOB=id, **{str(k): str(v) for k, v in request['env'].items()})
            env.pop('STATIONSIDE_LINE', None)
            program = subprocess.Popen(prepare(request['command'], where), cwd=where, env=env, stdin=subprocess.DEVNULL, stdout=log, stderr=subprocess.STDOUT,
                                       **(dict(creationflags=NO_WINDOW) if WINDOWS else dict(start_new_session=True)))
            state = dict(state='running', tries=state['tries'], pid=program.pid, born='' if WINDOWS else born(program.pid), since=time.time())
            write_json(path, state)
            while program.poll() is None:
                if os.path.exists(os.path.join(folder, 'stop')):
                    return end_all(program, over, 'stopped')
                try:
                    if time.time() - os.path.getmtime(os.path.join(folder, 'client')) > ORPHAN:
                        return end_all(program, over, 'forgotten')
                except OSError:
                    pass
                time.sleep(0.3)
            end_all(program, over, '', program.returncode)
        except Exception as e:
            try:
                log.write(f'{type(e).__name__}: {e}\n'.encode('utf-8', 'replace'))
            except OSError:
                pass  # disk full
            end_all(program, over, 'failure', 127 if isinstance(e, FileNotFoundError) else 1)


def end_all(program, over, why, code=1):
    if program and not WINDOWS:
        for s in (signal.SIGTERM, signal.SIGKILL) if program.poll() is None else (signal.SIGKILL,):
            try:
                os.killpg(program.pid, s)
                program.wait(5)
            except (OSError, subprocess.TimeoutExpired):
                pass
    over(code if code >= 0 else 128 - code, why)
    os._exit(0)  # Windows: and what is left of its family with it


if __name__ == '__main__':
    if ALONE:
        runner(sys.argv[1])
    else:
        desk()  # SOURCE: the text of this file, kept by the line that read it
