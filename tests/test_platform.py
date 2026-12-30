"""Programs, pace of the computer, window and "I'm using the computer". No window is shown, and only programs started here are touched.

    python -m unittest tests.test_platform        (from the main folder)
"""
import os
import subprocess
import sys
import tempfile
import time
import unittest
from datetime import datetime
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from engine import config, machine, processes, reserve, window  # noqa: E402
from engine.processes import Process  # noqa: E402

WINDOWS = sys.platform == "win32"
SPIN = "import time\nend = time.time() + 60\nwhile time.time() < end: pass"


def program(code):
    return subprocess.Popen([sys.executable, "-c", code], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, text=True,
                            creationflags=0x08000000 if WINDOWS else 0)  # CREATE_NO_WINDOW


def stop(p):
    p.kill()
    p.wait()
    p.stdout.close()


class Programs(unittest.TestCase):
    def test_a_real_family(self):
        start = time.time()
        parent = program("import subprocess, sys\np = subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(60)', 'my child'])\n"
                         "print(p.pid, flush=True)\np.wait()")
        try:
            child = int(parent.stdout.readline())
            everything = processes.snapshot()
            self.assertIn(child, processes.descendants(parent.pid, everything))
            self.assertIn(parent.pid, processes.descendants(os.getpid(), everything))
            self.assertNotIn(os.getpid(), processes.descendants(parent.pid, everything))
            p = everything[parent.pid]
            self.assertIn("python", p.name.lower())
            self.assertIn("my child", everything[child].command)
            self.assertLess(abs(p.started - start), 5)
            self.assertEqual(p.started, processes.started(parent.pid))
            self.assertTrue(processes.alive(child))
            subprocess.run(["taskkill", "/f", "/pid", str(child)], capture_output=True) if WINDOWS else os.kill(child, 9)
            parent.wait(10)
            self.assertFalse(processes.alive(child))
            self.assertEqual(0, processes.started(child))
        finally:
            stop(parent)
        self.assertFalse(processes.alive(parent.pid))

    def test_cores(self):
        p, w = program(SPIN), processes.Watch()
        try:
            time.sleep(0.5)
            w.update(processes.snapshot(), time.time())
            self.assertIsNone(w.cores(p.pid))
            time.sleep(1.5)
            w.update(processes.snapshot(), time.time())
            self.assertGreater(w.cores(p.pid), 0.2)  # (one, unless the computer is very busy)
            self.assertLess(w.cores(p.pid), 1.3)
        finally:
            stop(p)
        self.assertIsNone(w.cores(-1))

    def test_a_number_used_again_is_not_a_parent(self):
        everything = {1: Process(1, 0, started=50), 2: Process(2, 1, started=10), 3: Process(3, 1, started=60), 4: Process(4, 3, started=70)}
        self.assertEqual({3, 4}, processes.descendants(1, everything))
        self.assertEqual(set(), processes.descendants(9, everything))

    def test_macos_list(self):
        found = processes._ps_list(
            "    1     0   1:02:03.50 Mon Dec  7 09:08:07 2026     /sbin/launchd\n"
            "  812     1 2-00:00:01 Tue Dec 08 10:00:00 2026     /Applications/Some Browser.app/Contents/MacOS/Some Browser --flag\nnonsense\n")
        self.assertEqual({1, 812}, set(found))
        self.assertEqual(("launchd", 3723.5), (found[1].name, found[1].cpu))
        self.assertEqual(("Some Browser", 172801.0, 1), (found[812].name, found[812].cpu, found[812].parent))
        self.assertEqual(datetime(2026, 12, 7, 9, 8, 7).timestamp(), found[1].started)


class Fake:
    """A computer that says what it is told."""

    def __init__(self):
        self.load, self.card, self.idle, self.locked, self.full = 0, None, 0, False, None

    cpu = lambda self: self.load
    memory = lambda self: 40
    gpu = lambda self, ignored: self.card
    gesture = lambda self: (self.idle, self.locked)
    front = lambda self: self.full


