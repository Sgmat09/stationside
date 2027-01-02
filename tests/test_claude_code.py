"""The source that reads Claude Code: false folders only, nothing of the real ones.   python -m unittest tests.test_claude_code"""
import json
import os
import re
import shutil
import sys
import tempfile
import time
import unittest
from unittest import mock

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from engine import texts
from engine.sources import claude_code as cc


def iso(age):
    return time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(time.time() - age))


def says(text, age=60, over=True, **more):
    return dict(type='assistant', timestamp=iso(age), message=dict(content=[dict(type='text', text=text)], stop_reason='end_turn' if over else None), **more)


def told(text, age=60, **more):
    return dict(type='user', timestamp=iso(age), message=dict(content=text), **more)


def tool(name, inp, i='t1', age=30):
    return dict(type='assistant', timestamp=iso(age), message=dict(content=[dict(type='tool_use', id=i, name=name, input=inp)], stop_reason='tool_use'))


def answer(i='t1', content='ok', age=20, **more):
    return dict(type='user', timestamp=iso(age), message=dict(content=[dict(type='tool_result', tool_use_id=i, content=content, **more)]))


def notice(i, task='b1'):
    return dict(type='queue-operation', operation='enqueue', timestamp=iso(1),
                content=f'<task-notification>\n<task-id>{task}</task-id>\n<tool-use-id>{i}</tool-use-id>\n<status>completed</status>\n</task-notification>')


def lines(*d):
    return ''.join(json.dumps(x, ensure_ascii=False, separators=(',', ':')) + '\n' for x in d)


class Case(unittest.TestCase):
    def setUp(self):
        self.base = tempfile.mkdtemp(prefix='stationside-claude-')
        self.addCleanup(shutil.rmtree, self.base, True)
        self.alive = {os.getpid()}
        for p in (mock.patch.dict(os.environ, CLAUDE_CONFIG_DIR=self.base), mock.patch.object(cc.processes, 'alive', lambda pid: pid in self.alive),
                  mock.patch.object(cc.processes, 'started', lambda pid: time.time() - 7300 if pid in self.alive else 0)):
            p.start()
            self.addCleanup(p.stop)
        texts.use('en')
        self.source = cc.Source({}, self.base)

    def write(self, *path, text='', age=0, add=False):
        p = os.path.join(self.base, *path)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'ab' if add else 'wb') as f:
            f.write(text.encode('utf-8'))
        if age:
            os.utime(p, (time.time() - age,) * 2)
        return p

    def open(self, i, *conversation, status='idle', **more):
        card = dict(dict(pid=os.getpid(), sessionId=f'conv-{i}', hostSessionId=f'local_{i}', name=f'Session {i}', status=status,
                         startedAt=(time.time() - 7200) * 1000, messagingSocketPath=f'\\\\.\\pipe\\msg-{i}'), **more)
        self.write('sessions', f'{i}.json', text=json.dumps({k: v for k, v in card.items() if v is not None}))
        if conversation:
            self.write('projects', 'p', f'conv-{i}.jsonl', text=lines(*conversation))

    def add(self, i, *d):
        self.write('projects', 'p', f'conv-{i}.jsonl', text=lines(*d), add=True)

    def read(self, later=0):
        return {s['id'][5:]: s for s in self.source.read(time.time() + later)}

    def one(self, *conversation, later=0, **more):
        self.source = cc.Source({}, self.base)
        self.open('x', *conversation, **more)
        return self.read(later)['x']


