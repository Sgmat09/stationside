#!/usr/bin/env python3
"""Runs a command on another computer of the human, and brings its results back. When none is free, it runs here: the answer is the same.

  python remote.py run --title "Test suite" -- python -m pytest -q
  python remote.py run --out results --cores 4 --on tower -- python simulate.py --years 10
  python remote.py status            the computers, what runs there
  python remote.py follow JOB        takes up a job again (after exit code 75)
  python remote.py stop JOB          stops a job
  python remote.py add tower alex@192.168.1.20 [--cores N] [--python PROGRAM]
  python remote.py check | remove tower

What leaves: the files git knows and the new ones it does not ignore, or only what --send gives. What comes back: the output, the exit code, and what is in the
folders or files given with --out. Exit codes: that of the command; 75: no news of that computer any more (follow); 130: stopped. docs/REMOTE.md explains all."""
import argparse
import os
import secrets
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engine import computers, config, relay, reports  # noqa: E402
from engine.computers import Refused, Unreachable, ask  # noqa: E402

LOST = 1800                # seconds without news before giving up following
BIGGEST = 4 << 30          # more than that is surely a mistake: say what to send
NOT_THERE = 75


class Wrong(Exception):
    """Something to say to whoever typed the command."""


def say(text):
    print(f'remote.py: {text}', file=sys.stderr, flush=True)


# What leaves ------------------------------------------------------------------------------------------------------------


def git(where, *words):
    try:
        r = subprocess.run(['git', *words], cwd=where, stdin=subprocess.DEVNULL, capture_output=True, creationflags=computers.NO_WINDOW)
    except OSError:
        return None
    return r.stdout if r.returncode == 0 else None


def root_of(here):
    top = git(here, 'rev-parse', '--show-toplevel')
    top = top and top.decode('utf-8', 'surrogateescape').rstrip('\r\n')
    return os.path.realpath(top) if top and os.path.isdir(top) else None


def relative(path, here, root, what):
    full = os.path.normpath(os.path.join(here, path))
    name = os.path.relpath(full, root).replace(os.sep, '/')
    if name == '..' or name.startswith('../') or os.path.isabs(name) or not relay.inside(full, root):
        raise Wrong(f'{what} {path}: it must be inside {root}')
    return '' if name == '.' else name


def chosen(here, send):
    """(root, names): the files that leave."""
    root = root_of(here)
    if send:
        root = root or here
        return root, sorted({n for p in send for n in relay.walk(root, relative(p, here, root, '--send')) if '.git' not in n.split('/')})
    if not root:
        raise Wrong('this folder is not a git repository: say what to send with --send (for example --send .)')
    listed = git(root, 'ls-files', '-co', '--exclude-standard', '-z')
    if listed is None:
        raise Wrong('git could not list the files: say what to send with --send')
    return root, sorted({n for n in listed.decode('utf-8', 'surrogateescape').split('\0') if n})


def weight(root, names):
    total = 0
    for n in names:
        try:
            total += os.path.getsize(os.path.join(root, n))
        except OSError:
            pass
    return total


# Following --------------------------------------------------------------------------------------------------------------


def show(data):
    out = getattr(sys.stdout, 'buffer', None)
    try:
        (out or sys.stdout).write(data if out else data.decode('utf-8', 'replace'))
        sys.stdout.flush()
    except (OSError, ValueError):
        pass  # nobody reads any more: the work goes on


