"""The pace of the computer: how loaded it is, what each session uses of it, whether it is night in the studio, and whether the human is there.

Of the human, only this is looked at: since when mouse and keyboard have not moved, whether the screen is locked, and whether the
program in front fills the screen. Never what is typed, nor what is displayed.

Windows: system calls. Linux: /proc, /sys, and small commands that are usually there. macOS: small commands too (written from their
documentation, never tried on a Mac). What cannot be read is left out: no graphics card, no disk, no network, a human always there, no full-screen program.
"""
import ctypes
import glob
import math
import os
import re
import shutil
import subprocess
import threading
import time
from collections import deque

from .processes import MAC, WINDOWS

SPACE_S = 30  # what is left on the disks changes slowly
SMOOTH_S = 20  # every load is the average of these last seconds
JUDGE_S = 10  # no level before the load has been seen for that long
BACK_S = 3 * 60  # how long a return is announced
SOFT_S = 6  # disks, network and shares of the sessions follow the reading within a few seconds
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


def soften(old, new, elapsed):
    """A value that follows its reading in a few seconds, without jumping."""
    return new if old is None else old + (new - old) * (1 - math.exp(-max(0, elapsed) / SOFT_S))


class Shares:
    """What each room uses of the computer (0 to 100): its session and all it started."""
    ENOUGH, GAP = 5, 3  # in %: below, no room is "the heaviest"; what it takes more to take that place

    def __init__(self):
        self.families = {}  # room -> pids
        self._base, self._gpu, self._first = {}, {}, None

    def programs(self, families, processes, cores, count, memory):
        """After each reading of the programs. cores: pid -> cores used; count and memory: those of the computer."""
        self.families, self._base = {r: pids for r, pids in families.items() if pids}, {}
        for room, pids in self.families.items():
            used = [cores(p) for p in pids]
            cpu = min(100.0, 100 * sum(c or 0 for c in used) / max(count, 1)) if any(c is not None for c in used) else None
            here = [processes[p].memory for p in pids if p in processes]
            self._base[room] = cpu, min(100.0, 100 * sum(here) / memory) if memory else None
        self._gpu = {r: v for r, v in self._gpu.items() if r in self.families}

    def card(self, engines, elapsed, ignore=()):
        """engines: {pid: {engine: 0 to 100}}, or None when the graphics card does not say who uses it."""
        if engines is None:
            self._gpu = {}
            return
        for room, pids in self.families.items():
            total = {}
            for pid in pids:
                for engine, v in engines.get(pid, {}).items() if pid not in ignore else ():
                    total[engine] = total.get(engine, 0) + v
            self._gpu[room] = min(100.0, soften(self._gpu.get(room), max(total.values(), default=0.0), elapsed))

    def uses(self, room):
        """dict(cpu, gpu, memory), each 0 to 100 or None; None when this room has no program we know."""
        cpu, memory = self._base.get(room, (None, None))
        all3 = dict(cpu=cpu, gpu=self._gpu.get(room), memory=memory)
        return {k: None if v is None else round(v) for k, v in all3.items()} if cpu is not None else None

    def heaviest(self, rooms):
        """The room that uses the most of anything, or None. It keeps its place as long as no other one is clearly above."""
        most = {r: max(v for v in (*self._base[r], self._gpu.get(r), 0) if v is not None) for r in rooms if r in self._base and self._base[r][0] is not None}
        top = max(most, key=most.get, default=None)
        if self._first in most and most[top] < most[self._first] + self.GAP:
            top = self._first
        if top is not None and most[top] < self.ENOUGH - (self.GAP if top == self._first else 0):
            top = None
        self._first = top
        return top


class Rates:
    """Counters that only go up -> how much per second since the previous reading. {name: (a, b…)} in and out."""

    def __init__(self):
        self._before = None

    def per_second(self, counters, now):
        """None: nothing to read, or first reading. A counter that is new or started again from zero does not count this time."""
        before, self._before = self._before, (now, counters) if counters else None
        if not before or not counters or now <= before[0]:
            return None
        return {n: tuple(max(0, b - a) / (now - before[0]) for a, b in zip(before[1][n], v)) for n, v in counters.items() if n in before[1]}