class Texts(unittest.TestCase):
    def test_final_question(self):
        for text, expected in (
                ('Done.\n\nShould I run the whole suite again?', 'Should I run the whole suite again?'),
                ('C’est fait.\n\nVoulez-vous que je recommence ?', 'Voulez-vous que je recommence ?'),
                ('All green. **Do I publish it, or not now?**', 'Do I publish it, or not now?'),
                ('Which style?\n\n- pixel art\n- volume', 'Which style?'), ('Pick one:\n\n- blue?\n- red?', 'red?'),
                ('The report is ready. Do you want the plan? I will not start without you.', 'The report is ready. Do you want the plan?'),
                ('One question remains: do we fix it?\n\nI start the suite and come back at nine with the figures.', ''),
                ('Text for the other developer:\n\n> Is that OK, or do you want them in the repo?', ''),
                ('She asked “are your figures final?” and I answered.', ''), ('Il m’a demandé « est-ce final ? ». Je lui ai répondu.', ''),
                ('設定を変更しました。公開しますか？', '設定を変更しました。 公開しますか？'), ('¿Quieres que lo publique ahora mismo?', '¿Quieres que lo publique ahora mismo?'),
                ('```\nwhat?\n```', ''), ('Done.', ''), ('', '')):
            with self.subTest(text):
                self.assertEqual(cc.final_question(text), expected)
        self.assertLessEqual(len(cc.final_question('I wonder ' + 'really ' * 80 + 'if so?')), 200)

    def test_whole_message(self):
        text = '**Done**, see [the page](x/y.md).\n\n## Title\n- all `good`\n| a | b |\n|---|---|\n1. end\n```py\nx\n```'
        self.assertEqual('Done, see the page. Title all good end', cc.whole(text))
        self.assertLessEqual(len(cc.whole('word ' * 300)), 420)

    def test_messages_of_the_human(self):
        c = cc.Conversation('x')
        queued = lambda kind, s: dict(type='attachment', timestamp=f'2026-01-01T00:00:{s}Z', attachment=dict(type='queued_command', prompt='x', origin=dict(kind=kind)))
        c.take(lines(dict(type='user', origin=dict(kind='human'), timestamp='2026-01-01T00:00:10Z', message=dict(content='<system-reminder>x</system-reminder> Thanks'))).encode())
        first = c.human
        c.take(lines(queued('human', 30), queued('peer', 50)).encode())
        self.assertEqual((cc.date_of('2026-01-01T00:00:10Z'), 20), (first, c.human - first))

    def test_a_new_turn_after_an_error(self):
        c = cc.Conversation('x')
        c.take(lines(dict(type='user', timestamp='2026-01-01T00:00:10Z', message=dict(content='Do it')),
                     dict(type='assistant', isApiErrorMessage=True, timestamp='2026-01-01T00:00:20Z', message=dict(content=[dict(type='text', text='Limit')])),
                     dict(type='user', timestamp='2026-01-01T09:00:00Z', message=dict(content='Again'))).encode())
        self.assertEqual((cc.date_of('2026-01-01T09:00:00Z'), ''), (c.turn, c.error))

    def test_dates(self):
        self.assertEqual(cc.date_of('1970-01-02T00:00:00.000Z'), 86400)
        self.assertEqual([cc.date_of(x) for x in (None, '', 'yesterday', 3)], [0] * 4)