def follow(computer, id, teller, root, out, title, ended):
    """Until the job ends there: its output, then its results. Returns its exit code. ended: a list, no longer empty once it has ended."""
    tries, read, heard, waits = None, 0, time.monotonic(), 0
    while True:
        try:
            r = ask(computer, 'follow', id=id, tries=tries, read=read, wait=20)
        except Unreachable as e:
            if time.monotonic() - heard > LOST:
                say(f'no news of {computer["name"]} for {LOST // 60} minutes ({e}). The job may still run there: python remote.py follow {id}')
                teller.end('failed', f'No news of {computer["name"]}')
                return NOT_THERE
            if not waits:
                say(f'{computer["name"]} does not answer ({e}), trying again')
            waits += 1
            teller.alive()
            time.sleep(min(60, 3 * waits))
            continue
        except Refused as e:
            if e.cause != 'unknown':
                time.sleep(3)
                if time.monotonic() - heard > LOST:
                    raise
                continue
            forget(id)
            say(f'{computer["name"]} no longer has this job')
            teller.end('failed', str(e))
            return 1
        heard, waits = time.monotonic(), 0
        if r['tries'] != tries:
            if tries is not None:
                say(f'{computer["name"]} was restarted: the job starts again from the beginning')
            tries, read = r['tries'], 0
        if r['data']:
            read = r['start'] + len(r['data'])
            show(r['data'])
            teller.output(r['data'])
        teller.alive()
        if r['state'] == 'ended' and not r.get('more'):
            break
    ended.append(True)
    code = r['code'] if isinstance(r.get('code'), int) else 1
    if r['why'] == 'stopped':
        code = 130
        say('the job was stopped')
    if r['why'] in ('cut', 'forgotten', 'full'):
        say({'cut': f'{computer["name"]} was restarted too many times during this job', 'forgotten': 'stopped there: nobody had asked for it for hours',
             'full': f'the disk of {computer["name"]} is full: the results are lost'}[r['why']])
    elif code == 127:
        say(f'the command was not found on {computer["name"]}: install it there, or choose the system with --os')
    fetched = not out or bring(computer, id, root, out)
    if fetched:
        forget(id)
        try:
            ask(computer, 'clean', id=id)
        except (Unreachable, Refused):
            pass  # it cleans by itself after a few days
    else:
        code = code or 1
    teller.over(code, '' if fetched else 'its results did not come back')
    return code


def bring(computer, id, root, out):
    """The results, in the folders of --out and nowhere else."""
    folder = tempfile.mkdtemp(prefix='stationside-')
    try:
        path = os.path.join(folder, 'results.tgz')
        for n in range(5):
            try:
                r = ask(computer, 'fetch', into=path, id=id)
                break
            except Unreachable as e:
                if n == 4:
                    say(f'the results could not be brought back ({e}). They stay there for three days: python remote.py follow {id}')
                    return False
                time.sleep(5 * (n + 1))
        failed, unread = [], r.get('failed') or 0
        left = relay.unpack(path, root, out, failed)
        for n in [*r.get('left', []), *left][:10]:
            say(f'not brought back: {n}')
        say(f'{r["files"] - len(left)} files brought back from {computer["name"]}')
        if failed or unread:  # held open by a program, disk full…: the only copy is there
            say(f'{len(failed) + unread} could not be read there or written here. The results stay on {computer["name"]} for three days: python remote.py follow {id}')
            return False
        return True
    except (Refused, OSError, EOFError, relay.tarfile.TarError) as e:
        say(f'the results could not be brought back: {e}')
        return False
    finally:
        shutil.rmtree(folder, ignore_errors=True)


def away(id=None):
    home = config.home(config.load())
    return os.path.join(home, 'away', id + '.json') if id else os.path.join(home, 'away')


def tidy():
    """Jobs sent so long ago that nothing of them is left there."""
    try:
        for n in os.listdir(away()):
            p = os.path.join(away(), n)
            if time.time() - os.path.getmtime(p) > 7 * 86400:
                os.remove(p)
    except OSError:
        pass


def forget(id):
    try:
        os.remove(away(id))
    except OSError:
        pass


def warn(settings):
    for x in settings['problems']:
        say(x)


# The commands -----------------------------------------------------------------------------------------------------------


def linked(settings, on=None):
    warn(settings)
    if on and not any(c['name'].lower() == on.lower() for c in settings['computers']):
        raise Wrong(f'no computer is called {on} here (python remote.py status)')
    return [c for c in settings['computers'] if not on or c['name'].lower() == on.lower()]


def looks(those):
    """The state of each one, all asked at the same time: [(computer, status or None, why)]."""
    out = [(c, None, '') for c in those]

    def one(n, c):
        try:
            out[n] = (c, ask(c, 'status', frozen=25), '')
        except (Unreachable, Refused) as e:
            out[n] = (c, None, str(e))
    threads = [threading.Thread(target=one, args=x, daemon=True) for x in enumerate(those)]
    for x in threads:
        x.start()
    for x in threads:
        x.join()
    return out


