"""Reports, state, server, settings, command and MCP: everything in a temporary folder, no window.   python -m unittest discover tests"""
import http.client
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from engine import config, reports, server, state, texts  # noqa: E402


def settings(**values):
    s = config.read_json(os.path.join(ROOT, 'settings.example.json'))
    s['sources']['claude_code'] = False
    return dict(s, problems=[], **values) if values else dict(s, problems=[])


class Base(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = folder.name
        texts.use('en')

    def engine(self, **values):
        e = state.Engine(settings(**values), self.home)
        self.addCleanup(e.close)
        return e

    def report(self, id, **fields):
        reports.update(self.home, dict(fields, id=id))

    def age(self, id, seconds, now):
        os.utime(os.path.join(self.home, 'reports', id + '.json'), (now - seconds,) * 2)


class Notes(Base):
    """What a finished session leaves on the desk."""

    def setUp(self):
        super().setUp()
        self.now, self.e, self.there = 1_800_000_000.0, self.engine(), []
        self.e.keep, self.e.sources = False, [('claude_code', type('S', (), {'read': lambda _, now: self.there})())]

    def see(self, state, after=0, **last):
        """A reading of the engine, `after` seconds later; dates of `last`: seconds before then."""
        self.now += after
        last = {**dict(text='Done', error=False, date=0, turn=0, human=1e6, over=bool(state == 'idle')), **last}
        last.update({k: self.now - last[k] for k in ('date', 'turn', 'human')})
        self.there = [dict(id='s', name='Session', state=state, last=last)]
        return self.e.compose(self.now, self.e.sessions(self.now))['notes']

    def test_going_back_keeps_the_room(self):
        self.now += 100
        def rooms(*there):
            self.there = [dict(id=i, name=i, state='working', host=h) for i, h in there]
            return [r['id'] for r in self.e.compose(self.now, self.e.sessions(self.now))['rooms']]
        others = (('b', '2'), ('c', ''))
        self.assertEqual(rooms(('a', '1'), *others), ['a', 'b', 'c'])
        self.e.notes['a'] = dict(name='a', date=self.now, worked=90, error=False, text='Done')
        self.assertEqual(rooms(*others, ('a2', '1')), ['a2', 'b', 'c'])
        self.assertNotIn('a', self.e.notes)
        self.assertEqual(rooms(*others, ('a', '1')), ['a', 'b', 'c'])  # back to the first one
        self.assertEqual(rooms(*others, ('a', '1'), ('a2', '1')), ['a', 'b', 'c', 'a2'])
        self.e.notes['a'] = dict(name='a', date=self.now, worked=90, error=False, text='Done')
        self.assertEqual(rooms(*others, ('a2', '1')), ['b', 'c', 'a2'])  # one of the two is closed: the other keeps its own room
        self.assertIn('a', self.e.notes)

    def finish(self, worked, **last):
        self.see('working', text='', turn=worked)
        self.see('idle', 1, **last)
        return self.see('idle', 6, **{k: v + 6 if k in ('date', 'turn', 'human') else v for k, v in dict(dict(date=0, turn=worked), **last).items()})

    def test_left_then_seen(self):
        self.assertEqual([], self.see('idle'))  # never seen at work
        n, = self.finish(600)
        self.assertEqual(('s', 'Session', 'Done', False, '10 min'), (n['id'], n['name'], n['text'], n['error'], n['worked']))
        self.assertEqual([], self.see('working', 5, text='', turn=0))  # woken up: the note waits
        self.assertEqual('Done', self.see('idle', 5, turn=5, text='Again')[0]['text'])  # quiet for a moment only: still the one before
        n, = self.see('idle', 6, turn=11, date=6, text='Again')
        self.assertEqual('Again', n['text'])
        self.e.forget_notes({'s': n['date'] - 1})
        self.assertEqual(['s'], list(self.e.notes))  # a newer one than the one looked at
        self.e.forget_notes({'s': n['date'], 'other': 1})
        self.assertEqual({}, self.e.notes)

    def test_none(self):
        self.assertEqual([], self.finish(20))                       # less than a minute
        self.assertEqual([], self.finish(600, text=''))             # stopped by the human
        self.assertEqual([], self.finish(600, human=9, turn=9))     # answered between two readings
        self.assertEqual([], self.finish(600, date=900, over=True))  # only a program left behind has moved
        self.see('working', 5, text='', turn=600)
        self.assertEqual([], self.see('waiting', 5))
        self.e.working = {'s': self.now - 40000}  # from the run before: answered, then woken up by itself
        self.e.seen_working = {}
        self.see('idle', date=0, turn=10, human=500)
        self.assertEqual([], self.see('idle', 6, date=6, turn=16, human=506))

    def test_question(self):
        self.see('working', text='', turn=600)
        self.see('waiting', 1, text='Do I publish?')
        self.see('working', 3000, text='', turn=0)       # goes on by itself, and does not ask again
        self.see('idle', 20, text='All done', turn=20)
        n, = self.see('idle', 6, text='All done', turn=26, date=6)
        self.assertEqual('All done', n['text'])
        self.assertEqual([], self.see('waiting', 5, text='Do I publish?'))
        self.assertIn('s', self.e.notes)                 # hidden, not lost
        self.see('working', 36000, text='', human=2, turn=2)
        self.see('idle', 90, human=92, turn=92)
        n, = self.see('idle', 6, human=98, turn=98, date=6)
        self.assertEqual('1 min', n['worked'])           # the time spent waiting for the answer does not count

    def test_error_never_seen_at_work(self):
        self.see('idle', date=900)
        self.see('idle', 60, text='', error=True)
        n, = self.see('idle', 6, text='', error=True, date=6)
        self.assertTrue(n['error'])
        self.e.forget_notes({'s': n['date']})
        self.see('idle', 15, text='', error=True, date=21)
        self.assertEqual([], self.see('idle', 15, text='', error=True, date=36))  # looked at: it does not come back

    def test_answered(self):
        self.finish(600)
        self.assertEqual([], self.see('idle', 30, human=2, date=40, turn=640))

    def test_error_even_quick(self):
        n, = self.finish(5, text='', error=True)
        self.assertEqual((True, ''), (n['error'], n['worked']))

    def test_finished_while_nobody_was_reading(self):
        self.e.working = {'s': self.now - 40000}  # from the run before
        self.see('idle', date=39400, turn=40000, human=40000)
        n, = self.see('idle', 6, date=39406, turn=40006, human=40006)
        self.assertEqual((self.now - 39406, '10 min'), (n['date'], n['worked']))

    def test_kept_from_one_start_to_the_next(self):
        self.finish(600)
        self.e.keep = True
        self.e.save()
        e = self.engine()
        self.assertEqual(self.e.notes, e.notes)
        config.write_json(os.path.join(self.home, 'notes.json'), {'notes': {'a': 3, 'b': {'name': 1}}, 'working': []})
        e = self.engine()
        self.assertEqual(({}, {}), (e.notes, e.working))

    def test_report(self):
        """A report has no last message: the result of its last task."""
        e, now = self.engine(), time.time()
        self.report('r', name='Agent', state='working', tasks=[dict(id='t', title='Tests', progress=.5)])
        e.compose(now, e.sessions(now))
        self.report('r', state='idle', tasks=[dict(id='t', state='done', result='All passed')])
        e.working['r'] = now - 300
        self.age('r', 0, now + 2)
        e.compose(now + 3, e.sessions(now + 3))
        n, = e.compose(now + 9, e.sessions(now + 9))['notes']
        self.assertEqual(('r', 'Agent', False, '5 min'), (n['id'], n['name'], n['error'], n['worked']))
        self.assertIn('All passed', n['text'])


class Reports(Base):
    def test_merge(self):
        self.report('a', name='One', tasks=[dict(id='t', title='T', progress='1/4')], agents=[dict(id='h', name='H', activity='x')])
        self.report('a', activity='Reads', tasks=[dict(id='t', progress='50%')], agents=[dict(id='h', remove=True)])
        r, = self.engine().sources[0][1].read(time.time())
        self.assertEqual((r['name'], r['activity'], r['state'], r['tasks'][0]['title'], r['tasks'][0]['progress'], r['agents']), ('One', 'Reads', 'running', 'T', .5, []))

    def test_wrong_id(self):
        for i in ('', '../x', 'a/b', '.x', 'x' * 81, None, 5):
            with self.assertRaises(ValueError):
                self.report(i, name='x')

    def test_rubbish_never_stops_the_engine(self):
        e = self.engine()
        for i, body in enumerate(['', '[]', 'null', '{"tasks": 3}', '{"tasks": [1, null, {"id": {}}]}', '{"name": {"a": 1}, "state": "x", "pid": "y"}', '{"agents": [[]], "messages": "z"}',
                                  '{"tasks": [{"id": "t", "progress": "9/0", "end": "99:99"}]}', '{"tasks": [{"id": "t", "progress": 1e999, "end": -1}]}']):
            with open(os.path.join(self.home, 'reports', f'r{i}.json'), 'w') as f:
                f.write(body)
        s = e.read()
        json.dumps(s, allow_nan=False)
        self.assertEqual(e.trouble, {})


    def stored(self, id='a'):
        return config.read_json(os.path.join(self.home, 'reports', id + '.json'))

    def test_the_same_end_said_again(self):
        now = time.time()
        said = time.strftime('%H:%M', time.localtime(now - 1500))
        self.report('a', tasks=[dict(id='t', end=now - 1500)])
        for _ in range(2):  # 25 minutes late: not tomorrow
            self.report('a', tasks=[dict(id='t', progress='1/2', end=said)])
        self.assertEqual(self.stored()['tasks'][0]['end'], now - 1500)
        self.report('a', tasks=[dict(id='t', end=time.strftime('%H:%M', time.localtime(now + 7200)))])
        self.assertGreater(self.stored()['tasks'][0]['end'], now + 7000)

    def test_started_again_from_scratch(self):
        self.report('a', tasks=[dict(id='t', title='T', progress='8/8', detail='x', end=time.time() - 9000, state='done', result='Good')])
        ended = self.stored()['tasks'][0]['ended']
        self.report('a', activity='Else')
        self.assertEqual(self.stored()['tasks'][0]['ended'], ended)
        self.report('a', tasks=[dict(id='t', state='running')])
        t = self.stored()['tasks'][0]
        self.assertEqual((t.pop('started') > 0, t), (True, dict(id='t', title='T', state='running')))

    def test_many_messages_at_once(self):
        threads = [threading.Thread(target=lambda: [self.report('a', messages=[dict(to='b', text='x')]) for _ in range(5)]) for _ in range(5)]
        for x in threads:
            x.start()
        for x in threads:
            x.join()
        self.assertEqual(len(self.stored()['messages']), 25)

    def test_nothing_left_behind(self):
        self.report('a', state='waiting', question='Q?', agents=[dict(id='h')])
        self.report('a', question='')
        self.assertNotIn('state', self.stored())
        self.report('a', question='Q?')
        self.report('a', state='closed')
        self.report('a', activity='x', pid=2 ** 22 + 1)
        self.assertEqual(set(self.stored()), {'activity', 'pid'})
        self.report('a', activity='y')  # its program is gone, but it speaks
        self.assertEqual(len(self.engine().read()['rooms']), 1)

    def test_kind_ends_with_the_task(self):
        self.report('a', kind='tests', tasks=[dict(id='t'), dict(id='u')])
        self.report('a', tasks=[dict(id='t', state='done')])
        self.assertEqual(self.stored()['kind'], 'tests')
        self.report('a', tasks=[dict(id='u', state='done')])
        self.assertNotIn('kind', self.stored())

    def test_needs_an_id(self):
        for k in ('tasks', 'agents'):
            with self.assertRaises(ValueError):
                self.report('a', **{k: [dict(title='x')]})

    def test_back_to_work(self):
        self.report('a', state='idle')
        self.report('a', activity='Writes', tasks=[dict(id='t', progress='1/4')], agents=[dict(id='h')])
        r, = self.engine().sources[0][1].read(time.time())
        self.assertEqual((r['state'], len(r['agents'])), ('running', 1))
        self.report('a', state='idle', agents=[])
        self.report('a', tasks=[dict(id='t', state='done')])
        r, = self.engine().sources[0][1].read(time.time())
        self.assertEqual((r['state'], r['agents']), ('idle', []))

    def test_received(self):
        self.report('a', mood='happy', name='A')  # unknown: ignored
        for wrong in (dict(tasks=[dict(id='t', progress='abc')]), dict(tasks=[dict(id='t', end='soon')]), dict(tasks=[dict(id='t', state='x')]), dict(tasks='t'), dict(state='x'), dict(kind='x')):
            with self.assertRaises(ValueError, msg=wrong):
                self.report('a', **wrong)
        with self.assertRaises(ValueError):
            for _ in range(3):
                self.report('a', name='x' * 400_000, activity='y' * 400_000, question='z' * 400_000)

    def test_many_tasks(self):
        for i in range(60):
            self.report('a', tasks=[dict(id=f't{i}', state='done' if i else 'running')])
        r, = self.engine().sources[0][1].read(time.time())
        ids = [t['id'] for t in r['tasks']]
        self.assertTrue(ids[0] == 't0' and ids[-1] == 't59' and len(ids) == reports.MOST['tasks'], ids)

    def test_done_then_again(self):
        self.report('a', tasks=[dict(id='t', state='failed', result='Bad')])
        self.report('a', tasks=[dict(id='t', progress='1/2')])
        r, = self.engine().sources[0][1].read(time.time())
        self.assertEqual((r['tasks'][0]['state'], r['tasks'][0]['result']), ('running', ''))


class State(Base):
    def test_one_bad_report_never_freezes_the_others(self):
        e, now = self.engine(), time.time()
        self.report('good', name='Good')
        bad = {'ms': '{"tasks": [{"id": "t", "end": %d}]}' % ((now + 3600) * 1000), 'far': '{"tasks": [{"id": "t", "end": 1e14}]}', 'half': r'{"name": "\ud83d", "tasks": [{"id": "t", "detail": "x\ud83d", "state": "done"}]}',
               'deep': '[' * 100_000, 'deeper': '{"a":' * 50_000}
        for i, body in bad.items():
            with open(os.path.join(self.home, 'reports', i + '.json'), 'w') as f:
                f.write(body)
        for _ in range(3):
            s = e.read()
        rooms = {r['id']: r for r in s['rooms']}
        self.assertLessEqual({'good', 'ms', 'far', 'half'}, set(rooms))
        self.assertEqual(rooms['ms']['tasks'][0]['end'], state.clock(now + 3600, now))
        self.assertIn('deep.json', s['notice'])
        json.dumps(s).encode()

    def test_a_poor_source(self):
        e = self.engine()
        self.report('a')

        class Poor:
            def read(self, now):
                return [dict(id='x', tasks=[{}, {'progress': .5}], agents=[{}], messages=[{}])]
        e.sources.append(('poor', Poor()))
        self.assertEqual({r['id'] for r in e.read()['rooms']}, {'a', 'x'})
        e.settings['sources'] = {'reports': True, 'missing': True}
        debug = os.environ.pop('STATIONSIDE_DEBUG', None)
        try:
            e.load_sources()
        finally:
            if debug:
                os.environ['STATIONSIDE_DEBUG'] = debug
        self.assertIn('missing', e.read()['notice'])

    def test_done_then_closed_at_once(self):
        e = self.engine()
        self.report('a', name='A', state='closed', tasks=[dict(id='t', title='T', state='done', result='Good')])
        self.report('b', name='B', pid=2 ** 22 + 1, tasks=[dict(id='t', title='T', state='failed', result='Bad')])
        for _ in range(2):
            s = e.read()
        self.assertEqual((s['rooms'], sorted(d['result'] for d in s['done'])), ([], ['Bad', 'Good']))

    def test_a_late_task_stays_late(self):
        e, now = self.engine(), time.time()
        said = time.strftime('%H:%M', time.localtime(now + 120))
        path = os.path.join(self.home, 'reports', 'a.json')
        config.write_json(path, dict(tasks=[dict(id='t', end=said)]))
        e.compose(now, e.sessions(now))
        later = now + 3600
        config.write_json(path, dict(tasks=[dict(id='t', end=said, detail='still')]))
        os.utime(path, (later, later))
        self.assertTrue(e.compose(later, e.sessions(later))['rooms'][0]['tasks'][0]['late'])

    def test_report_of_a_session_that_another_source_follows(self):
        e, there = self.engine(), [dict(id='c', name='Conversation', state='working', updated=1.0)]
        e.sources.insert(0, ('claude_code', type('S', (), {'read': lambda self, now: there})()))
        self.report('c', within='claude_code', tasks=[dict(id='t', title='T', progress='1/2')])
        r, = e.read()['rooms']
        self.assertEqual((r['name'], len(r['tasks'])), ('Conversation', 1))
        self.assertGreater(e.sessions(time.time())['c']['tasks'][0]['updated'], 1.0)
        self.report('c', within='claude_code', tasks=[dict(id='t', state='done', result='Good')])
        there.clear()
        s = e.read()
        self.assertEqual((s['rooms'], s['sleeping'], s['done'][0]['result']), ([], [], 'Good'))

    def test_a_source_turned_off(self):
        e, there = self.engine(), [dict(id='c', name='Conversation')]
        e.sources.insert(0, ('claude_code', type('S', (), {'read': lambda self, now: there})()))
        self.report('c', within='claude_code', name='Mine', tasks=[dict(id='t', progress='1/2')])
        e.read()
        e.trouble['mine'], e.settings['sources'] = (3, 'x'), {'reports': True, 'claude_code': False, 'mine': False}
        e.load_sources()
        s = e.read()
        self.assertEqual(([r['name'] for r in s['rooms']], s['notice']), (['Mine'], ''))
        e.settings['sources'] = {'reports': True, 'my-tool': True}
        e.load_sources()
        self.assertIn('my-tool', e.read()['notice'])

    def test_what_a_session_uses(self):
        self.report('here', name='Here', pid=os.getpid())
        self.report('unknown', name='Unknown')
        e, now = self.engine(), time.time()
        e.machine.total_memory = lambda: 16 << 30
        e.read(now - 20)
        time.sleep(.3)
        rooms = {r['id']: r['uses'] for r in e.read(now)['rooms']}
        self.assertIsNone(rooms['unknown'])
        self.assertTrue(0 <= rooms['here']['cpu'] <= 100 and 0 <= rooms['here']['memory'] <= 100, rooms)

    def test_an_end_that_moves(self):
        e, now = self.engine(), time.time()
        task = dict(id='t', end=now + 600)
        e.sources = [('mine', type('S', (), {'read': lambda self, now: [dict(id='x', tasks=[task])]})())]
        e.read()
        task['end'] = now + 4200
        self.assertEqual(e.read()['rooms'][0]['tasks'][0]['end'], state.clock(now + 4200, now))

    def test_two_runs_between_two_readings(self):
        self.report('a', tasks=[dict(id='t', state='done', result='One')])
        self.engine().read()
        self.report('a', tasks=[dict(id='t', state='running')])
        self.report('a', tasks=[dict(id='t', state='failed', result='Two')])
        for _ in range(2):
            s = self.engine().read()
        self.assertEqual(sorted(d['result'] for d in s['done']), ['One', 'Two'])

    def test_an_old_closed_report(self):
        self.report('a', state='closed', tasks=[dict(id='t', state='done')])
        self.age('a', 8 * 86400, time.time())
        self.assertEqual((len(self.engine().read()['done']), os.listdir(os.path.join(self.home, 'reports'))), (1, []))

    def test_to_everybody_present(self):
        e = self.engine()
        for i in 'ab':
            self.report(i)
        self.report('a', messages=[dict(id='1', to='*', text='Hi')])
        e.read()
        self.report('c')
        self.assertEqual([m['to'] for m in e.read()['messages']], ['b'])

    def test_a_question_left_behind(self):
        e, now = self.engine(), time.time()
        self.report('a', question='?')
        self.age('a', 25 * 3600, now)
        self.assertEqual(len(e.compose(now, e.sessions(now))['sleeping']), 1)

    def test_broken_memory(self):
        for name, body in (('rooms', {'order': 3}), ('done', {'x': 1, 'y': {'date': 1e20, 'title': '', 'result': '', 'room': '', 'room_name': ''}}),
                           ('tasks', {'a|t': {'points': [[1]], 'steps': []}, 'b': 4}), ('rhythm', {'absence': 'x', 'level': 'y'})):
            config.write_json(os.path.join(self.home, name + '.json'), body)
        self.report('a', tasks=[dict(id='t', progress='1/2')])
        self.assertEqual(len(self.engine().read()['rooms']), 1)

    def test_end_from_the_pace(self):
        e, now = self.engine(), time.time()
        for minutes, step in ((30, 1), (20, 2), (10, 3)):
            self.report('a', tasks=[dict(id='t', title='T', progress=f'{step}/6')])
            self.age('a', minutes * 60 - 300, now)
            s = e.compose(now, e.sessions(now))
        t, = s['rooms'][0]['tasks']
        self.assertTrue(t['estimated'])
        self.assertEqual(t['end'], state.clock(now - 300 + 30 * 60, now))

    def test_done_goes_to_the_archives_once(self):
        e = self.engine()
        self.report('a', name='A', tasks=[dict(id='t', title='T', progress='1/2')])
        e.read()
        self.report('a', tasks=[dict(id='t', state='failed', result='Broken')])
        for _ in range(3):
            s = e.read()
        self.assertEqual([(d['title'], d['result'], d['ok'], d['room_name']) for d in s['done']], [('T', 'Broken', False, 'A')])
        again = self.engine().read()  # remembered after a restart
        self.assertEqual(len(again['done']), 1)
        self.report('a', tasks=[dict(id='t', state='running', progress='0/2', result='')])
        e.read()
        self.report('a', tasks=[dict(id='t', state='done', result='Good')])
        self.assertEqual(len(e.read()['done']), 2)

    def test_fewer_days_hide_without_erasing(self):
        e, now = self.engine(), time.time()
        old = dict(duration=None, room='a', room_name='A', title='T', result='', ok=True)
        e.archives = {str(d): dict(old, date=now - d * 86400) for d in (2, 20, 91)}
        shown = lambda days: (e.settings.update(archive_days=days), sorted(d['id'] for d in e.read()['done']))[1]
        self.assertEqual((shown(14), shown(1), shown(30)), (['2'], [], ['2', '20']))
        self.assertEqual(sorted(config.read_json(os.path.join(self.home, 'done.json'))), ['2', '20'])

    def test_silence_then_sleep(self):
        e, now = self.engine(), time.time()
        self.report('a', state='working')
        for age, there, idle in ((60, True, False), (700, True, True), (25 * 3600, False, True), (8 * 86400, None, None)):
            self.age('a', age, now)
            s = e.compose(now, e.sessions(now))
            self.assertEqual([len(s['rooms']), len(s['sleeping'])], [1, 0] if there else [0, 1] if there is False else [0, 0], age)
            if there:
                self.assertEqual(s['rooms'][0]['state'] == 'idle', idle)
                self.assertEqual(bool(s['rooms'][0]['idle_since']), idle)

    def test_night_when_nobody_is_up(self):
        e, now = self.engine(), time.time()
        e.machine.state = lambda now, active, up: dict(night=not (active or up))
        night = lambda: e.compose(now, e.sessions(now))['pc']['night']
        self.assertTrue(night())  # nobody at all
        self.report('a')
        self.age('a', 1000, now)
        self.assertFalse(night())  # at the cafeteria
        self.age('a', 1900, now)
        self.assertTrue(night())  # gone to bed
        self.report('b', question='?')
        self.assertFalse(night())  # asked a moment ago
        self.age('b', 1900, now)
        self.assertTrue(night())  # has waited long enough: leaves a note, goes to bed
        self.report('c', state='working')
        self.assertFalse(night())
        e.settings['night_after_minutes'] = 40
        reports.remove(self.home, 'c') if hasattr(reports, 'remove') else os.remove(os.path.join(self.home, 'reports', 'c.json'))
        self.assertFalse(night())  # a longer break

    def test_messages(self):
        e = self.engine()
        for i, name in (('a', 'Alpha'), ('b', 'Beta'), ('c', 'Gamma')):
            self.report(i, name=name)
        self.report('a', messages=[dict(id='1', to='beta', text='Hi'), dict(id='2', to='*', text='All'), dict(id='3', to='nobody', text='Lost'), dict(id='4', to='a', text='Me')])
        self.assertEqual(sorted((m['from'], m['to'], m['text']) for m in e.read()['messages']), [('a', 'b', 'All'), ('a', 'b', 'Hi'), ('a', 'c', 'All')])

    def test_rooms_keep_their_place(self):
        e = self.engine(max_rooms=2)
        self.report('b')
        e.read()
        self.report('a')
        e.read()
        self.report('b', question='?')
        self.assertEqual([r['id'] for r in e.read()['rooms']], ['b', 'a'])
        self.report('c', question='!')
        s = e.read()
        self.assertEqual(([r['id'] for r in s['rooms']], [r['id'] for r in s['sleeping']]), (['b', 'c'], ['a']))

    def test_a_broken_source_is_put_aside(self):
        e = self.engine()
        self.report('a')
        e.read()
        e.sources[0][1].read = lambda now: 1 / 0
        debug = os.environ.pop('STATIONSIDE_DEBUG', None)
        try:
            e.read()
            s = e.read()
        finally:
            if debug:
                os.environ['STATIONSIDE_DEBUG'] = debug
        self.assertEqual(len(s['rooms']), 1)
        self.assertIn('reports', s['notice'])


class Settings(Base):
    def test_change(self):
        path = os.path.join(self.home, 'settings.json')
        config.write_json(path, {'home': 'kept', 'sound': {'volume': .2}})
        s = config.load(path)
        config.change(s, {'sound': {'on': True}, 'yellow_alert': 40}, path)
        self.assertEqual((s['sound']['on'], s['sound']['volume'], s['yellow_alert'], config.read_json(path)['home']), (True, .2, 40, 'kept'))
        before = config.read_json(path)
        for wrong in ({}, {'home': '/x'}, {'port': 1}, {'yellow_alert': 'a'}, {'red_alert': 900}, {'sound': 3}, {'sound': {'volume': 7}}, {'sound': {'on': 'yes'}}, {'sources': {'reports': 'no'}}, {'engine_room': {'disks': 1}}, {'engine_room': 2}, {'browser': 'C:/x.exe'}, {'browser': 1}, {'window': 'none'}, {'x': 1}, [], None):
            with self.assertRaises(ValueError, msg=wrong):
                config.change(s, wrong, path)
        self.assertEqual(config.read_json(path), before)

    def test_red_never_below_yellow(self):
        path = os.path.join(self.home, 'settings.json')
        s = config.load(path)
        config.change(s, {'red_alert': 30}, path)
        self.assertEqual((s['yellow_alert'], s['red_alert']), (30, 30))
        config.change(s, {'yellow_alert': 90}, path)
        self.assertEqual((s['yellow_alert'], s['red_alert']), (90, 90))

    def test_wrong_file(self):
        path = os.path.join(self.home, 'settings.json')
        config.write_json(path, {'window': 'x', 'browser': 'firefox', 'sources': {'claude_code': 'no'}, 'sound': {'volume': 9}, 'max_rooms': 5})
        s, d = config.load(path), config.read_json(os.path.join(ROOT, 'settings.example.json'))
        self.assertEqual((len(s['problems']), s['window'], s['browser'], s['sources'], s['sound'], s['max_rooms']), (4, 'app', 'auto', d['sources'], d['sound'], 5))

    def test_example_and_page_agree(self):
        d = config.read_json(os.path.join(ROOT, 'settings.example.json'))
        self.assertLessEqual(set(config.FROM_THE_PAGE), set(d))
        with open(os.path.join(ROOT, 'web', 'options.js'), encoding='utf-8') as f:
            for key in re.findall(r"key: '([\w.]+)'", f.read()):
                a, _, b = key.partition('.')
                self.assertTrue(a in config.FROM_THE_PAGE and (not b or b in d[a]), key)
        with open(os.path.join(ROOT, 'docs', 'SETTINGS.md'), encoding='utf-8') as f:
            told = f.read()
        for key in d:
            self.assertIn(f'`{key}`', told)


class Web(Base):
    def setUp(self):
        super().setUp()
        self.old, os.environ['STATIONSIDE_SETTINGS'] = os.environ.get('STATIONSIDE_SETTINGS'), os.path.join(self.home, 'settings.json')
        self.loop = state.Loop(state.Engine(settings(), self.home))
        self.server = server.Server(self.loop, self.home)
        threading.Thread(target=self.server.serve_forever, args=(.05,), daemon=True).start()
        self.loop.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.loop.finish()
        os.environ.pop('STATIONSIDE_SETTINGS')
        if self.old:
            os.environ['STATIONSIDE_SETTINGS'] = self.old

    def ask(self, path, body=None, key=None, **headers):
        c = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=30)
        self.addCleanup(c.close)
        headers = {k.replace('_', '-'): v for k, v in headers.items()}
        c.request('POST' if body is not None else 'GET', f'/{key or self.server.key}/{path}', json.dumps(body) if body is not None else None, headers)
        r = c.getresponse()
        return r.status, r.read()

    def test_page_and_state(self):
        self.assertEqual(self.ask('')[0], 200)
        self.assertEqual(self.ask('words.js')[0], 200)
        self.assertEqual(self.ask('index.html?exemple=1&vitrine=*')[0], 200)  # the demonstration of the guide
        code, body = self.ask('state')
        self.assertEqual((code, json.loads(body)['can_compact']), (200, False))

    def test_a_change_is_never_undone_by_an_old_reading(self):
        self.ask('state')
        self.loop.stopped = True  # no new reading any more
        self.loop.wake.set()
        self.loop.join(10)
        self.loop.refresh = lambda: None
        self.loop.engine.notes = {i: dict(name=i, date=5.0, worked=70, error=False, text='') for i in 'ab'}
        self.assertTrue(json.loads(self.ask('action', {'do': 'seen', 'notes': {'a': 5.0, 'b': 4}})[1])['ok'])
        self.assertEqual([], [i for i in self.loop.engine.notes if i != 'b'])
        for wrong in ({}, {'notes': {}}, {'notes': 3}, {'notes': {'b': 'x'}}):
            self.assertFalse(json.loads(self.ask('action', dict(wrong, do='seen'))[1])['ok'], wrong)
        self.assertTrue(json.loads(self.ask('action', {'do': 'settings', 'values': {'archive_days': 3, 'sound': {'on': True}}})[1])['ok'])
        s = json.loads(self.ask('state')[1])['settings']
        self.assertEqual((s['archive_days'], s['sound']['on'], 'home' in s, 'languages' in s), (3, True, False, True))

    def test_only_from_here(self):
        self.assertEqual(self.ask('state', key='wrong')[0], 404)
        self.assertEqual(self.ask('state', Host='evil.example')[0], 403)
        self.assertEqual(self.ask('action', {'do': 'folder'}, Origin='https://evil.example')[0], 403)
        self.assertEqual(self.ask('action', {'do': 'folder'}, Sec_Fetch_Site='cross-site')[0], 403)
        for path in ('../studio.py', '..%2fstudio.py', 'lang/../../report.py', 'C:/Windows/win.ini', '//etc/passwd', 'nothing.js'):
            self.assertEqual(self.ask(path)[0], 404, path)

    def test_an_address_for_one_time(self):
        path = self.server.once_only('?demo=1').split('/', 3)[3]
        answers = []
        for _ in range(2):
            c = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=30)
            self.addCleanup(c.close)
            c.request('GET', '/' + path)
            r = c.getresponse()
            answers.append((r.status, r.getheader('Location')))
        self.assertEqual(answers, [(302, self.server.address + '?demo=1'), (404, None)])

    def test_report_and_actions(self):
        self.assertEqual(json.loads(self.ask('report', {'id': 'h', 'name': 'By HTTP'})[1])['ok'], True)
        code, body = self.ask('report', {'id': 'h', 'name': 'x' * 1_500_000})
        self.assertEqual((code, json.loads(body)['error']), (400, 'the report is too long'))
        code, body = self.ask('report', {'id': '../h'})
        self.assertEqual((code, json.loads(body)['ok']), (400, False))
        self.assertEqual(json.loads(self.ask('action', {'do': 'settings', 'values': {'title': 'Mine', 'language': 'fr'}})[1]), {'ok': True, 'error': ''})
        s = json.loads(self.ask('state')[1])
        self.assertEqual((s['settings']['title'], s['settings']['language'], [r['name'] for r in s['rooms']]), ('Mine', 'fr', ['By HTTP']))
        for wrong in ({'do': 'x'}, {}, {'do': 'settings', 'values': {'home': '/'}}, {'do': 'reserve', 'seconds': 60}, {'do': 'compact'}):
            r = json.loads(self.ask('action', wrong)[1])
            self.assertTrue(not r['ok'] and r['error'], wrong)