class Pace(unittest.TestCase):
    def setUp(self):
        self.fake, self.now = Fake(), 1_000_000.0
        self.m = machine.Machine({}, {}, probe=self.fake)

    def run_for(self, seconds, active=True, touching=True):
        for _ in range(int(seconds / 3)):
            self.now += 3
            self.fake.idle = 0 if touching else self.fake.idle + 3
            self.m.measure(self.now)
            state = self.m.state(self.now, active)
        return state

    def test_levels(self):
        self.assertEqual("normal", self.m.state(self.now, False)["level"])  # nothing seen yet
        self.fake.load, self.fake.card = 60, 10
        self.assertEqual(dict(cpu=60, gpu=10, memory=40, level="busy", night=False, present=True, playing=False), self.run_for(30))
        self.fake.load = 50  # not ten points below
        self.assertEqual("busy", self.run_for(60)["level"])
        self.fake.load = 40
        self.assertEqual("normal", self.run_for(60)["level"])
        self.fake.card = 95
        self.assertEqual("full", self.run_for(60)["level"])
        self.fake.load = self.fake.card = 1
        self.assertEqual("normal", self.run_for(60, active=True)["level"])
        self.assertEqual("calm", self.run_for(6, active=False)["level"])

    def test_night(self):
        self.assertFalse(self.run_for(19 * 60, active=False)["night"])
        self.assertTrue(self.run_for(2 * 60, active=False)["night"])
        self.assertFalse(self.run_for(3, active=True)["night"])

    def test_absence_and_return(self):
        self.run_for(30)
        left = self.now
        self.assertTrue(self.run_for(9 * 60, touching=False)["present"])
        self.assertFalse(self.run_for(2 * 60, touching=False)["present"])
        self.assertIsNone(self.m.returned(self.now))
        self.assertTrue(self.run_for(3)["present"])
        self.assertEqual(dict(since=left, until=self.now), self.m.returned(self.now))
        self.assertIsNone(self.m.returned(self.now + 200))

    def test_lock_sleep_and_film(self):
        self.run_for(30)
        self.fake.locked = True
        self.assertFalse(self.run_for(3, touching=False)["present"])
        self.fake.locked = False
        self.assertTrue(self.run_for(3)["present"])
        self.assertIsNone(self.m.returned(self.now))  # too short to be announced
        self.now += 3600  # the computer slept
        self.run_for(3)
        self.assertAlmostEqual(3603, self.now - self.m.returned(self.now)["since"])
        self.fake.full = 77, True
        state = self.run_for(3600, touching=False)
        self.assertTrue(state["present"] and state["playing"])
        self.m.ignore = {77}
        self.assertFalse(self.run_for(3)["playing"])

    def test_unknown_human(self):
        self.fake.gesture = lambda: None
        self.assertTrue(self.run_for(3600)["present"])
        self.fake.gesture = lambda: (None, self.fake.locked)
        self.assertTrue(self.run_for(3600)["present"])
        self.fake.locked = True
        self.assertFalse(self.run_for(3600)["present"])
        self.fake.locked = False
        self.assertTrue(self.run_for(3)["present"])
        self.assertAlmostEqual(3603, self.now - self.m.returned(self.now)["since"])

    def test_memory(self):
        self.fake.load = 90
        self.run_for(30)
        self.run_for(20 * 60, touching=False)
        kept, away, idle = self.m.keep(), self.now, self.fake.idle
        self.m = machine.Machine({}, kept, resumed=True, probe=self.fake)
        self.assertEqual("full", self.m.state(self.now, True)["level"])
        self.run_for(3)
        self.assertIsNotNone(self.m.returned(self.now))
        # Started much later: still nobody, or somebody who has already been there a while.
        self.m, self.now, self.fake.idle = machine.Machine({}, kept, probe=self.fake), away, idle
        self.assertFalse(self.run_for(3, touching=False)["present"])
        self.m, self.now = machine.Machine({}, kept, probe=self.fake), away
        self.assertTrue(self.run_for(3)["present"])
        self.assertIsNone(self.m.returned(self.now))
        for damaged in (None, [], dict(absence=3, level="x", calm=[]), dict(absence=dict(since="a", last=2), back={})):
            machine.Machine({}, damaged, resumed=True, probe=self.fake).keep()

    def test_this_computer(self):
        m = machine.Machine({}, {})
        for _ in range(3):
            m.measure(time.time())
            time.sleep(1)
        s = m.state(time.time(), False)
        self.assertTrue(0 <= s["cpu"] <= 100 and 0 < s["memory"] <= 100 and (s["gpu"] is None or 0 <= s["gpu"] <= 100), s)
        self.assertIs(type(s["present"]), bool)

    def test_macos_memory(self):
        text = ("Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free:     1000.\nAnonymous pages:     30000.\n"
                "Pages purgeable:   5000.\nPages wired down:  10000.\nPages occupied by compressor:   5000.\n")
        self.assertEqual(50, machine._Mac.used(text, str(80000 * 16384)))
        self.assertIsNone(machine._Mac.used("", ""))

    @unittest.skipUnless(WINDOWS, "Windows")
    def test_graphics_card(self):
        values = [("pid_1_luid_0x0_0xA_phys_0_eng_0_engtype_3D", 30.0), ("pid_2_luid_0x0_0xA_phys_0_eng_0_engtype_3D", 20.0),
                  ("pid_3_luid_0x0_0xA_phys_0_eng_5_engtype_Copy", 40.0), ("other", 99.0)]
        self.assertEqual(50, machine._Counter.busiest(values))
        self.assertEqual(40, machine._Counter.busiest(values, {1}))
        self.assertIsNone(machine._Counter.busiest(None))