def go(those, job, path, system, to):
    """Sends the job to the first computer that takes it. (computer or None, why nobody took it). to: ends with the computer that may have it."""
    no = []
    for computer, status, why in looks(those):
        name = computer['name']
        if not status:
            no.append(f'{name} does not answer ({why})')
        elif system and status['system'] != system:
            no.append(f'{name} runs {status["system"]}')
        elif status['free'] < (min(job['cores'], status['cores']) if job['cores'] else status['cores']):
            no.append(f'{name} is busy')
        else:
            to.append(computer)
            for n in range(3):
                try:
                    ask(computer, 'send', body=path, job=job)
                    return computer, ''
                except Refused as e:
                    no.append(f'{name}: {e}')
                    to.clear()
                    break
                except Unreachable as e:  # it may have taken it all the same: the same number again, never twice the same job
                    why = e
                    time.sleep(2)
            else:  # and never on a second computer either
                no.append(f'{name}: {why}')
                break
    return None, ', '.join(no)


def run(o, command):
    settings, here = config.load(), os.path.realpath(os.getcwd())
    title = o.title or ' '.join(command)[:80]
    id = 'r' + time.strftime('%m%d-%H%M%S-') + secrets.token_hex(3)
    session = o.id or os.environ.get('STATIONSIDE_ID') or os.environ.get('CLAUDE_CODE_SESSION_ID') or ''
    teller = reports.Teller(config.home(settings), session, title, task=id, name=o.name, kind=o.kind,
                            within='claude_code' if session and session == os.environ.get('CLAUDE_CODE_SESSION_ID') else '')
    those = linked(settings, o.on)
    if not those or not settings['use_computers']:
        say('no other computer is linked, it runs here' if not those else 'the other computers are switched off in the options, it runs here')
        return at_home(command, teller)
    root, names = chosen(here, o.send)
    out = [relative(p, here, root, '--out') for p in o.out or []]
    if '' in out:
        raise Wrong('--out must be a folder or a file inside the project, not the whole project')
    if weight(root, names) > BIGGEST:
        raise Wrong(f'{weight(root, names) / (1 << 30):.1f} GB to send: choose what is needed with --send')
    env = {}
    for e in o.env or []:
        k, given, v = e.partition('=')
        if given or k in os.environ:
            env[k] = v if given else os.environ[k]
    folders = sorted({n if os.path.isdir(os.path.join(root, n)) or p.endswith(('/', '\\')) else n.rpartition('/')[0] for n, p in zip(out, o.out or [])} | {relative('.', here, root, '')})
    job = dict(id=id, title=title, session=session, command=command, where=relative('.', here, root, ''), out=out, folders=folders, env=env, cores=o.cores or 0)
    system = {'win32': 'windows', 'darwin': 'mac'}.get(sys.platform, 'linux') if o.os == 'same' else o.os
    remember = lambda c: config.write_json(away(id), dict(computer=c['name'], root=root, out=out, title=title, session=session, within=teller.within, date=time.time()))
    tidy()
    folder, to = tempfile.mkdtemp(prefix='stationside-'), []
    try:
        path = os.path.join(folder, 'payload.tgz')
        _, left = relay.pack(root, names, path)
        for n in left[:10]:
            say(f'not sent: {n}')
        waiting = False
        while True:
            computer, why = go(those, job, path, system, to)
            if computer or to or not o.wait:
                break
            if not waiting:
                waiting = True
                say(f'{why}: waiting')
            teller.tell(state='running', detail=why)
            time.sleep(20)
    except KeyboardInterrupt:
        if to:
            remember(to[0])
            stop(to[0], id)
        teller.end('failed', 'Stopped')
        return 130
    finally:
        shutil.rmtree(folder, ignore_errors=True)
    if not computer and to:
        remember(to[0])
        say(f'the job may have started on {to[0]["name"]} all the same: python remote.py stop {id}')
    if not computer:
        say(f'{why}: it runs here')
        return at_home(command, teller)
    say(f'job {id} on {computer["name"]}' + (f', from {len(names) - len(left)} files' if names else ''))
    teller.on = computer['name']
    remember(computer)
    teller.tell(state='running', progress=None, detail='')
    return watched(computer, id, teller, root, out, title)