class Programs(Base):
    def run_it(self, *command, text=None):
        environment = dict(os.environ, STATIONSIDE_HOME=self.home, STATIONSIDE_ID='from-environment', PYTHONIOENCODING='utf-8', PYTHONUTF8='1')
        return subprocess.run([sys.executable, *[os.path.join(ROOT, command[0])], *command[1:]], input=text, capture_output=True, encoding='utf-8', env=environment, timeout=60)

    def test_command(self):
        self.assertEqual(self.run_it('report.py', '--name', 'Été', '--task', 't', '--progress', '3/8').returncode, 0)
        self.assertNotEqual(self.run_it('report.py', '--id', '../x', '--name', 'y').returncode, 0)
        d = config.read_json(os.path.join(self.home, 'reports', 'from-environment.json'))
        self.assertEqual(d['name'], 'Été')

    def test_mcp(self):
        calls = [dict(method='initialize', params={'protocolVersion': '2025-06-18'}), dict(method='tools/list'), dict(method='tools/call', params={'name': 'report', 'arguments': {'id': 'm', 'name': 'By MCP'}}),
                 dict(method='tools/call', params={'name': 'studio_state'}), dict(method='tools/call', params={'name': 'report', 'arguments': {'id': '../m'}}), dict(method='other')]
        r = self.run_it('mcp_server.py', text='rubbish\n{"method": "notifications/initialized"}\n' + ''.join(json.dumps(dict(c, jsonrpc='2.0', id=i)) + '\n' for i, c in enumerate(calls)))
        a = [json.loads(x) for x in r.stdout.splitlines()]
        self.assertEqual([x['id'] for x in a], list(range(6)))
        self.assertEqual([t['name'] for t in a[1]['result']['tools']], ['report', 'studio_state'])
        self.assertFalse(a[2]['result'].get('isError'))
        self.assertTrue(a[4]['result']['isError'])
        self.assertIn('error', a[5])
        self.assertEqual(config.read_json(os.path.join(self.home, 'reports', 'm.json'))['state'], 'closed')

    def test_examples(self):
        self.assertEqual(self.run_it('examples/client.py').returncode, 0)
        r = self.run_it('examples/follow.py', '--id', 'f', '--title', 'F', '--', sys.executable, '-c', 'print("3/8"); print("all good")')
        self.assertEqual((r.returncode, 'all good' in r.stdout), (0, True))
        self.assertEqual(self.run_it('examples/follow.py', '--id', 'n', '--', 'no-such-program').returncode, 127)
        self.assertEqual({d['room']: d['ok'] for d in self.engine().read()['done']}, {'f': True, 'n': False})
        names = {s['id'] for s in self.engine().sources[0][1].read(time.time())}
        self.assertIn('example-python', names)
        self.assertEqual(config.read_json(os.path.join(self.home, 'reports', 'f.json'))['tasks'][0]['result'], 'all good')


if __name__ == '__main__':
    unittest.main()
