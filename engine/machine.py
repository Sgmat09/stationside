"""The pace of the computer: how loaded it is, whether it is night in the studio, and whether the human is there.

Of the human, only this is looked at: since when mouse and keyboard have not moved, whether the screen is locked, and whether the
program in front fills the screen. Never what is typed, nor what is displayed.

Windows: system calls. Linux: /proc, /sys, and small commands that are usually there. macOS: small commands too (written from their
documentation, never tried on a Mac). What cannot be read is left out: no graphics card, a human always there, no full-screen program.
"""
import ctypes
import glob
import os
import re
import shutil
import subprocess
import threading
import time
from collections import deque

from .processes import MAC, WINDOWS

SMOOTH_S = 20  # every load is the average of these last seconds
JUDGE_S = 10  # no level before the load has been seen for that long
BACK_S = 3 * 60  # how long a return is announced
MARGIN = 10  # a level is only left ten points below its threshold
LEVELS = "calm", "normal", "busy", "full"

# --- The logic: everything is given, nothing is read -------------------------------------------------------------------


class Average:
    """The average of the last twenty seconds, each value counting for the time it lasted."""

    def __init__(self):
        self._values, self._end = deque(), None
        self.seen, self.value = 0.0, None

    def add(self, now, value):
        """value: the average since the previous call; None: could not be read."""
        if self._end is not None and now < self._end:  # the clock went back
            self._values.clear()
        elif self._end is not None and now > self._end and value is not None:
            self._values.append((self._end, now, value))
        self._end = now
        while self._values and self._values[0][1] <= now - SMOOTH_S:
            self._values.popleft()
        parts = [(end - max(start, now - SMOOTH_S), v) for start, end, v in self._values]
        self.seen = sum(length for length, _ in parts)
        self.value = sum(length * v for length, v in parts) / self.seen if parts else None


def _numbers(d, *names):
    """d, if it is a dictionary with a number under each of these names; else None."""
    return d if isinstance(d, dict) and all(type(d.get(n)) in (int, float) for n in names) else None