class Windows(unittest.TestCase):
    """What can be tried without showing one."""

    def test_places(self):
        self.assertEqual([1920 - 440 - 12, 1040 - 202 - 12, 440, 202], window._corner((0, 0, 1920, 1040), 1, (0, 32)))
        screens = [((0, 0, 1920, 1080), (0, 0, 1920, 1040), True)]
        self.assertTrue(window._visible([100, 100, 800, 600], screens))
        self.assertFalse(window._visible([2500, 100, 800, 600], screens))
        self.assertFalse(window._visible([100, 1060, 800, 600], screens))

    def test_no_window(self):
        with tempfile.TemporaryDirectory() as home, mock.patch.object(window.webbrowser, "open") as opened, \
                mock.patch.dict(os.environ, DISPLAY=":9"):
            w = window.Window(lambda: "http://127.0.0.1:1/", home, {"window": "none"})
            w.open(), w.follow(), w.compact(), w.expand()
            self.assertEqual((True, False, False, "full", set()), (w.is_open(), w.tracked, w.can_compact, w.mode, w.pids()))
            w.close()
            opened.assert_not_called()
            with mock.patch.object(window, "find_browser", return_value=None):
                w = window.Window(lambda: "http://127.0.0.1:1/", home, {"window": "app"})
                w.open()
            opened.assert_called_once_with("http://127.0.0.1:1/")
            self.assertEqual("browser", w.kind)
            self.assertEqual([], os.listdir(home))