def _numbers(d, *names):
    """d, if it is a dictionary with a number under each of these names; else None."""
    return d if isinstance(d, dict) and all(type(d.get(n)) in (int, float) for n in names) else None


class Machine:
    """memory: what keep() returned last time. resumed: the engine only restarted itself, a moment ago."""

    def __init__(self, settings, memory=None, resumed=False, probe=None):
        self._settings, self._probe = settings, probe or _Probe()
        self.ignore = set()  # our own window
        self.shares, self._disks, self._network, self._read = Shares(), [], None, {}
        self._space, self._space_read = {}, None  # what is left on the disks, and when it was read
        self._measured = time.monotonic()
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
        clock = time.monotonic()
        elapsed, self._measured = clock - self._measured, clock
        self.shares.card(p.gpu_by_program(), elapsed, self.ignore)
        self._flows(p.disks(), p.network(), clock, elapsed)
        front = p.front()
        self._playing = bool(front and front[1] and front[0] not in self.ignore)
        if max(self._cpu.seen, self._gpu.seen) >= JUDGE_S:
            self._judge(max(self._cpu.value or 0, self._gpu.value or 0))
        gesture = p.gesture()
        if gesture:
            self._watch(now, *gesture, self._playing)
        if self._back and not 0 <= now - self._back["until"] < BACK_S:
            self._back = None

    def _flows(self, disks, network, clock, elapsed):
        """The disks and the network, softened. A reading that failed keeps the previous one, for a while."""
        for what, value in (("disks", disks), ("network", network)):
            if value is not None:
                self._read[what] = clock
        if disks is not None:
            before = dict(self._disks)
            self._disks = [(name, soften(before.get(name), load, elapsed)) for name, load in disks]
            if disks and (self._space_read is None or clock - self._space_read >= SPACE_S):
                self._space, self._space_read = self._probe.space([name for name, _ in disks]), clock
        elif clock - self._read.get("disks", clock) > SMOOTH_S:
            self._disks = []
        if network is not None:
            self._network = tuple(soften(a, b, elapsed) for a, b in zip(self._network or (None, None), network))
        elif clock - self._read.get("network", clock) > SMOOTH_S:
            self._network = None

    def total_memory(self):
        """In bytes; 0 when unknown."""
        return self._probe.total_memory()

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
            self._absence = None

    def returned(self, now):
        """The absence the human has just come back from, dict(since, until), during three minutes; else None."""
        return dict(self._back) if self._back and 0 <= now - self._back["until"] < BACK_S else None

    def state(self, now, active, up=False):
        """active: a session is at work. up: another one is at the cafeteria, or asked its question not long ago. Neither: it is night, whatever the
        computer does; only a red alert, which gets everyone up, prevents it."""
        if active or self._level or not self._judged and self._calm is None:
            self._calm, level = None, LEVELS[max(1, self._level)]
        else:
            level = LEVELS[0]
            if self._calm is None or self._calm > now:
                self._calm = now
        gpu = self._gpu.value
        return dict(cpu=round(self._cpu.value or 0), gpu=None if gpu is None else round(gpu), memory=round(self._memory), level=level,
                    disks=[dict(name=name, load=round(load), **dict(zip(("free", "total"), self._space.get(name, (None, None))))) for name, load in self._disks],
                    network=self._network and dict(zip(("received", "sent"), map(round, self._network))),
                    night=not (active or up or self._level == 3),
                    present=self._absence is None, playing=self._playing)


def room_left(places):
    """[path] -> (bytes free, bytes in all) of all of them together, or None when one does not answer."""
    try:
        found = [shutil.disk_usage(p) for p in places]
    except OSError:
        return None
    total = sum(u.total for u in found)
    return (sum(u.free for u in found), total) if total else None


def _total(rates):
    return tuple(sum(v[k] for v in rates.values()) for k in (0, 1)) if rates else None