class Kinds(unittest.TestCase):
    def test_commands(self):
        for command, expected in (
                ('cd "C:/x y" && dotnet build App -v q 2>&1 | grep -E "error|warn" | sort -u', ('build', False)),
                ('dotnet build x 2>&1 | tail -3; timeout 550 dotnet test tests --filter "A&B|C" 2>&1 | tail', ('tests', False)),
                ('git add -A && git commit -q -m "Game; dotnet test, then\nchrome --screenshot"', ('', False)), ('git -C "C:/x y" push -q origin main', ('', True)),
                ('git status --short; git log -3 --format=push', ('', False)), ('npm test && git push', ('tests', True)), ('git push --dry-run', ('', False)),
                ('grep -rn "dotnet build" docs; cat photo.sh; ls tests.sh', ('', False)), ("cat > e.py <<'E'\npytest\ngit push\nE\nwc -l e.py", ('', False)),
                ('G=/opt/godot; "$GODOT" --path . --headless --export-release Linux', ('build', False)), ('godot4 --path .', ('game', False)),
                ('Unity -batchmode -runTests', ('tests', False)), ('npm run build', ('build', False)), ('npm run test:unit', ('tests', False)), ('npm install', ('', False)),
                ('npx playwright test --ui', ('tests', False)), ('npx tsc -p .', ('build', False)), ('pnpm exec vitest run', ('tests', False)), ('yarn jest', ('', False)),
                ('cargo build --release', ('build', False)), ('cargo test', ('tests', False)), ('go test ./...', ('tests', False)), ('go vet ./...', ('build', False)),
                ('./gradlew assembleDebug', ('build', False)), ('./gradlew :app:test', ('tests', False)), ('make -j8', ('build', False)), ('make check', ('tests', False)),
                ('docker build -t x .', ('build', False)), ('docker compose build', ('build', False)), ('docker ps', ('', False)), ('dotnet build tests/Shop.Tests -c Debug', ('build', False)), ('docker push x/y', ('', True)),
                ('uv run pytest -q', ('tests', False)), ('python -m pytest -q', ('tests', False)), ('python -m unittest', ('tests', False)), ('python3 -m http.server', ('', False)),
                ('python tests/test_render.py', ('tests', False)), ('python tools/render_icons.py', ('images', False)), ('python bench.py', ('simulation', False)),
                ('python manage.py test shop', ('tests', False)), ('node scripts/build.mjs', ('build', False)), ('node node_modules/jest/bin/jest.js', ('tests', False)),
                ('ffmpeg -i a.avi b.mp4', ('images', False)), ('blender -b scene.blend -a', ('images', False)), ('for a in 1 2; do bash photo.sh a; done', ('images', False)),
                ('"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --screenshot="x.png" "file:///x"', ('images', False)),
                ('(nohup ./simulate.sh --days=7 > x.log 2>&1 &)', ('simulation', False)), ('gh pr create --fill', ('', True)), ('', ('', False)), ('"', ('', False))):
            with self.subTest(command):
                self.assertEqual(cc.kind_of_command(command), expected)

    def test_programs(self):
        for name, line, expected in (('testhost.exe', 'testhost.exe --port 1', 'tests'), ('dotnet.exe', 'dotnet.exe exec "C:\\sdk\\vstest.console.dll" x', 'tests'),
                                     ('Code.exe', 'Code.exe', ''), ('chrome.exe', 'chrome.exe https://x/test', ''), ('godot', 'godot --write-movie a.avi', 'images'),
                                     ('Unity Hub.exe', '', ''), ('claude.exe', 'claude.exe', '')):
            self.assertEqual(cc.kind_of_program(name, line), expected, line)

    def test_said(self):
        self.assertEqual(cc.kind_of_command('./b.sh', 'Compile the app')[0], 'build')
        self.assertEqual(cc.kind_of_command('./b.sh', 'Lancer les essais')[0], 'tests')
        self.assertEqual(cc.kind_of_command('sed -n 1,9p x', 'Read the test suite')[0], '')

    def test_endless_commands_are_quick(self):
        start = time.perf_counter()
        for c in ('git ' + '--ab ' * 40 + 'x', "cat <<'E'\n" + '\n' * 19000 + 'x', 'python ' + 'a' * 19000, '"a' * 9000, 'nice ' * 4000, 'npm ' + 'run ' * 5000, 'npx ' * 5000,
                  'npm ' + 'a:' * 9000, 'make ' + '-j ' * 6000, 'env ' + 'A=1 ' * 4900):
            cc.kind_of_command(c)
        self.assertLess(time.perf_counter() - start, 1)

    def test_activity(self):
        for name, inp, expected in (
                ('Bash', dict(command='cd x && ls'), 'Reads files'), ('Bash', dict(command='pytest', description='Vérifie le panier'), 'Vérifie le panier'),
                ('Bash', dict(command='pytest'), 'Runs tests'), ('Bash', dict(command='git commit -m x'), 'Saves its work'), ('Edit', dict(file_path='a.cs'), 'Writes code'),
                ('Read', dict(file_path='a.MD'), 'Reads a document'), ('Read', dict(file_path='a.png'), 'Looks at an image'), ('Agent', dict(description='x'), 'Gives work to its helpers'),
                ('mcp__x__y', {}, 'Uses a tool'), ('Unknown', {}, 'Prepares the next step')):
            self.assertEqual(cc.tool_activity(name, inp), expected)