class Machine:
    """memory: what keep() returned last time. resumed: the engine only restarted itself, a moment ago."""

    def __init__(self, settings, memory=None, resumed=False, probe=None):
        self._settings, self._probe = settings, probe or _Probe()
        self.ignore = set()  # our own window
        self._cpu, self._gpu, self._memory, self._playing = Average(), Average(), 0, False
        self._level, self._judged, self._calm = 1, False, None  # "normal" until the load has been seen
        self._last = None  # last known sign of the human
        memory = memory if isinstance(memory, dict) else {}
        self._absence, self._back = _numbers(memory.get("absence"), "since", "last"), None
        self._unsure = not resumed  # the human may have come back while we were not running
        if resumed:
            self._back = _numbers(memory.get("back"), "since", "until")
            if type(memory.get("level")) is int and 0 <= memory["level"] < 4:
                self._level, self._judged = memory["level"], True
            self._calm = memory["calm"] if _numbers(memory, "calm") else None

    def keep(self):
        """What the next start needs. Only changes when something really changes."""
        return dict(absence=self._absence, back=self._back, level=self._level, calm=self._calm)

    def _setting(self, name, default):
        value = self._settings.get(name, default)
        return value if type(value) in (int, float) and value > 0 else default

    def measure(self, now):
        """To be called every three seconds or so."""
        p = self._probe
        self._cpu.add(now, p.cpu())
        self._gpu.add(now, p.gpu(self.ignore))
        self._memory = p.memory()
        front = p.front()
        self._playing = bool(front and front[1] and front[0] not in self.ignore)
        if max(self._cpu.seen, self._gpu.seen) >= JUDGE_S:
            self._judge(max(self._cpu.value or 0, self._gpu.value or 0))
        gesture = p.gesture()
        if gesture:
            self._watch(now, *gesture, self._playing)
        if self._back and not 0 <= now - self._back["until"] < BACK_S:
            self._back = None

    def _judge(self, load):
        yellow = self._setting("yellow_alert", 55)
        steps = min(25, yellow / 2), yellow, max(yellow, self._setting("red_alert", 85))
        if not self._judged:  # nothing to come down from yet: the thresholds as they are
            self._judged, self._level = True, 0
        while self._level < 3 and load > steps[self._level]:
            self._level += 1
        while self._level and load < steps[self._level - 1] - min(MARGIN, steps[self._level - 1] / 2):
            self._level -= 1

    def _watch(self, now, idle, locked, playing):
        """idle: seconds without touching anything, None when unknown."""
        away = 60 * self._setting("away_after_minutes", 10)
        before = self._last if self._last is not None and self._last <= now + 5 else None  # (the clock may have gone back)
        # A game or a film in front: the human is there, even without touching anything.
        last = before or now if locked and idle is None else now if idle is None or playing and not locked else now - idle
        last = self._last = max(last, before or 0)
        if self._absence and self._unsure and not locked and last > self._absence["last"] + 1:
            self._absence = None
        self._unsure = False
        if not self._absence:
            if before is not None and last - before >= away:  # the computer slept, or the human moved just now
                self._absence = dict(since=before, last=before)
            elif locked or now - last >= away:
                self._absence, self._back = dict(since=last, last=last), None
        if self._absence and not locked and last > self._absence["last"] + 1:
            if now - self._absence["since"] >= away and not playing:
                self._back = dict(since=self._absence["since"], until=now)
            self._absence = self._calm = None  # the night ends too

    def returned(self, now):
        """The absence the human has just come back from, dict(since, until), during three minutes; else None."""
        return dict(self._back) if self._back and 0 <= now - self._back["until"] < BACK_S else None

    def state(self, now, active):
        """active: a session is at work."""
        if active or self._level or not self._judged and self._calm is None:
            self._calm, level = None, LEVELS[max(1, self._level)]
        else:
            level = LEVELS[0]
            if self._calm is None or self._calm > now:
                self._calm = now
        gpu = self._gpu.value
        return dict(cpu=round(self._cpu.value or 0), gpu=None if gpu is None else round(gpu), memory=round(self._memory), level=level,
                    night=self._calm is not None and now - self._calm >= 60 * self._setting("night_after_minutes", 20),
                    present=self._absence is None, playing=self._playing)


# --- Windows -----------------------------------------------------------------------------------------------------------
# A probe has five readings: cpu() and memory(), 0 to 100; gpu(ignored pids), 0 to 100 or None; gesture(): None or (seconds without
# touching anything or None, locked); front(): None or (pid of the program in front, it fills the screen).