class Choices(unittest.TestCase):
    """The moments, with a clock of our own; nothing is slowed down here."""

    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.now = datetime(2026, 12, 30, 21, 0).timestamp()  # a Wednesday
        for patch in (mock.patch.object(reserve, "WINDOWS", True), mock.patch.object(reserve.time, "time", lambda: self.now)):
            patch.start()
            self.addCleanup(patch.stop)
        self.r = reserve.Reserve(self.folder.name, True)

    def state(self):
        s = self.r.state(self.now)
        self.assertEqual(s, reserve.Reserve(self.folder.name, True).state(self.now))  # the same after a restart
        return s

    def test_reserve_and_release(self):
        self.assertEqual(dict(reserved=False, until=None, slowed=0, next=None, schedule=[]), self.state())
        self.r.reserve(5400)
        self.assertEqual((True, "22:30"), (self.state()["reserved"], self.state()["until"]))
        self.now += 5401
        self.assertFalse(self.state()["reserved"])
        self.r.reserve()
        self.now += 30 * 86400
        self.assertEqual((True, None), (self.state()["reserved"], self.state()["until"]))
        self.r.release()
        self.assertFalse(self.state()["reserved"])

    def test_schedule(self):
        self.r.schedule("20:00", "1:00", [2, 0])  # Wednesday: under way, until tomorrow
        s = self.state()
        self.assertTrue(s["reserved"])
        self.assertEqual([1], [m["id"] for m in s["schedule"]])
        self.assertIn("01:00", s["until"])
        self.r.release()  # this time only
        self.assertFalse(self.state()["reserved"])
        self.now += 7 * 86400
        self.assertTrue(self.state()["reserved"])
        self.r.unschedule(1)
        self.assertFalse(self.state()["reserved"])
        self.r.schedule("08:00", "09:00", [])  # tomorrow, once
        self.assertIn("08:00", self.state()["next"])
        self.now += 11.5 * 3600
        self.assertTrue(self.state()["reserved"])
        self.now += 86400
        self.assertEqual((False, None), (self.state()["reserved"], self.state()["next"]))
        self.r.reserve(60)
        self.assertEqual([], self.state()["schedule"])  # what is over is forgotten

    def test_mistakes(self):
        for wrong in (lambda: self.r.schedule("25:00", "1:00", []), lambda: self.r.schedule("8:00", "08:00", []), lambda: self.r.schedule(8, None, []),
                      lambda: self.r.schedule("8:00", "9:00", [7]), lambda: self.r.schedule("8:00", "9:00", 3), lambda: self.r.unschedule(4),
                      lambda: self.r.reserve(5), lambda: self.r.reserve("1h"), lambda: self.r.reserve(True)):
            with self.assertRaises(ValueError) as e:
                wrong()
            self.assertTrue(str(e.exception))
        self.assertEqual([], os.listdir(self.folder.name))

    def test_turned_off(self):
        r = reserve.Reserve(self.folder.name, False)
        self.assertFalse(r.available)
        self.assertFalse(r.state(self.now)["reserved"])
        with self.assertRaises(ValueError):
            r.reserve(600)
        r.apply(self.now, {1}, {})
        r.close()

    def test_damaged_files(self):
        for text in ("[]", "{", '{"now": 3, "schedule": [1, {"id": 1}, {"id": 1, "from": "a", "to": "b", "days": [1]}], "skipped": [1, "x"]}'):
            with open(os.path.join(self.folder.name, "reserve.json"), "w") as f:
                f.write(text)
            self.assertFalse(self.state()["reserved"])