# --- Windows -----------------------------------------------------------------------------------------------------------
# What a probe reads: cpu() and memory(), 0 to 100; gpu(ignored pids), 0 to 100 or None; gesture(): None or (seconds without touching
# anything or None, locked); front(): None or (pid of the program in front, it fills the screen); then, None when it cannot be read:
# gpu_by_program(), {pid: {engine: 0 to 100}} at the last gpu(); disks(), [(name, 0 to 100: share of the time it works)];
# space(names of disks), {name: (bytes free, bytes in all)}, only those that answer;
# network(), (bytes received, bytes sent) per second, real cards only; total_memory(), in bytes, or 0.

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

    class _NetworkCard(ctypes.Structure):  # MIB_IF_ROW2
        _fields_ = [("luid", ctypes.c_uint64), ("_a", ctypes.c_byte * 1144), ("flags", ctypes.c_uint8), ("_b", ctypes.c_byte * 55),
                    ("received", ctypes.c_uint64), ("_c", ctypes.c_uint64 * 8), ("sent", ctypes.c_uint64), ("_d", ctypes.c_uint64 * 8)]

    class _MonitorInfo(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("all", wintypes.RECT), ("free", wintypes.RECT), ("flags", wintypes.DWORD)]

    _k32.GetTickCount.restype = wintypes.DWORD
    _k32.GetDriveTypeW.argtypes = [wintypes.LPCWSTR]
    _k32.CreateFileW.restype = wintypes.HANDLE
    _k32.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
    _k32.DeviceIoControl.argtypes = [wintypes.HANDLE, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD,
                                     ctypes.POINTER(wintypes.DWORD), ctypes.c_void_p]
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
            self.last = None  # the last values, to know who uses the card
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
                self._query, self._again, self.last = None, time.monotonic() + 60, None
                return None
            first, self._seen = not self._seen, True
            self.last = None if first else self._instances()
            return self.busiest(self.last, ignored)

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
            # (A brand new program has no value yet: its status is neither 0 nor 1. The engines at rest are left out.)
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

        @classmethod
        def by_program(cls, instances):
            if instances is None:
                return None
            out = {}
            for name, value in instances:
                m = cls.NAME.match(name)
                if m:
                    engines = out.setdefault(int(m.group(1)), {})
                    engines[m.group(2)] = engines.get(m.group(2), 0) + value
            return out

    class _Disks:
        """The share of the time each disk works, like "Active time" in the Task Manager; only the disks that have a letter. The list is made
        again at each reading: the "PhysicalDisk" counter of Windows keeps the one it was opened with, and never shows a disk added later."""

        def __init__(self):
            self._before = {}

        @staticmethod
        def _ask(name, code, size):
            """What the disk "C:" or "PhysicalDrive0" answers, or None. Opened without any right and closed at once: nothing is read from it,
            and it can still be removed."""
            h = _k32.CreateFileW("\\\\.\\" + name, 0, 7, None, 3, 0, None)
            if h in (None, ctypes.c_void_p(-1).value):
                return None
            try:
                answer, got = ctypes.create_string_buffer(size), wintypes.DWORD()
                return answer.raw[:got.value] if _k32.DeviceIoControl(h, code, None, 0, answer, size, ctypes.byref(got), None) else None
            finally:
                _k32.CloseHandle(h)

        @classmethod
        def _times(cls):
            """{number of the disk: ("D: E:", its time at rest, the time now)}, both in the unit of Windows."""
            def number(answer, start, size):
                return int.from_bytes(answer[start:start + size], "little")

            letters, found, present = {}, {}, _k32.GetLogicalDrives()
            for letter in (chr(65 + i) + ":" for i in range(26) if present >> i & 1):
                kind = _k32.GetDriveTypeW(letter + "\\")  # 2: removable, 3: fixed; neither the network nor a CD
                if kind not in (2, 3) or kind == 2 and cls._ask(letter, 0x2D0800, 8) is None:  # an empty card reader
                    continue
                where = cls._ask(letter, 0x560000, 8 + 24 * 8)  # the disks behind this letter; of several, the first
                if where and len(where) >= 12 and number(where, 0, 4):
                    letters.setdefault(number(where, 8, 4), []).append(letter)
            for n, its in letters.items():
                t = cls._ask(f"PhysicalDrive{n}", 0x70020, 88)
                if t and len(t) >= 64:
                    found[n] = " ".join(its), number(t, 32, 8), number(t, 56, 8)
            return found

        @staticmethod
        def shares(before, after):
            """[(name, 0 to 100)], in the order of the letters, or None. A brand new disk has no "before": it counts from the next reading."""
            parts = ((name, rest - before[n][1], now - before[n][2]) for n, (name, rest, now) in after.items() if n in before)
            return sorted((name, min(100.0, max(0.0, 100 - 100 * rest / time_))) for name, rest, time_ in parts if time_ > 0) or None

        def read(self):
            before, self._before = self._before, self._times()
            return self.shares(before, self._before)

    def _cards():
        """{card: (bytes received, bytes sent)} since the start of the computer, for the real network cards; None when it cannot be read."""
        p = ctypes.c_void_p()
        try:
            helper = ctypes.WinDLL("iphlpapi")
            helper.GetIfTable2.argtypes = [ctypes.POINTER(ctypes.c_void_p)]
            helper.FreeMibTable.argtypes, helper.FreeMibTable.restype = [ctypes.c_void_p], None
            if helper.GetIfTable2(ctypes.byref(p)):
                return None
        except (OSError, AttributeError):
            return None
        try:
            count = ctypes.cast(p, ctypes.POINTER(wintypes.ULONG))[0]
            rows = ctypes.cast(p.value + 8, ctypes.POINTER(_NetworkCard))
            # Flags: 1, a real card; 2, a filter laid over one, which counts the same bytes again.
            return {rows[i].luid: (rows[i].received, rows[i].sent) for i in range(count) if rows[i].flags & 3 == 1}
        finally:
            helper.FreeMibTable(p)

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
            self._card, self._before, self._drives, self._net = _Counter(), self._times(), _Disks(), Rates()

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

        def total_memory(self):
            m = _MemoryStatus(size=ctypes.sizeof(_MemoryStatus))
            return m.a if _k32.GlobalMemoryStatusEx(ctypes.byref(m)) else 0

        def gpu(self, ignored):
            return self._card.read(ignored)

        def gpu_by_program(self):
            return self._card.by_program(self._card.last)

        def disks(self):
            return self._drives.read()

        def space(self, names):
            found = {name: room_left([letter + "\\" for letter in name.split()]) for name in names}  # "D: E:", one disk
            return {name: v for name, v in found.items() if v}

        def network(self):
            return _total(self._net.per_second(_cards(), time.monotonic()))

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

    def gpu_by_program(self):
        return None

    def disks(self):
        return None

    def space(self, names):
        return {}

    def network(self):
        return None

    def total_memory(self):
        return 0

    def front(self):
        return None