if WINDOWS:
    from ctypes import wintypes

    _k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _u32 = ctypes.WinDLL("user32", use_last_error=True)
    _wts = ctypes.WinDLL("wtsapi32", use_last_error=True)

    class _CounterValue(ctypes.Structure):
        _fields_ = [("name", wintypes.LPWSTR), ("status", wintypes.DWORD), ("value", ctypes.c_double)]

    class _LastInput(ctypes.Structure):
        _fields_ = [("size", wintypes.UINT), ("time", wintypes.DWORD)]

    class _MemoryStatus(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("load", wintypes.DWORD)] + [(n, ctypes.c_uint64) for n in "abcdefg"]

    class _MonitorInfo(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("all", wintypes.RECT), ("free", wintypes.RECT), ("flags", wintypes.DWORD)]

    _k32.GetTickCount.restype = wintypes.DWORD
    _k32.OpenProcess.restype = wintypes.HANDLE
    _k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    _k32.CloseHandle.argtypes = [wintypes.HANDLE]
    _k32.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
    _u32.OpenInputDesktop.restype = wintypes.HANDLE
    _u32.CloseDesktop.argtypes = [wintypes.HANDLE]
    _u32.GetForegroundWindow.restype = wintypes.HWND
    _u32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    _u32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    _u32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
    _u32.IsZoomed.argtypes = [wintypes.HWND]
    _u32.MonitorFromWindow.restype = wintypes.HMONITOR
    _u32.MonitorFromWindow.argtypes = [wintypes.HWND, wintypes.DWORD]
    _u32.GetMonitorInfoW.argtypes = [wintypes.HMONITOR, ctypes.POINTER(_MonitorInfo)]
    _wts.WTSQuerySessionInformationW.argtypes = [wintypes.HANDLE, wintypes.DWORD, ctypes.c_int, ctypes.POINTER(ctypes.c_void_p),
                                                 ctypes.POINTER(wintypes.DWORD)]
    _wts.WTSFreeMemory.argtypes = [ctypes.c_void_p]

    # The desktop, the task bar, the start menu, the lock screen: they fill the screen, but are nobody's game.
    _SHELL_CLASS = re.compile(r"(progman|workerw|shell_\w+|windows\.ui\.core\.corewindow|xamlexplorerhostislandwindow|multitaskingviewframe"
                              r"|foregroundstaging|applicationmanager_desktopshellwindow|lockscreen\w*)$", re.I)
    _SHELL_PROGRAM = re.compile(r"\\(explorer|lockapp|logonui|searchhost|searchapp|startmenuexperiencehost|shellexperiencehost|textinputhost"
                                r"|screenclippinghost|snippingtool)\.exe$|\.scr$", re.I)

    class _Counter:
        """The graphics card as the Task Manager shows it: each engine (drawing, copy, video...) is the sum of what programs use of it,
        and the busiest engine gives the figure. Between two readings, it is their average."""
        PATH = r"\GPU Engine(*)\Utilization Percentage"
        NAME = re.compile(r"pid_(\d+)_(luid_\w+?_phys_\d+_eng_\d+)")

        def __init__(self):
            self._query = self._counter = None
            self._again, self._seen, self._size = 0, False, 200_000
            try:
                self._pdh = pdh = ctypes.WinDLL("pdh")
                pdh.PdhOpenQueryW.argtypes = [wintypes.LPCWSTR, ctypes.c_size_t, ctypes.POINTER(ctypes.c_void_p)]
                pdh.PdhAddEnglishCounterW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR, ctypes.c_size_t, ctypes.POINTER(ctypes.c_void_p)]
                pdh.PdhCollectQueryData.argtypes = pdh.PdhCloseQuery.argtypes = [ctypes.c_void_p]
                pdh.PdhGetFormattedCounterArrayW.argtypes = [ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(wintypes.DWORD),
                                                             ctypes.POINTER(wintypes.DWORD), ctypes.c_void_p]
            except (OSError, AttributeError):
                self._pdh = None

        def _open(self):
            q, c = ctypes.c_void_p(), ctypes.c_void_p()
            if self._pdh.PdhOpenQueryW(None, 0, ctypes.byref(q)):
                return False
            if self._pdh.PdhAddEnglishCounterW(q, self.PATH, 0, ctypes.byref(c)):  # the English name works on every Windows
                self._pdh.PdhCloseQuery(q)
                return False
            self._query, self._counter, self._seen = q, c, False
            return True

        def read(self, ignored):
            if not self._pdh or time.monotonic() < self._again:
                return None
            if not self._query and not self._open():
                self._again = time.monotonic() + 60
                return None
            if self._pdh.PdhCollectQueryData(self._query):  # the driver restarted, for instance: start again later
                self._pdh.PdhCloseQuery(self._query)
                self._query, self._again = None, time.monotonic() + 60
                return None
            first, self._seen = not self._seen, True
            return None if first else self.busiest(self._instances(), ignored)

        def _instances(self):
            """[(name, value)]: one per program and per engine, several hundred in all; None when it cannot be read."""
            for _ in range(3):
                buffer = ctypes.create_string_buffer(self._size)
                size, count = wintypes.DWORD(self._size), wintypes.DWORD()
                r = self._pdh.PdhGetFormattedCounterArrayW(self._counter, 0x200, ctypes.byref(size), ctypes.byref(count), buffer) & 0xFFFFFFFF
                if r != 0x800007D2:  # PDH_MORE_DATA
                    break
                self._size = size.value + 50_000
            if r:
                return None
            values = ctypes.cast(buffer, ctypes.POINTER(_CounterValue))
            # (A brand new program has no value yet: its status is neither 0 nor 1.)
            return [(values[i].name, values[i].value) for i in range(count.value) if values[i].status in (0, 1) and values[i].value > 0]

        @classmethod
        def busiest(cls, instances, ignored=()):
            if instances is None:
                return None
            engines = {}
            for name, value in instances:
                m = cls.NAME.match(name)
                if m and int(m.group(1)) not in ignored:
                    engines[m.group(2)] = engines.get(m.group(2), 0) + value
            return min(100.0, max(engines.values(), default=0.0))

    def _locked():
        """Locked, or somebody else's account on screen. A permission request of Windows does not count."""
        p, size = ctypes.c_void_p(), wintypes.DWORD()
        if _wts.WTSQuerySessionInformationW(None, 0xFFFFFFFF, 25, ctypes.byref(p), ctypes.byref(size)):  # WTSSessionInfoEx
            try:
                d = ctypes.cast(p, ctypes.POINTER(wintypes.DWORD))
                if size.value >= 20 and d[0] == 1 and d[4] in (0, 1):  # level, then: session, connection, lock (0: on)
                    return d[4] == 0 or d[3] != 0
            finally:
                _wts.WTSFreeMemory(p)
        h = _u32.OpenInputDesktop(0, False, 1)  # nobody may enter the desktop of the lock screen
        if h:
            _u32.CloseDesktop(h)
        return not h

    class _Probe:
        def __init__(self):
            self._card, self._before = _Counter(), self._times()

        @staticmethod
        def _times():
            idle, kernel, user = (ctypes.c_uint64() for _ in range(3))  # (kernel includes idle)
            _k32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kernel), ctypes.byref(user))
            return idle.value, kernel.value + user.value

        def cpu(self):
            before, self._before = self._before, self._times()
            total = self._before[1] - before[1]
            return min(100.0, max(0.0, 100 * (1 - (self._before[0] - before[0]) / total))) if total > 0 else None

        def memory(self):
            m = _MemoryStatus(size=ctypes.sizeof(_MemoryStatus))
            return m.load if _k32.GlobalMemoryStatusEx(ctypes.byref(m)) else 0

        def gpu(self, ignored):
            return self._card.read(ignored)

        def gesture(self):
            i = _LastInput(size=ctypes.sizeof(_LastInput))
            if not _u32.GetLastInputInfo(ctypes.byref(i)):
                return None
            idle = (_k32.GetTickCount() - i.time) & 0xFFFFFFFF  # this clock starts again from zero every 49 days
            return 0.0 if idle > 0xFFFFFFFF - 60_000 else idle / 1000, _locked()  # (touched between the two readings)

        def front(self):
            return front()

    def front():
        """(pid of the program in front, it fills the screen), or None. A window that is only maximized does not fill the screen."""
        h = _u32.GetForegroundWindow()
        if not h:
            return None
        pid, name, r = wintypes.DWORD(), ctypes.create_unicode_buffer(80), wintypes.RECT()
        _u32.GetWindowThreadProcessId(h, ctypes.byref(pid))
        _u32.GetClassNameW(h, name, 80)
        _u32.GetWindowRect(h, ctypes.byref(r))
        i = _MonitorInfo(size=ctypes.sizeof(_MonitorInfo))
        full = bool(_u32.GetMonitorInfoW(_u32.MonitorFromWindow(h, 2), ctypes.byref(i))) and not _u32.IsZoomed(h) and r.left <= i.all.left \
            and r.top <= i.all.top and r.right >= i.all.right and r.bottom >= i.all.bottom
        return pid.value, full and not _SHELL_CLASS.match(name.value) and not _SHELL_PROGRAM.search(_path(pid.value))

    def _path(pid):
        h = _k32.OpenProcess(0x1000, False, pid)
        if not h:
            return ""
        try:
            path, size = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
            return path.value if _k32.QueryFullProcessImageNameW(h, 0, path, ctypes.byref(size)) else ""
        finally:
            _k32.CloseHandle(h)

