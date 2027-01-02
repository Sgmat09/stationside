"""Programs, pace of the computer, window and "I'm using the computer". No window is shown, and only programs started here are touched.

    python -m unittest tests.test_platform        (from the main folder)
"""
import os
import re
import subprocess
import sys
import tempfile
import time
import types
import unittest
import urllib.parse
import urllib.request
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
            "    1     0  2048   1:02:03.50 Mon Dec  7 09:08:07 2026     /sbin/launchd\n"
            "  812     1 90000 2-00:00:01 Tue Dec 08 10:00:00 2026     /Applications/Some Browser.app/Contents/MacOS/Some Browser --flag\nnonsense\n")
        self.assertEqual({1, 812}, set(found))
        self.assertEqual(("launchd", 3723.5, 2048 * 1024), (found[1].name, found[1].cpu, found[1].memory))
        self.assertEqual(("Some Browser", 172801.0, 1), (found[812].name, found[812].cpu, found[812].parent))
        self.assertEqual(datetime(2026, 12, 7, 9, 8, 7).timestamp(), found[1].started)


class Fake:
    """A computer that says what it is told."""

    def __init__(self):
        self.load, self.card, self.idle, self.locked, self.full = 0, None, 0, False, None
        self.drives, self.net, self.engines, self.left, self.asked = None, None, None, {}, []

    cpu = lambda self: self.load
    memory = lambda self: 40
    gpu = lambda self, ignored: self.card
    gesture = lambda self: (self.idle, self.locked)
    front = lambda self: self.full
    disks = lambda self: self.drives
    network = lambda self: self.net
    space = lambda self, names: self.asked.append(names) or {n: v for n, v in self.left.items() if n in names}
    gpu_by_program = lambda self: self.engines
    total_memory = lambda self: 1000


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
        self.assertEqual(dict(cpu=60, gpu=10, memory=40, disks=[], network=None, level="busy", night=False, present=True, playing=False), self.run_for(30))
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
        night = lambda load, **who: (setattr(self.fake, "load", load), self.run_for(60), self.m.state(self.now, **who)["night"])[2]
        self.assertFalse(night(0, active=False, up=True))  # somebody is at the cafeteria
        self.assertTrue(night(0, active=False))
        self.assertFalse(night(0, active=True))
        self.assertTrue(night(60, active=False))  # the load does not matter…
        self.assertFalse(night(100, active=False))  # … except a red alert: everyone is up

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
        self.assertTrue(all(d["name"] and 0 <= d["load"] <= 100 for d in s["disks"]), s["disks"])
        self.assertTrue(s["network"] is None or min(s["network"].values()) >= 0, s["network"])
        self.assertGreaterEqual(m.total_memory(), 0)

    def test_disks_and_network(self):
        self.fake.drives, self.fake.net = [("C:", 40.0)], (2e6, 1000.0)
        with mock.patch.object(machine.time, "monotonic", side_effect=lambda: self.now):
            self.m = machine.Machine({}, {}, probe=self.fake)
            s = self.run_for(3)
            self.assertEqual(([dict(name="C:", load=40, free=None, total=None)], dict(received=2_000_000, sent=1000)), (s["disks"], s["network"]))
            self.fake.drives, self.fake.net = [("C:", 100.0), ("D:", 10.0)], None  # a missed reading keeps the one before
            s = self.run_for(3)
            self.assertTrue(60 < s["disks"][0]["load"] < 68 and s["disks"][1]["load"] == 10, s["disks"])
            self.assertEqual(2_000_000, s["network"]["received"])
            self.fake.drives = None  # gone for good: nothing is shown any more
            s = self.run_for(30)
            self.assertEqual(([], None), (s["disks"], s["network"]))

    def test_room_left_on_the_disks(self):
        self.fake.drives, self.fake.left = [("C:", 1.0), ("D:", 1.0)], {"C:": (600, 1000)}
        with mock.patch.object(machine.time, "monotonic", side_effect=lambda: self.now):
            self.m = machine.Machine({}, {}, probe=self.fake)
            s = self.run_for(12)
            self.assertEqual([(600, 1000), (None, None)], [(d["free"], d["total"]) for d in s["disks"]])
            self.assertEqual(1, len(self.fake.asked))  # not at every reading
            self.fake.left = {"C:": (500, 1000)}
            self.assertEqual(500, self.run_for(33)["disks"][0]["free"])
        here = machine.room_left([os.path.dirname(os.path.abspath(__file__))])
        self.assertTrue(0 <= here[0] <= here[1] and here[1] > 0, here)
        self.assertIsNone(machine.room_left([os.path.join(os.path.dirname(os.path.abspath(__file__)), "nowhere", "at", "all")]))

    @unittest.skipIf(machine.WINDOWS or machine.MAC, "Linux")
    def test_folders_of_a_disk(self):
        text = "/dev/fake1 / ext4 rw 0 0\n/dev/fake1 /snap ext4 rw 0 0\nproc /proc proc rw 0 0\n/dev/fake2 /my\\040disk btrfs rw 0 0\n/dev/other9 /x ext4 rw 0 0\n/dev/fake3 /s squashfs ro,nodev 0 0\n"
        self.assertEqual({"fake": ["/", "/my disk"]}, machine._Probe.places(text, lambda n: "fake" if n.startswith("fake") else None))

    def test_rates(self):
        r = machine.Rates()
        self.assertIsNone(r.per_second({"a": (1000, 500), "b": (9000, 0), "c": (5, 5)}, 10.0))
        rates = r.per_second({"a": (3000, 900), "b": (10, 0), "d": (7_000_000, 7)}, 12.0)  # b started again from zero, d is new
        self.assertEqual((1000, 200), machine._total(rates))
        self.assertIsNone(r.per_second(None, 14.0))
        self.assertIsNone(r.per_second({"a": (1, 1)}, 16.0))

    def test_macos_network(self):
        text = ("Name  Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll\n"
                "lo0   16384 <Link#1>                          10     0       1000       10     0       1000     0\n"
                "en0   1500  <Link#4>    a4:83:e7:00:00:00     50     0      70000       20     0       3000     0\n"
                "en0   1500  192.168.1     192.168.1.20        50     -      70000       20     -       3000     -\n"
                "utun0 1380  <Link#9>                           5     0        500        5     0        500     0\n")
        self.assertEqual({"en0": (70000, 3000)}, machine._Mac.cards(text))

    def test_linux_files(self):
        cards = machine._Linux.cards("Inter-|   Receive  |  Transmit\n face |bytes packets\n    lo: 5 1 0 0 0 0 0 0 5 1 0 0 0 0 0 0\n"
                                     "  eth0: 7000 9 0 0 0 0 0 0 300 4 0 0 0 0 0 0\n", lambda n: n != "lo")
        self.assertEqual({"eth0": (7000, 300)}, cards)
        text = "   8       0 sda 10 0 80 5 6 0 48 2 0 1234 7\n   8       1 sda1 10 0 80 5 6 0 48 2 0 1200 7\n   7       0 loop0 0 0 0 0 0 0 0 0 0 0 0\n"
        self.assertEqual({"sda": (1234,)}, machine._Linux.busy_time(text, lambda n: n != "sda1"))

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
        self.assertEqual({"luid_0x0_0xA_phys_0_eng_5": 40}, machine._Counter.by_program(values)[3])
        self.assertIsNone(machine._Counter.by_program(None))

    @unittest.skipUnless(WINDOWS, "Windows")
    def test_disks_with_a_letter(self):
        shares = machine._Disks.shares
        self.assertEqual([("B: E:", 0), ("C:", 30), ("D:", 100)], shares({0: ("B: E:", 500, 1000), 2: ("C:", 0, 1000), 3: ("D:", 7, 1000)},
                                                                        {2: ("C:", 70, 1100), 0: ("B: E:", 601, 1100), 3: ("D:", 7, 1100)}))
        self.assertIsNone(shares({}, {}))

    @unittest.skipUnless(WINDOWS, "Windows")
    def test_disk_added_or_removed_while_running(self):
        shares, both = machine._Disks.shares, {0: ("B:", 5, 20), 1: ("A:", 0, 20)}
        self.assertEqual([("B:", 50)], shares({0: ("B:", 0, 10)}, both))  # brand new: from the next reading
        self.assertEqual([("A:", 0)], shares(both, {1: ("A:", 10, 30)}))

    @unittest.skipUnless(WINDOWS, "Windows")
    def test_real_disks(self):
        d = machine._Disks()
        self.assertIsNone(d.read())
        time.sleep(.2)
        for name, share in d.read() or ():
            self.assertRegex(name, r"^[A-Z]:( [A-Z]:)*$")
            self.assertTrue(0 <= share <= 100)