class Sessions(Case):
    def test_states(self):
        self.open('rest', told('Do it', 4000), says('Done.', 3600))
        self.open('question', told('Do it', 9000), says('Done.\n\nDo I publish?', 7800))
        self.open('choice', told('Do it', 300), tool('AskUserQuestion', dict(questions=[dict(question='Which style?'), dict(question='Which size?')])), status='busy')
        self.open('permission', told('Do it', 300), tool('Bash', dict(command='rm x', description='Delete a folder')), status='waiting', waitingFor='permission prompt')
        self.open('answered', told('Do it', 900), says('Do I publish?', 800), told('Yes', 60), tool('Read', dict(file_path='a.cs')), status='busy')
        self.open('stopped', told('Do it', 900), says('Do I publish?', 800), told('No', 60), says('All right', 50, False), told('[Request interrupted by user]', 40))
        self.open('error', told('Do it', 500), says('API Error: 529', 400, isApiErrorMessage=True))
        self.open('closed', told('Do it', 60), pid=999999)
        self.open('reused', told('Do it', 60), procStart='130000000000000000')
        s = self.read()
        self.assertNotIn('closed', s)
        self.assertNotIn('reused', s)
        self.assertEqual({i: (x['state'], x['question']) for i, x in s.items()}, {
            'rest': ('idle', ''), 'question': ('waiting', 'Do I publish?'), 'choice': ('waiting', 'Which style? (and 1 more)'),
            'permission': ('waiting', 'Asks for your permission: Delete a folder'), 'answered': ('working', ''), 'stopped': ('idle', ''), 'error': ('idle', '')})
        self.assertEqual((s['answered']['activity'], s['error']['activity']), ('Reads the code', 'Stopped on an error'))
        self.assertAlmostEqual(time.time() - s['question']['since'], 7800, delta=5)
        self.assertEqual(s['rest']['aliases'], ['local_rest', '\\\\.\\pipe\\msg-rest'])
        self.assertEqual(set(s['rest']), {'id', 'name', 'state', 'activity', 'question', 'kind', 'agents', 'tasks', 'messages', 'pid', 'since', 'updated', 'started', 'host', 'aliases', 'last'})

    def test_without_status(self):
        self.assertEqual(self.one(told('Do it', 60), tool('Bash', dict(command='ls')), status=None)['state'], 'working')
        self.assertEqual(self.one(told('Do it', 60), says('Done.', 30), status=None)['state'], 'idle')
        self.assertEqual(self.one(told('Do it', 60), says('Which one?', 30), status=None)['state'], 'waiting')
        self.assertEqual(self.one(told('Do it', 9000), says('I start', 8000, False), status=None)['state'], 'working')
        self.assertEqual(self.read(cc.SILENT + 60)['x']['state'], 'idle')

    def test_poor_card(self):
        self.write('sessions', 'a.json', text=json.dumps(dict(pid=os.getpid(), sessionId='conv-a', cwd='C:\\work\\shop\\')))
        s = self.read()['a']
        self.assertEqual((s['name'], s['state'], s['since'] > 0), ('shop', 'idle', True))
        self.write('projects', 'p', 'conv-a.jsonl', text=lines(dict(type='summary', summary='Old'), dict(type='custom-title', customTitle='The shop'), told('Go', 5)))
        self.assertEqual(self.read(20)['a']['name'], 'The shop')

    def test_nothing_there(self):
        self.assertEqual(self.source.read(time.time()), [])

    def test_half_written(self):
        self.open('a', told('Do it', 400), says('Done.', 300))
        self.read()
        self.write('projects', 'p', 'conv-a.jsonl', text=lines(told('Again', 5), tool('Edit', dict(file_path='b.cs')))[:-30], add=True)
        self.assertIsNone(self.read() and self.source.conversations['conv-a'].tool)
        self.write('sessions', 'a.json', text='{"pid": 12')
        self.assertIn('a', self.read())
        self.assertIn('a', self.read())

    def test_long_conversation(self):
        big = lines(told('The real message', 100)) + lines(dict(type='api-request-blob', x='y' * 400_000)) * 6 + lines(tool('Bash', dict(command='ls')))
        c = cc.Conversation(self.write('projects', 'p', 'big.jsonl', text=big))
        c.read()
        self.assertAlmostEqual(time.time() - 100, c.last, delta=3)
        self.assertEqual(c.activity(), 'Reads files')
        self.assertFalse(c.read())
        self.assertEqual(c.position, os.path.getsize(c.path))

    def test_moved_conversation(self):
        self.open('a', told('Do it', 400), says('Done.', 300))
        self.read()
        os.makedirs(os.path.join(self.base, 'projects', 'q'))
        os.replace(os.path.join(self.base, 'projects', 'p', 'conv-a.jsonl'), os.path.join(self.base, 'projects', 'q', 'conv-a.jsonl'))
        self.write('projects', 'q', 'conv-a.jsonl', text=lines(says('Shall we?', 5)), add=True)
        self.assertEqual(self.read(20)['a']['question'], 'Shall we?')

    def test_plan(self):
        for calls in ((tool('mcp__x__update_plan', dict(items=[dict(content='Read', status='in_progress'), dict(content='Code the room', status='pending')])),
                       tool('mcp__x__update_plan', dict(advance=True), 't2')),
                      (tool('TodoWrite', dict(todos=[dict(content='Code the room', activeForm='code the room', status='in_progress')])),),
                      (tool('TaskCreate', dict(subject='Code the room'), 't1'), answer('t1', 'Task #4 created successfully'), tool('TaskUpdate', dict(taskId='4', status='in_progress'), 't2'))):
            s = self.one(told('Do it', 600), *calls, tool('Bash', dict(command='ls'), 't3'), status='busy')
            self.assertEqual(s['activity'], 'Code the room')

    def test_background(self):
        started = 'Command running in background with ID: b1. Output is being written to: x'
        go = [told('Do it', 300), tool('Bash', dict(command='dotnet test x', description='Run the suite', run_in_background=True)), answer('t1', started), says('I wait for it.', 15)]
        s = self.one(*go)
        self.assertEqual((s['state'], s['activity'], s['kind']), ('running', 'Run the suite', 'tests'))
        self.add('x', notice('t1'))
        self.assertEqual(self.read()['x']['state'], 'idle')
        self.assertEqual(self.one(*go[:3], tool('TaskStop', dict(task_id='b1'), 't2'), answer('t2'), says('Stopped.', 5))['state'], 'idle')
        self.assertEqual(self.one(told('Do it', 9000), tool('Bash', dict(command='x'), age=8000), answer('t1', started, 8000), says('I wait.', 7900))['state'], 'idle')
        self.assertEqual(self.one(told('Do it', 300), tool('Bash', dict(command='npm run dev', run_in_background=True)), answer('t1', started), says('It runs.', 15))['state'], 'idle')

    def test_kinds(self):
        self.assertEqual(self.one(told('Do it', 300), tool('Bash', dict(command='cargo build'), 'g1', 200), status='busy')['kind'], 'build')
        self.assertEqual(self.read(2000)['x']['kind'], '')
        self.add('x', answer('g1', age=2), tool('Bash', dict(command='sed -n 1,9p x'), 'g2', 1))
        self.assertEqual([self.read(n)['x']['kind'] for n in (20, 60)], ['build', ''])
        self.add('x', answer('g2'), tool('Bash', dict(command='npm test && git push'), 'g3', 5))
        self.assertEqual(self.read()['x']['kind'], 'tests')
        self.add('x', answer('g3', age=0), says('Sent.', 0))
        self.open('x', status='idle')
        self.assertEqual([(s['state'], s['kind']) for s in (self.read(3)['x'], self.read(60)['x'])], [('idle', 'push'), ('idle', '')])

    def test_messages(self):
        send = lambda n, to, age=30: tool('SendMessage', dict(to=to, summary=f'Message {n}', message='…'), f'm{n}', age)
        s = self.one(told('Do it', 700), tool('Agent', dict(name='Scout', prompt='x'), 'a1'), send(1, 'local_rest'), send(2, 'uds:\\\\.\\pipe\\msg-b'), send(3, 'Session plan [021c68]'), send(4, 'scout'),
                     send(5, 'local_rest', 3000), send(6, 'local_rest'), answer('m6', '{"success":false,"message":"closed"}'), send(7, '*'),
                     tool('mcp__any__send_message', dict(session_id='conv-q', message='Are your **figures** final?\nThanks'), 'm8'), status='busy')
        self.assertEqual([(m['id'], m['to'], m['text']) for m in s['messages']], [('m1', 'local_rest', 'Message 1'), ('m2', '\\\\.\\pipe\\msg-b', 'Message 2'), ('m3', 'Session plan', 'Message 3'),
                                                                                 ('m7', '*', 'Message 7'), ('m8', 'conv-q', 'Are your figures final?')])
        self.assertTrue(all(isinstance(m['date'], float) for m in s['messages']))