# --- Linux and macOS ---------------------------------------------------------------------------------------------------


def _run(*command):
    """What this command prints, "" when it fails or does not exist."""
    try:
        r = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, errors="replace",
                           timeout=5, env=dict(os.environ, LC_ALL="C"))
        return r.stdout if r.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        return ""


def _file(path):
    try:
        with open(path) as f:
            return f.read()
    except (OSError, ValueError):
        return ""


class _Background:
    """Readings that go through other programs, made in a thread of their own: measure() never waits for them."""
    PERIOD_S = 6

    def __init__(self):
        self._values, self._time, self._thread = {}, 0.0, None

    def get(self, name):
        if not self._thread:
            self._thread = threading.Thread(target=self._loop, daemon=True, name="machine")
            self._thread.start()
        return self._values.get(name) if time.monotonic() - self._time < 5 * self.PERIOD_S else None  # stuck: no longer true

    def _loop(self):
        while True:
            try:
                self._values, self._time = self.read(), time.monotonic()
            except Exception:  # one odd answer must not stop the readings
                pass
            time.sleep(self.PERIOD_S)

    def gesture(self):
        touched, locked = self.get("touched"), self.get("locked")
        if touched is None and locked is None:
            return None
        return None if touched is None else max(0.0, time.time() - touched), bool(locked)

    def gpu(self, ignored):
        """(Our own window cannot be told apart here.)"""
        return self.get("gpu")

    def front(self):
        return None