def watched(computer, id, teller, root, out, title):
    if os.name != 'nt':
        signal.signal(signal.SIGTERM, signal.SIG_DFL)  # a kill ends this command only: the job goes on there
    ended = []
    try:
        return follow(computer, id, teller, root, out, title, ended)
    except KeyboardInterrupt:
        if ended:
            say(f'the job is over, its results stay on {computer["name"]} for three days: python remote.py follow {id}')
        else:
            stop(computer, id)
        teller.end('failed', 'Stopped')
        return 130


def stop(computer, id):
    say(f'stopping the job on {computer["name"]}')
    for _ in range(3):
        try:
            ask(computer, 'stop', id=id)
            ask(computer, 'clean', id=id)
            return forget(id)
        except Refused as e:
            return forget(id) if e.cause == 'unknown' else None
        except Unreachable:
            time.sleep(1)
    say(f'it could not be stopped: python remote.py stop {id}')


def at_home(command, teller):
    try:
        return teller.run(command)
    except KeyboardInterrupt:
        teller.end('failed', 'Stopped')
        return 130


def known(id):
    if not relay.ID.fullmatch(id):
        raise Wrong('wrong job id')
    d = config.read_json(away(id))
    if not d or not isinstance(d.get('root'), str) or not isinstance(d.get('out'), list):
        raise Wrong(f'no job {id} was sent from here (python remote.py status)')
    c = linked(config.load(), str(d.get('computer')))[0]
    return c, d


def status(o=None):
    settings = config.load()
    warn(settings)
    if not settings['computers']:
        print('No other computer is linked. docs/REMOTE.md says how to add one.')
        return 0
    if not settings['use_computers']:
        print('Switched off in the options: everything runs here.')
    bad = 0
    for c, s, why in looks(settings['computers']):
        if not s:
            bad += 1
            print(f'{c["name"]}: no answer ({why})')
            continue
        load = ', '.join(f'{k} {s[v]} %' for k, v in (('processor', 'cpu'), ('memory', 'memory')) if s.get(v) is not None)
        print(f'{c["name"]}: {s["system"]}, Python {s["python"]}, {s["free"]} of {s["cores"]} cores free' + (f', {load}' if load else '') + f', {s["room"] >> 30} GB left on its disk')
        for j in s['jobs']:
            print(f'  {j["id"]}  {j["title"]}  ' + ('running' if j['state'] != 'ended' else f'ended, exit code {j["code"]}'))
    return 1 if bad and o and o.what == 'check' else 0


def add(o):
    c = dict(name=o.name, ssh=o.address)
    if o.cores:
        c['cores'] = o.cores
    tried, path = [o.python] if o.python else ['python3', 'python', 'py'], config.path_of_settings()
    if o.python and not config.PYTHON.fullmatch(o.python):
        raise Wrong('--python takes a path without spaces; on Windows, the short one: C:/PROGRA~1/Python313/python.exe')
    if not config.good_computers([dict(c, python=tried[0])]):
        raise Wrong('a name is made of letters, digits, spaces, . _ -; an address looks like alex@192.168.1.20 or is a name of ~/.ssh/config')
    settings = config.load()
    if not settings['computers'] and (relay.read_json(path) or {}).get('computers'):
        raise Wrong('the setting `computers` of settings.json is wrong: correct it first, it would be lost')
    if any(x['name'].lower() == o.name.lower() for x in settings['computers']):
        raise Wrong(f'{o.name} is already linked (python remote.py remove {o.name})')
    for program in tried:
        try:
            s = ask(dict(c, python=program), 'status', frozen=25)
            break
        except Unreachable as e:
            if e.refused:
                raise Wrong(f'{o.address} does not let us in: {e}\nFirst make “ssh {o.address}” work by hand without a password (docs/REMOTE.md).')
            why = e
    else:
        raise Wrong(f'{o.address} lets us in, but: {why}\nInstall Python 3.9 or later there, or give its full path with --python. The key must be allowed to run any command.')
    c['python'] = program
    config.change(settings, dict(computers=[*settings['computers'], c], use_computers=True), path, by_hand=True)
    print(f'{o.name} is linked: {s["system"]}, {s["cores"]} cores lent. Try: python remote.py run --on {o.name} --send . -- python --version')
    return 0


