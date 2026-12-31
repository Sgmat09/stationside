"""The other computers: sending a job, its output, its results, and all that can go wrong. "The other computer" is a folder of this one (fake_ssh.py)."""
import io
import json
import os
import re
import subprocess
import sys
import tarfile
import tempfile
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from engine import computers, config, relay  # noqa: E402

PYTHON = 'python'  # the name changes there: the relay finds its own


class Remote(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True) if sys.version_info >= (3, 10) else tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home, self.far, self.work = (os.path.join(folder.name, n) for n in ('home', 'far', 'work'))
        for d in (self.home, self.work):
            os.makedirs(d)
        self.settings = os.path.join(folder.name, 'settings.json')
        self.env = dict(os.environ, STATIONSIDE_HOME=self.home, STATIONSIDE_SETTINGS=self.settings, STATIONSIDE_RELAY=self.far, STATIONSIDE_ID='s',
                        STATIONSIDE_SSH=json.dumps([sys.executable, os.path.join(ROOT, 'tests', 'fake_ssh.py')]), GIT_CEILING_DIRECTORIES=folder.name)
        self.env.pop('CLAUDE_CODE_SESSION_ID', None)
        for k in ('STATIONSIDE_SSH', 'STATIONSIDE_RELAY'):
            before = os.environ.get(k)
            os.environ[k] = self.env[k]
            self.addCleanup(lambda k=k, before=before: os.environ.pop(k) if before is None else os.environ.__setitem__(k, before))
        self.link('there')

    def link(self, *hosts, **more):
        config.write_json(self.settings, dict(sources=dict(claude_code=False), computers=[dict(name=h.title(), ssh=h, **more) for h in hosts]))

    def start(self, *words, **more):
        return subprocess.Popen([sys.executable, os.path.join(ROOT, 'remote.py'), *words], cwd=self.work, env=self.env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **more)

    def remote(self, *words):
        p = self.start(*words)
        out, said = p.communicate(timeout=120)
        return p.returncode, out.decode('utf-8', 'replace'), said.decode('utf-8', 'replace')

    def write(self, name, text=''):
        p = os.path.join(self.work, name)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'w', encoding='utf-8') as f:
            f.write(text)

    def ask(self, what, host='there', **q):
        return computers.ask(dict(name='T', ssh=host), what, **q)

    def jobs(self):
        return os.listdir(os.path.join(self.far, 'jobs'))

    def report(self):
        return config.read_json(os.path.join(self.home, 'reports', 's.json'))

    def test_output_code_and_results(self):
        self.write('a/in.txt', 'héé')
        self.write('job.py', 'import os,sys\nprint("ici", os.getcwd() != sys.argv[1], open("a/in.txt",encoding="utf-8").read()=="h\\u00e9\\u00e9")\nopen("res/out.txt","w").write("42")\n'
                             'os.makedirs("res/deep");open("res/deep/x","w").write("1")\nopen("else.txt","w").write("no")\nprint("2/4")\nsys.stderr.write("oops\\n")\nsys.exit(3)')
        code, out, said = self.remote('run', '--title', 'My job', '--send', '.', '--out', 'res/', '--', PYTHON, 'job.py', self.work)
        self.assertEqual((code, out.split()), (3, ['ici', 'True', 'True', '2/4', 'oops']), said)
        self.assertIn('Job'.lower(), said)
        with open(os.path.join(self.work, 'res', 'out.txt')) as f:
            self.assertEqual(f.read(), '42')
        self.assertTrue(os.path.exists(os.path.join(self.work, 'res', 'deep', 'x')))
        self.assertFalse(os.path.exists(os.path.join(self.work, 'else.txt')))
        self.assertEqual(self.jobs(), [])  # nothing left there
        self.assertEqual(os.listdir(os.path.join(self.home, 'away')), [])
        task = self.report()['tasks'][0]
        self.assertEqual((task['state'], task['title'], task['on'], task['result']), ('failed', 'My job', 'There', 'oops'))

    def test_git_says_what_leaves(self):
        git = lambda *w: subprocess.run(['git', '-c', 'user.name=x', '-c', 'user.email=x@x', '-c', 'init.defaultBranch=main', *w], cwd=self.work, check=True, capture_output=True)
        for n in ('kept.txt', 'gone.txt', 'sub/new.txt', 'secret.env', 'été.txt'):
            self.write(n, n)
        self.write('.gitignore', '*.env\n')
        git('init')
        git('add', 'kept.txt', 'gone.txt', '.gitignore')
        os.remove(os.path.join(self.work, 'gone.txt'))
        self.work = os.path.join(self.work, 'sub')
        code, out, said = self.remote('run', '--', PYTHON, '-c', 'import os; print(ascii(sorted(os.listdir("."))), ascii(sorted(os.listdir(".."))))')
        self.assertEqual((code, out.strip()), (0, "['new.txt'] " + ascii(sorted(['.gitignore', 'kept.txt', 'sub', 'été.txt']))), said)

    def test_no_git_no_guess(self):
        code, _, said = self.remote('run', '--', PYTHON, '-c', '1')
        self.assertEqual(code, 2)
        self.assertIn('--send', said)

    def test_nothing_linked_or_nobody_answers(self):
        for hosts, words in ((('off', 'nopython'), 'Off does not answer'), ((), 'no other computer')):
            self.link(*hosts)
            code, out, said = self.remote('run', '--send', '.', '--', sys.executable, '-c', 'import os,sys; print(os.getcwd()); sys.exit(4)')
            self.assertEqual((code, os.path.realpath(out.strip())), (4, os.path.realpath(self.work)), said)
            self.assertIn(words, said)
            self.assertEqual(self.report()['tasks'][-1]['on'], '')

    def test_switched_off(self):
        d = config.read_json(self.settings)
        config.write_json(self.settings, dict(d, use_computers=False))
        code, out, said = self.remote('run', '--', sys.executable, '-c', 'print(1)')
        self.assertEqual((code, out.strip()), (0, '1'))
        self.assertFalse(os.path.exists(self.far))

    def test_second_one_when_the_first_is_full(self):
        self.link('there', 'stray', cores=1)
        p = self.start('run', '--on', 'there', '--send', '.', '--', PYTHON, '-c', 'import time; time.sleep(60)')
        self.wait(lambda: os.path.isdir(self.far) and any(j['state'] == 'running' for j in self.ask('status')['jobs']))
        code, out, said = self.remote('run', '--on', 'There', '--send', '.', '--', sys.executable, '-c', 'print(7)')
        self.assertEqual((code, out.strip()), (0, '7'))
        self.assertIn('There is busy: it runs here', said)
        id = self.jobs()[0]
        code, out, _ = self.remote('stop', id)
        self.assertEqual((code, out.strip()), (0, 'Stopped.'))
        p.communicate(timeout=30)
        self.assertNotEqual(p.returncode, 0)

    def wait(self, what, seconds=40):
        end = time.monotonic() + seconds
        while not what():
            self.assertLess(time.monotonic(), end, 'too long')
            time.sleep(0.2)

    def test_shell_that_talks_and_connection_cut(self):
        for host in ('stray', 'cut'):
            self.link(host)
            code, out, said = self.remote('run', '--send', '.', '--', PYTHON, '-c', 'import time\nfor i in range(3): print("line", i); time.sleep(.3)')
            self.assertEqual((code, out.split()), (0, ['line', '0', 'line', '1', 'line', '2']), said)

    @unittest.skipUnless(os.name == 'nt', 'only the SSH server of Windows does that')
    def test_a_job_outlives_its_connection(self):
        self.link('tied')
        code, out, said = self.remote('run', '--send', '.', '--', PYTHON, '-c', 'import time\nfor i in range(3): print(i, "\u00e9"); time.sleep(1)')
        self.assertEqual((code, out.split()), (0, ['0', 'é', '1', 'é', '2', 'é']), said)
        self.assertNotIn('again', said)

    def test_the_same_job_twice_is_one(self):
        self.write('x', '1')
        path = os.path.join(self.home, 'p.tgz')
        relay.pack(self.work, ['x'], path)
        job = dict(id='j1', title='t', command=[PYTHON, '-c', 'print(5)'], out=[], folders=[], env={}, cores=0)
        for _ in range(2):
            self.ask('send', body=path, job=job)
        self.assertEqual(self.jobs(), ['j1'])
        self.assertEqual(self.ask('status')['jobs'][0]['cores'], max(1, os.cpu_count() - 2))  # not said: all those lent
        with self.assertRaises(computers.Refused):
            self.ask('send', body=path, job=dict(job, id='../j2'))
        self.wait(lambda: self.ask('follow', id='j1', wait=1)['state'] == 'ended')

    def test_a_dead_runner_starts_again(self):
        """The computer was restarted in the middle."""
        self.write('x', '1')
        path = os.path.join(self.home, 'p.tgz')
        relay.pack(self.work, ['x'], path)
        counter = os.path.join(self.home, 'count').replace('\\', '/')
        code = f'import time\nopen({counter!r}, "a").write("x")\nn = len(open({counter!r}).read())\nprint("try", n)\ntime.sleep(60 if n == 1 else 0)'
        self.ask('send', body=path, job=dict(id='j', title='', command=[PYTHON, '-c', code], out=[], folders=[], env={}, cores=1))
        self.wait(lambda: self.ask('follow', id='j', tries=1)['data'].strip() == b'try 1')
        state = config.read_json(os.path.join(self.far, 'jobs', 'j', 'state.json'))
        parent = self.parent(state['pid'])
        subprocess.run(['taskkill', '/F', '/PID', str(parent)] if os.name == 'nt' else ['kill', '-9', str(parent)], check=True, capture_output=True)
        self.wait(lambda: self.ask('follow', id='j', wait=1)['state'] == 'ended')
        r = self.ask('follow', id='j', tries=2)
        self.assertEqual((r['tries'], r['code'], r['data'].strip()), (2, 0, b'try 2'))
        self.assertFalse(self.lives(state['pid']))  # the first one does not go on in a corner

    @staticmethod
    def parent(pid):
        from engine import processes
        return processes.snapshot()[pid].parent

    @staticmethod
    def lives(pid):
        from engine import processes
        return processes.alive(pid)

    def test_stop_takes_the_whole_family(self):
        self.write('f.py', 'import subprocess,sys,time\np = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(90)"])\nprint(p.pid, flush=True)\ntime.sleep(90)')
        p = self.start('run', '--send', '.', '--', PYTHON, 'f.py')
        child = int(p.stdout.readline())
        self.assertTrue(self.lives(child))
        self.assertEqual(self.remote('stop', self.jobs()[0])[0], 0)
        self.wait(lambda: not self.lives(child), 10)
        said = p.communicate(timeout=30)[1].decode()
        self.assertEqual(p.returncode, 130)
        self.assertIn('was stopped', said)

    @unittest.skipIf(os.name == 'nt', 'Ctrl+C cannot be sent there')
    def test_interrupted(self):
        import signal
        p = self.start('run', '--send', '.', '--', PYTHON, '-c', 'import time; print(1, flush=True); time.sleep(90)')
        p.stdout.readline()
        p.send_signal(signal.SIGINT)
        self.assertEqual(p.wait(30), 130)
        p.communicate()
        self.assertEqual(self.jobs(), [])

    def test_results_that_cannot_be_written_are_not_lost(self):
        self.write('res/r.txt', 'old')
        held = os.path.join(self.work, 'res', 'r.txt')
        os.chmod(held, 0o444)
        if os.name != 'nt' and os.access(held, os.W_OK):
            self.skipTest('this account writes everywhere')
        self.write('res/same.txt', 'before')
        code, _, said = self.remote('run', '--send', '.', '--out', 'res', '--', PYTHON, '-c', 'import os; os.chmod("res/r.txt", 0o600); open("res/r.txt","w").write("hours of work")')
        self.assertEqual(code, 1, said)
        job = self.jobs()[0]
        self.assertIn(f'follow {job}', said)
        os.chmod(held, 0o600)
        self.write('res/same.txt', 'edited here meanwhile')
        self.assertEqual(self.remote('follow', job)[0], 0)
        with open(held) as f:
            self.assertEqual(f.read(), 'hours of work')
        with open(os.path.join(self.work, 'res', 'same.txt')) as f:
            self.assertEqual(f.read(), 'edited here meanwhile')  # the job did not touch it
        self.assertEqual(self.jobs(), [])

    def test_git_folder_stays_and_read_only_files_go(self):
        self.write('.git/config', 'x')
        self.write('lib/.git', 'x')
        code, out, said = self.remote('run', '--send', '.', '--', PYTHON, '-c', 'import os; print(sorted(os.listdir("."))); os.makedirs("d/e"); open("d/e/f","w").close(); os.chmod("d/e/f", 0o444); os.chmod("d/e", 0o555)')
        self.assertEqual((code, out.strip(), self.jobs()), (0, '[]', []), said)

    def test_program_of_the_project(self):
        self.write('tools/a b.cmd', '@echo hello %1\r\n@exit 6\r\n')
        self.write('tools/a b.sh', '#!/bin/sh\necho hello $1\nexit 6\n')
        os.chmod(os.path.join(self.work, 'tools', 'a b.sh'), 0o755)
        for program in ('tools/a b.cmd', './tools/a b.cmd', 'tools\\a b.cmd', 'tools/a b') if os.name == 'nt' else ('tools/a b.sh', './tools/a b.sh'):
            code, out, said = self.remote('run', '--send', '.', '--', program, 'you')
            self.assertEqual((code, out.split()), (6, ['hello', 'you']), (program, said))

    def test_answers_lost_while_sending(self):
        self.link('mute', 'there')
        code, out, said = self.remote('run', '--send', '.', '--cores', '1', '--', sys.executable, '-c', 'import time; print(1, flush=True); time.sleep(8)')
        self.assertEqual((code, out.strip(), len(self.jobs())), (0, '1', 1), said)  # here, and once at most over there
        self.assertIn(f'stop {self.jobs()[0]}', said)
        self.assertEqual(self.remote('stop', self.jobs()[0])[0], 0)

    def test_full_disk(self):
        folder = os.path.join(self.home, 'j')
        os.makedirs(os.path.join(folder, 'files'))
        self.write('../home/j/payload.tgz', 'x')
        self.write('../home/j/files/r', 'x')
        real, state = relay.write_json, dict(state='ended', code=0, why='', tries=1, ended=1)

        def full(path, d, until=('payload.tgz',)):
            if any(os.path.exists(os.path.join(folder, n)) for n in until):
                raise OSError(28, 'No space left on device')
            real(path, d)
        self.addCleanup(setattr, relay, 'write_json', real)
        relay.write_json = full
        relay.settle(folder, state)
        self.assertEqual(config.read_json(os.path.join(folder, 'state.json')), state)
        self.assertTrue(os.path.exists(os.path.join(folder, 'files', 'r')))  # the results only go last
        relay.write_json = lambda path, d: full(path, d, ('files',))
        relay.settle(folder, state)
        self.assertEqual(config.read_json(os.path.join(folder, 'state.json')), dict(state, code=1, why='full'))

    def test_unknown_command_there(self):
        code, _, said = self.remote('run', '--send', '.', '--', 'no-such-program-at-all')
        self.assertEqual(code, 127, said)
        self.assertIn('install it there', said)

    def test_frozen_connection(self):
        began = time.monotonic()
        with self.assertRaises(computers.Unreachable):
            self.ask('status', host='frozen', frozen=2)
        self.assertLess(time.monotonic() - began, 15)

    def test_add_check_remove(self):
        self.link()
        self.assertEqual(self.remote('add', 'Box', 'off')[0], 2)
        self.assertEqual(self.remote('add', 'Box', '-oProxyCommand=x')[0], 2)
        self.assertEqual(self.remote('add', 'Box', 'a b')[0], 2)
        code, _, said = self.remote('add', 'Box', 'nopython')
        self.assertEqual(code, 2)
        self.assertIn('Python', said)
        code, _, said = self.remote('add', 'Box', 'limited')  # it answers: never say that it is off
        self.assertEqual(code, 2)
        self.assertIn('limited to one program', said)
        with self.assertRaises(computers.Unreachable) as e:
            self.ask('status', host='limited')
        self.assertIn('lets us in', computers.cause(str(e.exception)))
        with self.assertRaises(computers.Unreachable) as e:
            self.ask('status', host='killed')  # our own ssh ended without a word: nothing is known of that computer
        self.assertEqual(str(e.exception), 'no answer')
        self.assertIn('without spaces', self.remote('add', 'Box', 'there', '--python', 'C:/Program Files/Python313/python.exe')[2])
        self.assertEqual(self.remote('add', 'Box', 'me@there', '--cores', '2')[0], 0)
        self.assertEqual(config.read_json(self.settings)['computers'], [dict(name='Box', ssh='me@there', cores=2, python='python3')])
        self.assertEqual(self.remote('add', 'box', 'there')[0], 2)
        code, out, _ = self.remote('check')
        self.assertEqual(code, 0)
        self.assertRegex(out, r'^Box: \w+, Python 3\.\d+, \d of \d cores free')
        self.assertEqual(self.remote('remove', 'box')[0], 0)
        self.assertEqual(config.read_json(self.settings)['computers'], [])
        self.assertFalse(os.path.exists(self.far))

    def test_out_must_stay_inside(self):
        for out in ('..', '.', '../x', os.path.abspath(self.home)):
            self.assertEqual(self.remote('run', '--send', '.', '--out', out, '--', PYTHON, '-c', '1')[0], 2, out)

    def test_the_page_cannot_add_a_computer(self):
        s = config.load(self.settings)
        with self.assertRaises(ValueError):
            config.change(s, dict(computers=[dict(name='x', ssh='evil')]), self.settings)
        config.change(s, dict(use_computers=False), self.settings)
        self.assertEqual(len(config.read_json(self.settings)['computers']), 1)

    def test_wrong_settings_are_told_and_kept(self):
        wrong = dict(computers=[dict(name='A', ssh='a', port=22), dict(name='B', ssh='b')])
        config.write_json(self.settings, wrong)
        self.assertIn('computers', self.remote('status')[2])
        self.assertEqual(self.remote('add', 'C', 'there')[0], 2)
        self.assertEqual(config.read_json(self.settings), wrong)

    def test_wrong_settings(self):
        good = dict(name='a', ssh='b')
        for bad in ([dict(name='a')], [dict(good, ssh='-oProxyCommand=calc')], [dict(good, ssh='a b')], [dict(good, ssh='a;b')], [good, good], [dict(good, cores=-1)], [dict(good, x=1)], ['a'],
                    [dict(good, python='python -c "x"')], [dict(good, python='-x')], [dict(good, name='<b>')]):
            self.assertFalse(config.good_computers(bad), bad)
        self.assertTrue(config.good_computers([good, dict(name="Été 2", ssh='me@fe80::1%eth0', python='C:\\Python312\\python.exe', cores=4)]))