class _Linux(_Background):
    def __init__(self):
        super().__init__()
        self._before = self._times()
        self._smi = shutil.which("nvidia-smi", path=os.environ.get("PATH", "") + ":/usr/bin:/usr/lib/wsl/lib")
        self._idle, self._look = None, 0.0  # how to read the idle time on this desktop, and when to look for it again

    @staticmethod
    def _times():
        t = [int(n) for n in _file("/proc/stat").split("\n")[0].split()[1:9]]
        return (t[3] + t[4], sum(t)) if len(t) > 4 else (0, 0)

    def cpu(self):
        before, self._before = self._before, self._times()
        total = self._before[1] - before[1]
        return min(100.0, max(0.0, 100 * (1 - (self._before[0] - before[0]) / total))) if total > 0 else None

    def memory(self):
        m = dict(re.findall(r"^(\w+):\s+(\d+)", _file("/proc/meminfo"), re.M))
        total, free = int(m.get("MemTotal", 0)), int(m.get("MemAvailable", m.get("MemFree", 0)))
        return 100 * (1 - free / total) if total else 0

    def read(self):
        session = dict(line.split("=", 1) for line in self._session().splitlines() if "=" in line)
        touched = self._touched()
        if touched is None and session.get("IdleHint") == "yes" and session.get("IdleSinceHint", "").isdigit():
            touched = int(session["IdleSinceHint"]) / 1e6
        locked = {"yes": True, "no": False}.get(session.get("LockedHint"))
        return dict(gpu=self._card(), touched=touched, locked=locked)

    @staticmethod
    def _session():
        me = os.environ.get("XDG_SESSION_ID")
        return _run("loginctl", "show-session", me, "-p", "IdleHint", "-p", "IdleSinceHint", "-p", "LockedHint") if me else ""

    def _touched(self):
        """When mouse or keyboard last moved, or None. Nothing to install: the desktop is asked, if it knows."""
        if not self._idle:
            if time.monotonic() < self._look:
                return None
            self._look = time.monotonic() + 300
        monitors = [("gdbus", "call", "--session", "--dest", f"org.{d}.IdleMonitor", "--object-path", f"/org/{d.replace('.', '/')}/IdleMonitor/Core",
                     "--method", f"org.{d}.IdleMonitor.GetIdletime") for d in ("gnome.Mutter", "cinnamon.Muffin")]
        for command in [self._idle] if self._idle else [*monitors, ("xprintidle",)]:
            m = re.search(r"(\d+)\D*$", _run(*command))  # "(uint64 1234,)" or "1234": milliseconds
            if m:
                self._idle = command
                return time.time() - int(m.group(1)) / 1000
        self._idle = None
        return None

    def _card(self):
        """The busiest graphics card. One that sleeps is not woken up to be asked."""
        loads = []
        for path in glob.glob("/sys/class/drm/card*/device/gpu_busy_percent"):
            asleep = _file(os.path.join(os.path.dirname(path), "power", "runtime_status")).strip() == "suspended"
            text = "0" if asleep else _file(path).strip()
            loads += [int(text)] if text.isdigit() else []
        nvidia = [_file(p).strip() for p in glob.glob("/sys/bus/pci/drivers/nvidia/*:*/power/runtime_status")]
        if nvidia and all(s == "suspended" for s in nvidia):
            loads.append(0)
        elif self._smi:
            text = _run(self._smi, "--query-gpu=utilization.gpu", "--format=csv,noheader,nounits")
            loads += [int(n) for n in text.split() if n.isdigit()]
        return min(100, max(loads)) if loads else None