class HelpersAndWorkflows(Case):
    BODY = lines(tool('Bash', dict(command='dotnet test x')))
    OWN = ('projects', 'p', 'conv-x', 'subagents')

    def helper(self, n, age=5, text=None, **card):
        self.write(*self.OWN, f'agent-{n}.meta.json', text=json.dumps(dict(description=n, **card)))
        self.write(*self.OWN, f'agent-{n}.jsonl', text=text or self.BODY, age=age)

    def test_going_back_in_a_conversation_leaves_no_empty_room(self):
        self.open('a', told('Do it', 60), status='busy')
        self.write('projects', 'p', 'conv-a', 'subagents', 'workflows', 'wf_old', 'journal.jsonl', text=lines(dict(type='started', agentId='w', label='page')))
        self.write('projects', 'p', 'conv-a', 'subagents', 'workflows', 'wf_old', 'agent-w.jsonl', text=lines(told('Read', 30)))
        self.assertEqual(list(self.read()), ['a'])
        self.open('a', status='busy', sessionId='conv-b')  # same program, another conversation
        self.write('projects', 'p', 'conv-b.jsonl', text=lines(told('Otherwise', 5)))
        self.assertEqual({i: len(x['agents']) for i, x in self.read(20).items()}, {'b': 0})

    def test_a_session_started_again_has_one_room(self):
        self.open('a', told('Do it', 60), status='busy')
        twin = dict(status='busy', sessionId='conv-b', hostSessionId='local_a')
        self.open('twin', startedAt=time.time() * 1000, **twin)  # its old program is still closing
        self.assertEqual(list(self.read()), ['a'])
        self.open('twin', startedAt=(time.time() - 300) * 1000, **twin)  # two programs that stay: nothing is hidden
        self.assertEqual(sorted(self.read()), ['a', 'b'])
        self.open('twin', startedAt=time.time() * 1000, **twin)  # already seen: never hidden
        self.assertEqual(sorted(self.read()), ['a', 'b'])
        os.remove(os.path.join(self.base, 'sessions', 'a.json'))
        self.assertEqual(list(self.read()), ['b'])

    def test_helpers(self):
        for n, age, card in (('alive', 5, {}), ('over', 5, dict(finished=True)), ('dead', 5 * 3600, {}), ('silent', 70 * 60, {})):
            self.helper(n, age, **card)
        self.helper('given', 120, lines(says('There it is')))
        s = self.one(told('Do it', 300), says('I wait for them.', 200))
        self.assertEqual((s['state'], s['activity'], s['kind']), ('working', 'Follows its helper', 'tests'))
        self.assertEqual(s['agents'], [dict(id='alive', name='Alive', activity='Runs tests')])
        self.helper('alive', finished=True)
        s = self.read()['x']
        self.assertEqual((s['state'], s['agents']), ('idle', []))

    def workflow(self, i, *journal, bodies=()):
        self.write(*self.OWN, 'workflows', i, 'journal.jsonl', text=lines(*journal))
        for n in bodies:
            self.write(*self.OWN, 'workflows', i, f'agent-{n}.jsonl', text=self.BODY)

    def test_workflow(self):
        start = lambda n, phase: dict(type='started', agentId=n, label='check: ' + n, phase=phase)
        self.workflow('wf_1', dict(type='launched'), start('w1', 'Code'), start('w2', 'Check'), dict(type='result', agentId='w1'), bodies=('w1', 'w2'))
        self.write('projects', 'p', 'conv-x', 'workflows', 'scripts', 'shop-wf_1.js',
                   text="export const meta = {\n  name: 'shop',\n  description: 'Check the {shop}\\'s pages',\n  phases: [{ title: 'Code' }, { title: 'Check' }],\n}\nconst x = { title: 'no' }\n")
        s = self.one(told('Do it', 300), says('I wait.', 200))
        self.assertEqual([(a['id'], a['name'], a['activity']) for a in s['agents']], [('w2', 'Check: w2', 'Runs tests')])
        x = s['tasks'][0]
        self.assertEqual((x['id'], x['title'], x['state'], x['progress'], x['count'], x['detail']), ('wf_1', 'Check the {shop}\'s pages', 'running', None, [2, 2], 'Check · 1 of 2 helpers done'))
        now = time.time()
        self.write('projects', 'p', 'conv-x', 'workflows', 'wf_1.json', text=json.dumps(dict(status='completed', agentCount=2, startTime=(now - 600) * 1000, durationMs=590_000)))
        s = self.read()['x']
        x = s['tasks'][0]
        self.assertEqual((s['state'], s['agents'], x['state'], x['progress'], x['result']), ('idle', [], 'done', 1.0, 'Done · 2 helpers · 9 min'))
        self.assertAlmostEqual(x['ended'], now - 10, delta=1)
        self.assertEqual(self.read(cc.WORKFLOW_TOLD + 120)['x']['tasks'], [])

    def test_stopped_and_dead_workflows(self):
        self.workflow('wf_2', dict(type='started', agentId='w3', label='cut'), bodies=('w3',))
        self.write('projects', 'p', 'conv-x', 'workflows', 'wf_2.json', text='{"status": "killed"}')
        self.workflow('wf_3', dict(type='started', agentId='w4', label='old'), bodies=('w4',))
        for n in ('journal', 'agent-w4'):
            os.utime(os.path.join(self.base, *self.OWN, 'workflows', 'wf_3', n + '.jsonl'), (time.time() - 9000,) * 2)
        s = self.one(told('Do it', 300), says('Done.', 200))
        self.assertEqual([(x['id'], x['state'], x['result']) for x in s['tasks']], [('wf_2', 'failed', 'Stopped · 1 helper')])
        self.assertEqual(s['agents'], [])


if __name__ == '__main__':
    unittest.main()