class Archives(unittest.TestCase):
    """What another computer sends is never trusted."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = os.path.join(folder.name, 'root')
        self.out = os.path.join(folder.name, 'out')
        os.makedirs(self.root), os.makedirs(self.out)
        self.path = os.path.join(folder.name, 'a.tgz')

    def archive(self, *items):
        with tarfile.open(self.path, 'w:gz') as tar:
            for name, kind, link in items:
                i = tarfile.TarInfo(name)
                i.type, i.linkname, i.size, i.mode = kind, link, 1 if kind == tarfile.REGTYPE else 0, 0o6755
                tar.addfile(i, io.BytesIO(b'x'))

    def test_only_ordinary_files_below(self):
        R = tarfile.REGTYPE
        self.archive(('ok/a', R, ''), ('../bad', R, ''), ('/bad', R, ''), ('ok/../../bad', R, ''), ('ok/link', tarfile.SYMTYPE, '/etc/passwd'), ('ok/hard', tarfile.LNKTYPE, 'ok/a'),
                     ('ok/fifo', tarfile.FIFOTYPE, ''), ('other/a', R, ''), ('okay', R, ''), ('ok\\..\\..\\bad', R, ''), ('./ok/b', R, ''))
        left = relay.unpack(self.path, self.root, ['ok'])
        self.assertEqual([p for p in relay.walk(self.root, '')], ['ok/a'])
        self.assertEqual(len(left), 10)
        self.assertEqual(os.listdir(os.path.dirname(self.root)).count('bad'), 0)
        if os.name != 'nt':
            self.assertEqual(os.stat(os.path.join(self.root, 'ok', 'a')).st_mode & 0o7777, 0o755)

    def test_a_file_that_cannot_be_read_does_not_spoil_the_others(self):
        for n in ('a', 'b', 'c', 'lib/x'):
            os.makedirs(os.path.dirname(os.path.join(self.root, n)), exist_ok=True)
            with open(os.path.join(self.root, n), 'w') as f:
                f.write(n * 9)
        real = open

        class Bad(io.BytesIO):
            def __init__(self, f, times):
                super().__init__(b'b' * 9)
                self.fileno, self.times, self.f = f.fileno, times, f

            def read(self, n=-1):
                self.times -= 1
                if self.times < 0:
                    raise OSError('locked')
                return super().read(n)

            def close(self):
                self.f.close()
                super().close()
        for times in (0, 3 if os.name == 'nt' else 2):  # at once, then only when its turn comes
            relay.open = lambda p, *a, **k: Bad(real(p, *a, **k), times) if p == os.path.join(self.root, 'b') else real(p, *a, **k)
            try:
                failed = []
                self.assertEqual(relay.pack(self.root, ['a', 'b', 'c', 'lib'], self.path, failed)[1], ['b', 'lib'])  # lib: a submodule, for git
            finally:
                del relay.open
            self.assertEqual(failed, ['b'])
            self.assertEqual(relay.unpack(self.path, self.out), [])
            with open(os.path.join(self.out, 'c')) as f:
                self.assertEqual(f.read(), 'c' * 9)

    @unittest.skipUnless(os.name == 'nt', 'paths of Windows')
    def test_long_paths(self):
        self.assertEqual([relay.long(p) for p in ('C:\\a', '\\\\nas\\work\\a', '\\\\?\\C:\\a')], ['\\\\?\\C:\\a', '\\\\?\\UNC\\nas\\work\\a', '\\\\?\\C:\\a'])

    @unittest.skipIf(os.name == 'nt', 'links need a right there')
    def test_links(self):
        os.symlink(self.out, os.path.join(self.root, 'ok'))
        self.archive(('ok/a', tarfile.REGTYPE, ''))
        self.assertEqual(relay.unpack(self.path, self.root, ['ok']), ['ok/a'])
        self.assertEqual(os.listdir(self.out), [])
        with open(os.path.join(self.out, 'secret'), 'w') as f:
            f.write('s')
        os.symlink(os.path.join(self.out, 'secret'), os.path.join(self.root, 'shown'))
        with open(os.path.join(self.root, 'mine'), 'w') as f:
            f.write('m')
        os.symlink('mine', os.path.join(self.root, 'again'))
        self.assertEqual(relay.pack(self.root, ['shown', 'ok/secret', 'mine', 'again'], self.path)[1], ['shown', 'ok/secret'])
        with tarfile.open(self.path) as tar:
            self.assertEqual([(i.name, i.isfile(), i.size) for i in tar], [('mine', True, 1), ('again', True, 1)])


class Window(unittest.TestCase):
    """What the page is told."""

    class Look:
        def __init__(self, computer, asked):
            self.computer, self.status, self.why, self.at, self.on = computer, None, '', 0, True

        def start(self):
            pass

        def stop(self):
            self.on = False

    def test_state(self):
        s = dict(computers=[dict(name=f'C{i}', ssh=f'me@10.0.0.{i}') for i in range(6)], use_computers=True)
        c = computers.Computers(look=self.Look)
        shown = c.state(s, 1000)
        self.assertEqual([x['state'] for x in shown], ['unknown'] * 4)
        self.assertNotIn('10.0.0', json.dumps(shown))
        c.looks[0].at, c.looks[0].status = 1000, dict(cores=8, free=2, cpu=71.6, memory=None, now=400, jobs=[
            dict(id='j', title='T', session='s', cores=6, sent=280, state='running'), dict(id='k', state='ended'), 'x', dict(id='l', state='starting')])
        c.looks[1].at, c.looks[1].why = 1000, 'ssh: connect to host 10.0.0.1 port 22: Connection refused'
        c.looks[2].at, c.looks[2].status = 1000, dict(jobs='?', cores='x', cpu='a')
        shown = c.state(s, 1000)
        self.assertEqual([x['state'] for x in shown], ['on', 'off', 'on', 'unknown'])
        self.assertNotIn('10.0.0', json.dumps(shown))
        self.assertTrue(shown[1]['why'])
        self.assertEqual(computers.cause('me@10.0.0.1: something new'), '')
        self.assertEqual((shown[0]['used'], shown[0]['cpu'], [j['id'] for j in shown[0]['jobs']], shown[0]['jobs'][0]['since']), (6, 72, ['j', 'l'], '2 min'))
        old = c.looks
        s['use_computers'] = False
        self.assertEqual([x['state'] for x in c.state(s, 1000)], ['paused'] * 4)
        self.assertFalse(any(l.on for l in old))  # nobody is called any more


if __name__ == '__main__':
    unittest.main()