def remove(o):
    settings, c = config.load(), linked(config.load(), o.name)[0]
    try:
        if not ask(c, 'leave')['gone']:
            say('part of the folder .stationside-relay could not be deleted there: delete it by hand')
    except Refused as e:
        raise Wrong(str(e))
    except Unreachable as e:
        say(f'it does not answer ({e}): the folder .stationside-relay stays there, delete it by hand')
    config.change(settings, dict(computers=[x for x in settings['computers'] if x is not c and x['name'] != c['name']]), by_hand=True)
    print(f'{c["name"]} is no longer linked.')
    return 0


def main():
    words, command = sys.argv[1:], []
    if '--' in words:
        k = words.index('--')
        words, command = words[:k], words[k + 1:]
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    of = p.add_subparsers(dest='what', required=True, metavar='run|status|follow|stop|add|check|remove')
    r = of.add_parser('run', help='run a command there')
    r.add_argument('--title', help='what it is, in a few words, for the window')
    r.add_argument('--out', action='append', metavar='PATH', help='folder or file to bring back (may be repeated)')
    r.add_argument('--send', action='append', metavar='PATH', help='send only this folder or file, even ignored by git (may be repeated)')
    r.add_argument('--cores', type=int, help='cores it uses; without it, all those lent, so one job at a time')
    r.add_argument('--on', metavar='NAME', help='only this computer')
    r.add_argument('--os', choices=('windows', 'linux', 'mac', 'same'), help='only this system; same: that of this computer')
    r.add_argument('--env', action='append', metavar='NAME[=VALUE]', help='a variable to give to the command (may be repeated)')
    r.add_argument('--wait', action='store_true', help='wait for a free computer instead of running here')
    r.add_argument('--id', help='your session in the window (as in report.py)')
    r.add_argument('--name', help='its name, if it is not there yet')
    r.add_argument('--kind', choices=reports.KINDS)
    of.add_parser('status', help='the computers and what runs there')
    of.add_parser('check', help='the same; exit code 1 if one does not answer')
    for n, h in (('follow', 'take up a job again'), ('stop', 'stop a job')):
        of.add_parser(n, help=h).add_argument('job')
    a = of.add_parser('add', help='link a computer')
    a.add_argument('name')
    a.add_argument('address', help='user@host, or a name of ~/.ssh/config')
    a.add_argument('--cores', type=int, default=0, help='cores to lend (all but two)')
    a.add_argument('--python', help='Python there, if it is not found')
    of.add_parser('remove', help='unlink a computer').add_argument('name')
    o = p.parse_args(words)
    if (o.what == 'run') != bool(command) or getattr(o, 'cores', None) is not None and o.cores < 0:
        p.error('the command comes after --, for example: python remote.py run -- python -m pytest' if o.what == 'run' else 'wrong options')
    if hasattr(signal, 'SIGTERM') and os.name != 'nt':
        signal.signal(signal.SIGTERM, signal.default_int_handler)
    try:
        if o.what == 'run':
            return run(o, command)
        if o.what in ('follow', 'stop'):
            c, d = known(o.job)
            if o.what == 'stop':
                stopped = ask(c, 'stop', id=o.job)['stopped']
                print('Stopped.' if stopped else 'Asked to stop.')
                return 0
            teller = reports.Teller(config.home(config.load()), str(d.get('session') or ''), str(d.get('title') or o.job), task=o.job, on=c['name'], within=str(d.get('within') or ''))
            return watched(c, o.job, teller, d['root'], [str(x) for x in d['out']], '')
        return dict(status=status, check=status, add=add, remove=remove)[o.what](o)
    except (Wrong, ValueError, OSError, Unreachable, Refused) as e:
        say(e)
        return 2


if __name__ == '__main__':
    sys.exit(main())