class Uses(unittest.TestCase):
    """What each session uses of the computer."""

    def setUp(self):
        self.all = {p.pid: p for p in (Process(1, 0, started=1), Process(10, 1, started=5, memory=100), Process(11, 10, started=6, memory=300),
                                       Process(20, 10, started=8, memory=50), Process(21, 20, started=9), Process(30, 10, started=2), Process(40, 1, started=5))}

    def test_families(self):
        f = processes.families({"a": 10, "b": 20, "gone": 77}, self.all)  # 30 is older than its "parent": not its child
        self.assertEqual({"a": {10, 11}, "b": {20, 21}, "gone": None}, f)
        self.assertEqual({"a": None, "b": None, "c": {40}}, processes.families({"a": 10, "b": 10, "c": 40}, self.all))

    def test_shares(self):
        s = machine.Shares()
        self.assertIsNone(s.uses("a"))
        families = processes.families({"a": 10, "b": 20}, self.all)
        s.programs(families, self.all, {}.get, 4, 1000)  # not seen twice yet: no figure
        self.assertIsNone(s.uses("a"))
        s.programs(families, self.all, {10: 0.5, 11: 1.5, 20: 0, 21: 0}.get, 4, 1000)
        self.assertEqual(dict(cpu=50, gpu=None, memory=40), s.uses("a"))
        s.card({11: {"e0": 12.0}, 10: {"e0": 8.0, "e3": 9.0}, 21: {"e0": 90.0}}, 3, {21})  # 21: the window itself
        self.assertEqual((dict(cpu=50, gpu=20, memory=40), 0), (s.uses("a"), s.uses("b")["gpu"]))
        s.programs({"a": None, "b": {20}}, self.all, {20: 0}.get, 4, 0)
        self.assertEqual((None, dict(cpu=0, gpu=0, memory=None)), (s.uses("a"), s.uses("b")))
        s.card(None, 3)
        self.assertIsNone(s.uses("b")["gpu"])

    def test_heaviest(self):
        s = machine.Shares()

        def top(**uses):
            s._base = {room: (v, 0) for room, v in uses.items()}
            return s.heaviest(["a", "b", "c"])
        seen = [top(a=4, b=1), top(a=6, b=1), top(a=6, b=8), top(a=6, b=9), top(a=7, b=5), top(a=1, b=3), top(a=1, b=1), top(z=90, c=10), top(), top(a=6), top(a=4, b=4.5)]
        self.assertEqual([None, "a", "a", "b", "b", "b", None, "c", None, "a", "a"], seen)

    def test_memory_of_this_program(self):
        self.assertGreater(processes.snapshot()[os.getpid()].memory, 1_000_000)

    @unittest.skipUnless(sys.platform.startswith("linux"), "Linux")
    def test_shared_memory_counts_once(self):
        code = "import os,time\nx=b'1'*60_000_000\nfor _ in range(4):\n    if not os.fork(): break\nprint(flush=True); time.sleep(20)"
        p = subprocess.Popen([sys.executable, "-c", code], stdout=subprocess.PIPE, start_new_session=True)
        try:
            for _ in range(5):
                p.stdout.readline()
            all = processes.snapshot()
            used = sum(all[i].memory for i in {p.pid} | processes.descendants(p.pid, all))
            self.assertTrue(55e6 < used < 130e6, used)
        finally:
            os.killpg(p.pid, 9)
            p.wait()
            p.stdout.close()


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
            with mock.patch.object(window, "find_browsers", return_value={}):
                w = window.Window(lambda: "http://127.0.0.1:1/", home, {"window": "app"})
                w.open()
            opened.assert_called_once_with("http://127.0.0.1:1/")
            self.assertEqual("browser", w.kind)
            self.assertEqual([], os.listdir(home))

    def made(self, home, found, **settings):
        with mock.patch.object(window, "find_browsers", return_value={b: "/there/" + b for b in found}):
            return window.Window(lambda: "http://127.0.0.1:1/", home, settings)

    def test_which_browser(self):
        with tempfile.TemporaryDirectory() as home:
            for wanted, used in ("auto", "edge"), ("edge", "edge"), ("chrome", "chrome"), ("brave", "edge"):
                w = self.made(home, ("edge", "chrome"), browser=wanted)
                self.assertEqual(("/there/" + used, ["edge", "chrome"]), (w._browser, list(w.browsers)))
            s = {"window": "app", "browser": "brave", "problems": []}
            with mock.patch.object(window, "find_browsers", return_value={"chrome": "/there/chrome"}):
                window.Window(lambda: "", home, s)
            self.assertEqual(1, len(s["problems"]))
            self.assertIn("Brave", s["problems"][0])
            s = {"window": "browser", "browser": "brave", "problems": []}  # a tab: nothing to choose, nothing to say
            with mock.patch.object(window, "find_browsers", return_value={"chrome": "/there/chrome"}):
                w = window.Window(lambda: "", home, s)
            self.assertEqual(({}, None, []), (w.browsers, w._browser, s["problems"]))

    def test_one_profile_each(self):
        with tempfile.TemporaryDirectory() as home:
            def folder(*found, **settings):
                w = self.made(home, found, **settings)
                w._prepare_profile()
                self.assertTrue(os.path.isfile(os.path.join(w._profile, "Local State")))
                return os.path.relpath(w._profile, home)
            self.assertEqual("browser", folder("chrome"))
            self.assertEqual("browser-edge", folder("edge", "chrome"))  # Edge was installed since: the first folder stays that of Chrome
            self.assertEqual("browser", folder("edge", "chrome", browser="chrome"))
            self.assertEqual("browser-brave", folder("edge", "chrome", "brave", browser="brave"))
            os.remove(os.path.join(home, "window.json"))  # as an older version left it: the automatic choice
            self.assertEqual("browser-chrome", folder("edge", "chrome", browser="chrome"))
            self.assertEqual("browser", folder("edge", "chrome"))
        with tempfile.TemporaryDirectory() as home:
            self.assertEqual("browser", folder("edge", "chrome", browser="chrome"))
            self.assertEqual("browser-edge", folder("edge", "chrome"))

    def test_leftover(self):
        """After a crash, a browser of ours is stopped even when another one was chosen since; those of the human never are."""
        with tempfile.TemporaryDirectory() as home:
            w = self.made(home, ("edge", "chrome"), browser="chrome")
            ours = os.path.join(os.path.abspath(home), "browser")
            program = lambda pid, name, command: types.SimpleNamespace(pid=pid, name=name, command=command)
            all = [program(1, "msedge.exe", f'msedge.exe "--user-data-dir={ours}-edge" --x'), program(2, "chrome.exe", f"chrome.exe --user-data-dir={ours}"),
                   program(3, "msedge.exe", f"msedge.exe --type=gpu --user-data-dir={ours}-edge --x"), program(4, "msedge.exe", "msedge.exe"),
                   program(5, "chrome.exe", f"chrome.exe --user-data-dir={ours}-of-somebody --x"), program(6, "notepad.exe", f"x --user-data-dir={ours} ")]
            self.assertEqual([1, 2], self.stopped(w, all))

    def stopped(self, w, all):
        with mock.patch.object(window, "snapshot", return_value={p.pid: p for p in all}), mock.patch.object(window.os, "kill") as kill, \
                mock.patch.object(window.os, "getpid", return_value=0), mock.patch.object(window.time, "sleep"):
            w._stop_leftover()
        return [c.args[0] for c in kill.call_args_list]

    def test_leftover_of_a_snap(self):
        """Linux: the profile of a snap is not in our folder, and is still known once another browser is chosen."""
        snap, there = os.path.join(os.path.expanduser("~/snap/chromium/common"), "stationside"), os.path.exists
        with tempfile.TemporaryDirectory() as home, mock.patch.object(window, "WINDOWS", False), mock.patch.object(window, "MAC", False), \
                mock.patch.object(window.os.path, "exists", lambda p: p == "/snap/bin/chromium" or there(p)), \
                mock.patch.object(window, "find_browsers", return_value={"chrome": "/usr/bin/google-chrome", "chromium": "/snap/bin/chromium"}):
            self.assertEqual(snap, window.Window(lambda: "", home, {"browser": "chromium"})._profile)
            w = window.Window(lambda: "", home, {"browser": "chrome"})
            self.assertEqual([7], self.stopped(w, [types.SimpleNamespace(pid=7, name="chrome", command=f"/snap/chromium/1/chrome --user-data-dir={snap} --x")]))

    def test_same_browsers_in_the_options(self):
        with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web", "options.js"), encoding="utf-8") as f:
            names = re.search(r"const BROWSERS = \{(.*?)\}", f.read())[1]
        self.assertEqual(list(window.BROWSERS), re.findall(r"'?([\w-]+)'?: '", names))

    def test_opera_by_its_own_door(self):
        """Opera does not know --app: a page of ours opens the studio in a window apart. Nothing of the last time comes back."""
        with tempfile.TemporaryDirectory() as home:
            w = self.made(home, ("edge", "opera-gx"), browser="opera-gx")
            w._prepare_profile()
            old = os.path.join(w._profile, "Default", "Sessions")
            os.makedirs(old)
            with mock.patch.object(window, "WINDOWS", True):
                flag, page = w._page()
            self.assertEqual(("--disable-popup-blocking", False), (flag, os.path.exists(old)))
            with open(urllib.request.url2pathname(urllib.parse.urlsplit(page).path), encoding="utf-8") as f:
                door = f.read()
            self.assertEqual(2, door.count('"http://127.0.0.1:1/"'))
            self.assertIn(f"<title>{window.SIGN}</title>", door)
            with mock.patch.object(window, "WINDOWS", False):
                self.assertEqual(["http://127.0.0.1:1/"], w._page())
            self.assertEqual(["--app=http://127.0.0.1:1/"], self.made(home, ("edge", "vivaldi"), browser="vivaldi")._page())

    @unittest.skipUnless(os.name == "nt", "Windows")
    def test_the_window_of_opera(self):
        """Ours is the one that our first page opened, even when it is smaller; the first one is closed only once ours is there."""
        with tempfile.TemporaryDirectory() as home:
            w = self.made(home, ("opera",))
            w._door_seen, titles, places = False, {}, {1: [0, 0, 2000, 1000], 2: [0, 0, 1000, 700], 3: [0, 0, 1200, 900]}
            with mock.patch.object(window, "_windows_of", lambda _: list(titles)), mock.patch.object(window, "_title_of", titles.get), \
                    mock.patch.object(window, "_place_of", places.get), mock.patch.object(window, "_u32") as u32:
                u32.IsIconic.return_value = False
                u32.GetWindow = lambda h, _: 1 if h == 3 else None  # 3: a bubble that belongs to the first one
                look = lambda **t: (titles.clear(), titles.update({int(k[1:]): v for k, v in t.items()}), w._find_apart())[2]
                done = f"{window.SIGN} {window.DONE} - Opera"
                self.assertEqual([None] * 4, [look(w1=""), look(w1=window.SIGN + " - Opera"), look(w1=window.SIGN + " - Opera", w2=""), look(w1=done, w3="")])
                u32.PostMessageW.assert_not_called()
                self.assertEqual(2, look(w1=done, w2="", w3=""))
                u32.PostMessageW.assert_called_once_with(1, 0x10, 0, 0)
                self.assertEqual(1, look(w1="The studio - Opera"))  # refused: the first page shows the studio itself
                u32.PostMessageW.assert_called_once()

    @unittest.skipUnless(os.name == "nt", "Windows")
    def test_found_on_windows(self):
        with tempfile.TemporaryDirectory() as d:
            there = {"chrome": r"a\Google\Chrome\Application\chrome.exe", "brave": r"b\BraveSoftware\Brave-Browser\Application\brave.exe",
                     "vivaldi": r"b\Vivaldi\Application\vivaldi.exe", "opera": r"a\Opera\opera.exe", "opera-gx": r"b\Programs\Opera GX\opera.exe"}
            for p in there.values():
                os.makedirs(os.path.join(d, os.path.dirname(p)))
                open(os.path.join(d, p), "w").close()
            with mock.patch.dict(os.environ, {"ProgramFiles": d + r"\a", "ProgramFiles(x86)": d + r"\c", "LOCALAPPDATA": d + r"\b"}):
                self.assertEqual({b: os.path.join(d, p) for b, p in there.items()}, window.find_browsers())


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