class _Linux(_Background):
    def __init__(self):
        super().__init__()
        self._before, self._drives, self._net = self._times(), Rates(), Rates()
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

    def total_memory(self):
        m = re.search(r"^MemTotal:\s+(\d+)", _file("/proc/meminfo"), re.M)
        return 1024 * int(m.group(1)) if m else 0

    def disks(self):
        """The time each real disk had something to do (13th column of /proc/diskstats, in milliseconds)."""
        rates = self._drives.per_second(self.busy_time(_file("/proc/diskstats"), self._real_disk), time.monotonic())
        return sorted((n, min(100.0, v[0] / 10)) for n, v in rates.items()) if rates else None

    @staticmethod
    def _real_disk(name):
        return os.path.exists(f"/sys/block/{name}/device")  # no partition, nor loop, zram, dm…

    def space(self, names):
        places = self.places(_file("/proc/self/mounts"), self._disk_of)
        found = {name: room_left(places[name]) for name in names if name in places}
        return {name: v for name, v in found.items() if v}

    @staticmethod
    def places(text, disk_of):
        """/proc/self/mounts -> {disk: [one folder per file system]}: the same one is often mounted several times."""
        seen, out = set(), {}
        for r in (line.split() for line in text.splitlines()):
            if len(r) > 3 and r[0].startswith("/dev/") and "ro" not in r[3].split(","):  # (what cannot be written to is always full)
                device = os.path.realpath(r[0])
                disk = device not in seen and disk_of(os.path.basename(device))
                seen.add(device)
                if disk:
                    out.setdefault(disk, []).append(re.sub(r"\\([0-7]{3})", lambda m: chr(int(m.group(1), 8)), r[1]))  # "\040": a space
        return out

    @classmethod
    def _disk_of(cls, name, depth=0):
        """The real disk under a partition, an encrypted or a grouped volume (the first one, when it lies on several)."""
        if cls._real_disk(name):
            return name
        under = sorted(os.path.basename(p) for p in glob.glob(f"/sys/class/block/{glob.escape(name)}/slaves/*"))
        if under and depth < 5:
            return cls._disk_of(under[0], depth + 1)
        parent = os.path.basename(os.path.dirname(os.path.realpath(f"/sys/class/block/{name}")))
        return parent if cls._real_disk(parent) else None

    @staticmethod
    def busy_time(text, real):
        rows = [line.split() for line in text.splitlines()]
        return {r[2]: (int(r[12]),) for r in rows if len(r) > 12 and int(r[3]) + int(r[7]) and real(r[2])}

    def network(self):
        text = _file("/proc/net/dev")
        return _total(self._net.per_second(self.cards(text, lambda n: os.path.exists(f"/sys/class/net/{n}/device")), time.monotonic()))

    @staticmethod
    def cards(text, real):
        """/proc/net/dev -> {card: (bytes received, bytes sent)}; real cards only, not those of virtual machines, containers or VPNs."""
        found = re.findall(r"^\s*([^\s:]+):\s*(\d+)(?:\s+\d+){7}\s+(\d+)", text, re.M)
        return {n: (int(a), int(b)) for n, a, b in found if real(n)}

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
    """Never tried on a real Mac: every answer that is not understood simply counts as unknown. The disks are not read."""

    def __init__(self):
        super().__init__()
        self._net = Rates()

    def cpu(self):
        return self.get("cpu")

    def memory(self):
        return self.get("memory") or 0

    def total_memory(self):
        return self.get("total") or 0

    def network(self):
        return self.get("network")

    @staticmethod
    def cards(text):
        """`netstat -ibn` -> {card: (bytes received, bytes sent)}: one line per address, the one of the card itself has <Link#…>."""
        rows = [line.split() for line in text.splitlines()]
        return {r[0]: (int(r[-5]), int(r[-2])) for r in rows
                if len(r) >= 10 and re.match(r"en\d+$", r[0]) and r[2].startswith("<Link#") and r[-5].isdigit() and r[-2].isdigit()}

    def read(self):
        idle = re.search(r'"HIDIdleTime"\s*=\s*(\d+)', _run("ioreg", "-r", "-d", "1", "-w", "0", "-c", "IOHIDSystem"))  # nanoseconds
        users = _run("ioreg", "-n", "Root", "-d", "1", "-w", "0")
        cards = re.findall(r'"Device Utilization %"\s*=\s*(\d+)', _run("ioreg", "-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"))
        cpu = [float(n) for n in re.findall(r"[\d.]+", _run("ps", "-A", "-o", "%cpu="))]
        total = _run("sysctl", "-n", "hw.memsize").strip()
        return dict(cpu=min(100.0, sum(cpu) / (os.cpu_count() or 1)) if cpu else None,
                    memory=self.used(_run("vm_stat"), total), total=int(total) if total.isdigit() else 0,
                    network=_total(self._net.per_second(self.cards(_run("netstat", "-ibn")), time.monotonic())),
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