class _Mac(_Background):
    """Never tried on a real Mac: every answer that is not understood simply counts as unknown."""

    def cpu(self):
        return self.get("cpu")

    def memory(self):
        return self.get("memory") or 0

    def read(self):
        idle = re.search(r'"HIDIdleTime"\s*=\s*(\d+)', _run("ioreg", "-r", "-d", "1", "-w", "0", "-c", "IOHIDSystem"))  # nanoseconds
        users = _run("ioreg", "-n", "Root", "-d", "1", "-w", "0")
        cards = re.findall(r'"Device Utilization %"\s*=\s*(\d+)', _run("ioreg", "-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"))
        cpu = [float(n) for n in re.findall(r"[\d.]+", _run("ps", "-A", "-o", "%cpu="))]
        return dict(cpu=min(100.0, sum(cpu) / (os.cpu_count() or 1)) if cpu else None,
                    memory=self.used(_run("vm_stat"), _run("sysctl", "-n", "hw.memsize")),
                    gpu=min(100, max(map(int, cards))) if cards else None,
                    touched=time.time() - int(idle.group(1)) / 1e9 if idle else None,
                    locked=bool(re.search(r'"CGSSessionScreenIsLocked"\s*=\s*(Yes|1|true)', users)) if users else None)

    @staticmethod
    def used(vm_stat, total):
        """The share of memory in use, as the Activity Monitor counts it: programs, system, compressed."""
        page = re.search(r"page size of (\d+)", vm_stat)
        pages = {n.strip('" ').lower(): int(v) for n, v in re.findall(r"^([^:\n]+):\s+(\d+)\.?$", vm_stat, re.M)}
        if not page or not total.strip().isdigit():
            return None
        used = pages.get("anonymous pages", 0) - pages.get("pages purgeable", 0) + pages.get("pages wired down", 0) \
            + pages.get("pages occupied by compressor", 0)
        return min(100.0, max(0.0, 100 * used * int(page.group(1)) / int(total)))


if not WINDOWS:
    _Probe = _Mac if MAC else _Linux

    def front():
        """The program in front: unknown here."""
        return None