@unittest.skipUnless(WINDOWS, "Windows only")
class Slowing(unittest.TestCase):
    """With real programs, started here."""
    SESSION = ("import subprocess, sys, time\nq = [sys.executable, '-c', 'import time; time.sleep(60)']\n"
               "print(subprocess.Popen(q).pid, flush=True)\nsys.stdin.readline()\nprint(subprocess.Popen(q).pid, flush=True)\ntime.sleep(60)")

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = folder.name
        self.few = reserve._threads()[1], reserve.LOWEST
        # The "session" runs one program, which starts others: one now, one when told to.
        self.session = subprocess.Popen([sys.executable, "-c", "import subprocess, sys\np = subprocess.Popen([sys.executable, '-c', sys.argv[1]])\n"
                                         "print(p.pid, flush=True)\np.wait()", self.SESSION], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                        text=True, creationflags=0x08000000)
        self.pids = sorted(int(self.session.stdout.readline()) for _ in range(2))
        self.addCleanup(self.end)
        self.before = self.settings()

    def end(self):
        for pid in processes.descendants(self.session.pid, processes.snapshot()) | {self.session.pid}:
            subprocess.run(["taskkill", "/f", "/pid", str(pid)], capture_output=True)
        self.session.wait()
        self.session.stdin.close(), self.session.stdout.close()

    def settings(self):
        return {pid: reserve._tune(pid, processes.started(pid)) for pid in self.pids}

    def one_more(self):
        self.session.stdin.write("\n")
        self.session.stdin.flush()
        self.pids.append(int(self.session.stdout.readline()))
        return self.pids[-1]

    def apply(self, r):
        with mock.patch.object(os, "getpid", return_value=0):  # what this test started would count as "us"
            r.apply(time.time(), {self.session.pid}, processes.snapshot())

    def test_slow_then_give_back(self):
        r = reserve.Reserve(self.home, True)
        me, root = (reserve._tune(pid, processes.started(pid)) for pid in (os.getpid(), self.session.pid))
        self.apply(r)
        self.assertEqual(self.before, self.settings())
        r.reserve(600)
        self.apply(r)
        self.assertEqual({self.few}, set(self.settings().values()))
        self.assertGreaterEqual(r.state(time.time())["slowed"], 2)
        self.assertEqual((me, root), tuple(reserve._tune(pid, processes.started(pid)) for pid in (os.getpid(), self.session.pid)))
        late = self.one_more()
        self.assertEqual(self.few, self.settings()[late])  # born slow, and never seen by us
        r.release()
        self.apply(r)
        self.before[late] = self.before[self.pids[0]]
        self.assertEqual(self.before, self.settings())
        self.assertEqual({}, config.read_json(os.path.join(self.home, "slowed.json")))

    def test_after_a_crash(self):
        r = reserve.Reserve(self.home, True)
        r.reserve(600)
        self.apply(r)
        self.assertEqual({self.few}, set(self.settings().values()))
        del r  # nobody gave anything back
        os.remove(os.path.join(self.home, "reserve.json"))
        reserve.Reserve(self.home, False)  # even when it has been turned off since
        self.assertEqual(self.before, self.settings())

    def test_noted_before(self):
        r = reserve.Reserve(self.home, True)
        r.reserve(600)
        with mock.patch.object(r, "_write_notes", side_effect=OSError), self.assertRaises(OSError):
            self.apply(r)
        self.assertEqual(self.before, self.settings())

    def test_program_in_front(self):
        r = reserve.Reserve(self.home, True)
        r.reserve(600)
        self.apply(r)
        with mock.patch.object(reserve, "front", return_value=(self.pids[1], False)):
            self.apply(r)
        self.assertEqual(self.before[self.pids[1]], self.settings()[self.pids[1]])
        self.assertEqual(self.few, self.settings()[self.pids[0]])
        self.apply(r)
        self.assertEqual(self.few, self.settings()[self.pids[1]])
        r.close()
        self.assertEqual(self.before, self.settings())
        self.assertTrue(r.state(time.time())["reserved"])  # it will go on at the next start


class Targets(unittest.TestCase):
    def test_who_is_never_slowed(self):
        me = os.getpid()
        family = [(10, 1, "agent"), (11, 10, "node.exe"), (12, 11, "MSEdge.exe"), (13, 11, "agent"), (14, 13, "cl.exe"), (15, 10, "cmd.exe"),
                  (me, 15, "python.exe"), (16, me, "helper"), (17, 10, "game.exe"), (20, 1, "photo.exe")]
        everything = {pid: Process(pid, parent, name, "", 0, 5 + i) for i, (pid, parent, name) in enumerate(family)}
        with mock.patch.object(reserve, "front", return_value=(17, True)):
            self.assertEqual({11, 14}, reserve.Reserve._targets({10, 13}, everything))
            self.assertEqual(set(), reserve.Reserve._targets(set(), everything))


if __name__ == "__main__":
    unittest.main()
