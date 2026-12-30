""""I'm using the computer": while the human reserves it, the programs started by the sessions run slowly (lowest priority, a few
threads of the processor). Nothing is stopped nor lost, and everything gets its speed back afterwards. Windows only.

Two files: <home>/reserve.json, what the human chose, and <home>/slowed.json, what must be given back. The second is always written
BEFORE a program is slowed: after a crash or a power cut, the next start gives everything back.

Never slowed: the sessions themselves, browsers, the desktop and the system, the program in front (the human is using it), and us.
"""
import ctypes
import os
import re
import threading
import time
from datetime import date, datetime, timedelta

from .config import read_json, write_json
from .machine import front
from .processes import WINDOWS, descendants, snapshot
from .texts import t

NORMAL, LOWEST = 0x20, 0x40  # NORMAL_PRIORITY_CLASS, IDLE_PRIORITY_CLASS
DAY = 86400
LONGEST_S = 7 * DAY
WEEKDAYS = "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"
NEVER = re.compile(r"^(msedge|msedgewebview2|chrome|chromium|brave|firefox|opera|vivaldi|arc|zen|librewolf|iexplore|explorer|dwm|csrss|smss"
                   r"|wininit|winlogon|services|svchost|lsass|fontdrvhost|sihost|ctfmon|taskmgr|taskhostw|dllhost|runtimebroker|audiodg|conhost"
                   r"|openconsole|windowsterminal|searchhost|startmenuexperiencehost|shellexperiencehost|textinputhost|applicationframehost"
                   r"|logonui|lockapp|consent|msmpeng|system|registry)(\.exe)?$", re.I)

# --- What the human chose ----------------------------------------------------------------------------------------------


def _minutes(text):
    """"20:30" -> 1230"""
    m = re.fullmatch(r"\s*(\d{1,2}):(\d\d)\s*", text) if isinstance(text, str) else None
    if not m or int(m.group(1)) > 23 or int(m.group(2)) > 59:
        raise ValueError(t("This time cannot be read: {0}", text))
    return int(m.group(1)) * 60 + int(m.group(2))


def _times(s, now):
    """(key, start, end) of each time a scheduled moment happens, from yesterday to next week. 22:00 to 01:00 ends the day after."""
    today = datetime.fromtimestamp(now).date()
    days = [date.fromisoformat(s["date"])] if s.get("date") else \
        [d for d in (today + timedelta(n) for n in range(-1, 9)) if d.weekday() in s["days"]]
    start, end = _minutes(s["from"]), _minutes(s["to"])
    for d in days:
        midnight = datetime(d.year, d.month, d.day)
        first = (midnight + timedelta(minutes=start)).timestamp()
        yield f"{s['id']}@{int(first)}", first, (midnight + timedelta(days=int(end <= start), minutes=end)).timestamp()


def _correct(s):
    try:
        if s.get("date"):
            date.fromisoformat(s["date"])
        elif not s["days"] or not all(type(d) is int and 0 <= d <= 6 for d in s["days"]):
            return False
        return type(s["id"]) is int and _minutes(s["from"]) != _minutes(s["to"])
    except (ValueError, KeyError, TypeError, AttributeError):
        return False


def _clock(when, now):
    """"22:30", "tomorrow at 09:00" or "Mon at 09:00"."""
    d, n = datetime.fromtimestamp(when), datetime.fromtimestamp(now)
    clock = d.strftime("%H:%M")
    if d.date() == n.date():
        return clock
    return t("tomorrow at {0}", clock) if d.date() == n.date() + timedelta(1) else t("{0} at {1}", t(WEEKDAYS[d.weekday()]), clock)


def _describe(s):
    if s.get("date"):
        days = t("once, {0}", t(WEEKDAYS[date.fromisoformat(s["date"]).weekday()]))
    else:
        days = t("every day") if len(s["days"]) == 7 else ", ".join(t(WEEKDAYS[d]) for d in s["days"])
    return t("{0}, from {1} to {2}", days, s["from"], s["to"])


class Reserve:
    def __init__(self, home, enabled):
        self._choices, self._notes = os.path.join(home, "reserve.json"), os.path.join(home, "slowed.json")
        self.available = bool(WINDOWS and enabled)
        self._busy = threading.RLock()  # the page asks from another thread
        self._slow_now = 0
        d = read_json(self._choices, {})
        r = d.get("now")
        self._now = r if isinstance(r, dict) and type(r.get("until")) in (int, float, type(None)) and "until" in r else None
        listed = lambda name: d[name] if isinstance(d.get(name), list) else []
        self._schedule = [s for s in listed("schedule") if _correct(s)]
        self._skipped = [k for k in listed("skipped") if isinstance(k, str) and re.fullmatch(r"\d+@\d+", k)]
        self._slowed = {}  # {(pid, started): (threads, priority) to give back}
        for key, value in (read_json(self._notes, {}) if WINDOWS else {}).items():
            try:
                pid, started = key.split("@")
                self._slowed[int(pid), float(started)] = int(value[0]), int(value[1])
            except (ValueError, TypeError, IndexError, KeyError):
                pass
        if self._slowed and not (self.available and self._current(time.time())):
            self._give_back()

    # --- Choices

    def _check(self):
        if not self.available:
            raise ValueError(t("This is turned off in settings.json (reserve_computer)") if WINDOWS else t("This only works on Windows"))

    def _save(self, now):
        """Keeps the choices, without what is over."""
        self._schedule = [s for s in self._schedule if not s.get("date") or any(end > now for _, _, end in _times(s, now))]
        self._skipped = [k for k in self._skipped if int(k.split("@")[1]) > now - 2 * DAY]
        write_json(self._choices, dict(now=self._now, schedule=self._schedule, skipped=self._skipped))

    def reserve(self, seconds=None):
        """seconds: None until released."""
        self._check()
        if seconds is not None and not (type(seconds) in (int, float) and 60 <= seconds <= LONGEST_S):
            raise ValueError(t("The duration must be between one minute and seven days"))
        with self._busy:
            now = time.time()
            self._now = dict(until=now + seconds if seconds else None)
            self._save(now)

    def release(self):
        """Now; a scheduled moment under way is skipped, this time only."""
        self._check()
        with self._busy:
            now = time.time()
            self._now = None
            self._skipped += [k for s in self._schedule for k, start, end in _times(s, now) if start <= now < end and k not in self._skipped]
            self._save(now)

    def schedule(self, start, end, days=None):
        """start, end: "20:00"; days: 0 (Monday) to 6; none: the next time only."""
        self._check()
        with self._busy:
            now = time.time()
            first, last = _minutes(start), _minutes(end)
            if first == last:
                raise ValueError(t("The start and the end must be different"))
            if days and not (isinstance(days, (list, tuple, set)) and all(type(d) is int and 0 <= d <= 6 for d in days)):
                raise ValueError(t("These days cannot be read"))
            # A number that was skipped must not serve again: its moment would be skipped too.
            used = [s["id"] for s in self._schedule] + [int(k.split("@")[0]) for k in self._skipped]
            s = {"id": max(used, default=0) + 1, "from": "%02d:%02d" % divmod(first, 60), "to": "%02d:%02d" % divmod(last, 60)}
            if days:
                s["days"] = sorted(set(days))
            else:
                n = datetime.fromtimestamp(now)
                s["date"] = (n.date() + timedelta(int(first < n.hour * 60 + n.minute))).isoformat()
            self._schedule.append(s)
            self._save(now)

    def unschedule(self, id):
        self._check()
        with self._busy:
            left = [s for s in self._schedule if s["id"] != id]
            if len(left) == len(self._schedule):
                raise ValueError(t("This moment is no longer in the list"))
            self._schedule = left
            self._save(time.time())

    def _current(self, now):
        """None: free; else the end of the reservation, in a tuple: (None,) until released."""
        ends = [self._now["until"]] if self._now and (self._now["until"] is None or now < self._now["until"]) else []
        ends += [end for s in self._schedule for k, start, end in _times(s, now) if start <= now < end and k not in self._skipped]
        return (None if None in ends else max(ends),) if ends else None

    def state(self, now):
        if not self.available:
            return dict(reserved=False, until=None, slowed=0, next=None, schedule=[])
        with self._busy:
            current = self._current(now)
            coming = [start for s in self._schedule for _, start, _ in _times(s, now) if start > now]
            return dict(reserved=bool(current), until=_clock(current[0], now) if current and current[0] else None,
                        slowed=self._slow_now if current else 0, next=_clock(min(coming), now) if coming else None,
                        schedule=[dict(id=s["id"], text=_describe(s)) for s in self._schedule])

    # --- Slowing down, giving back

    def apply(self, now, roots, processes):
        """Every three seconds. roots: the pids of the sessions."""
        if not self.available:
            return
        with self._busy:
            if self._current(now):
                self._slow(self._targets(roots, processes), processes)
            elif self._slowed:
                self._give_back()

    def close(self):
        with self._busy:
            if self._slowed:
                self._give_back()

    @staticmethod
    def _targets(roots, processes):
        """The programs to slow down."""
        found = set().union(*(descendants(r, processes) for r in roots)) - set(roots) if roots else set()
        # Us: this program, what it started (our window), and what started it.
        ours = {os.getpid()} | descendants(os.getpid(), processes)
        found -= ours | {p.pid for p in _ancestors(processes.get(os.getpid()), processes)}
        in_front = front()
        found.discard(in_front and in_front[0])
        return {pid for pid in found if processes[pid].started and not NEVER.match(processes[pid].name)}

    def _slow(self, targets, processes):
        everything, few = _threads()
        new, wrong = {}, []
        for pid in targets:
            key = pid, processes[pid].started
            present = _tune(*key) if key not in self._slowed else None
            if present:
                # Born slow, from a slow parent: what it should have is what its parent had.
                new[key] = self._inherited(processes[pid], processes, everything) if present == (few, LOWEST) else present
        if new:
            self._slowed.update(new)
            if len(self._slowed) > 3000:  # those that are gone stay, for the children they may have left
                self._slowed = {k: v for k, v in self._slowed.items() if k[0] in processes}
            self._write_notes()
        self._slow_now = sum(_tune(pid, processes[pid].started, few, LOWEST) is not None for pid in targets)
        # A slowed program the human now has in front gets its speed back; slow again once it is left.
        used = processes.get((front() or (0,))[0])
        if used and used.pid not in targets and (used.pid, used.started) in self._slowed:
            _tune(used.pid, used.started, *self._slowed[used.pid, used.started])

    def _write_notes(self):
        write_json(self._notes, {f"{pid}@{start!r}": list(v) for (pid, start), v in self._slowed.items()})

    def _inherited(self, p, processes, everything):
        """The true setting of a program born slow: the one of its nearest noted parent, even gone; else the ordinary one."""
        for q in [p, *_ancestors(p, processes)]:
            if (q.pid, q.started) in self._slowed:
                return self._slowed[q.pid, q.started]
            if q.parent not in processes:
                gone = [start for pid, start in self._slowed if pid == q.parent and start <= q.started]
                if gone:
                    return self._slowed[q.parent, max(gone)]
        return everything, NORMAL

    def _is_ours(self, p, processes):
        """It was slowed by us, or born from a program we slowed."""
        noted = {pid for pid, _ in self._slowed}
        return any((q.pid, q.started) in self._slowed or q.parent not in processes and q.parent in noted for q in [p, *_ancestors(p, processes)])

    def _give_back(self):
        """Gives everyone their speed back, also to the children born slow; again until none is left (some may be born meanwhile)."""
        everything, few = _threads()
        quiet = 0
        for _ in range(20):
            processes, found = snapshot(), False
            for p in processes.values():
                if not self._is_ours(p, processes):
                    continue
                present, noted = _tune(p.pid, p.started), self._slowed.get((p.pid, p.started))
                if not present or not noted and present != (few, LOWEST):
                    continue
                threads, priority = noted or self._inherited(p, processes, everything)
                # Only what we changed: a program may have chosen another priority for itself since.
                wanted = threads if present[0] == few else present[0], priority if present[1] == LOWEST else present[1]
                if wanted != present:
                    found = _tune(p.pid, p.started, *wanted) is not None or found
            quiet = 0 if found else quiet + 1
            if quiet == 2:
                break
            time.sleep(0.1)
        self._slowed, self._slow_now = {}, 0
        self._write_notes()


def _ancestors(p, processes):
    """What started it, from the nearest; a number used again is not a parent."""
    seen = set()
    while p:
        parent = processes.get(p.parent)
        if not parent or parent.pid in seen or parent.started and p.started and parent.started > p.started:
            return
        seen.add(parent.pid)
        yield parent
        p = parent


# --- Windows -----------------------------------------------------------------------------------------------------------

if WINDOWS:
    from ctypes import wintypes

    _k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _k32.OpenProcess.restype = _k32.GetCurrentProcess.restype = wintypes.HANDLE
    _k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    _k32.CloseHandle.argtypes = [wintypes.HANDLE]
    _k32.GetProcessTimes.argtypes = [wintypes.HANDLE] + [ctypes.POINTER(ctypes.c_uint64)] * 4
    _k32.GetProcessAffinityMask.argtypes = [wintypes.HANDLE] + [ctypes.POINTER(ctypes.c_size_t)] * 2
    _k32.SetProcessAffinityMask.argtypes = [wintypes.HANDLE, ctypes.c_size_t]
    _k32.GetPriorityClass.argtypes = [wintypes.HANDLE]
    _k32.GetPriorityClass.restype = wintypes.DWORD
    _k32.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]

    def _threads():
        """(all the threads of the processor, those left to slow programs: the last ones, a sixth, two if possible), as bits."""
        own, system = ctypes.c_size_t(), ctypes.c_size_t()
        _k32.GetProcessAffinityMask(_k32.GetCurrentProcess(), ctypes.byref(own), ctypes.byref(system))
        bits = [1 << i for i in range(64) if system.value >> i & 1]
        return system.value, sum(bits[-max(1, min(max(2, len(bits) // 6), len(bits) // 2)):])

    def _tune(pid, start, threads=None, priority=None):
        """Sets a program, if it is still the same one, and returns what it had: (threads, priority); None: gone, or not ours.
        (On computers with more than 64 threads, Windows may not tell them: 0, and only the priority is touched.)"""
        h = _k32.OpenProcess(0x1000 | (0x0200 if priority else 0), False, pid)  # QUERY_LIMITED_INFORMATION, SET_INFORMATION
        if not h:
            return None
        try:
            t4, own, system = [ctypes.c_uint64() for _ in range(4)], ctypes.c_size_t(), ctypes.c_size_t()
            if not _k32.GetProcessTimes(h, *map(ctypes.byref, t4)) or abs(t4[0].value / 1e7 - 11644473600 - start) > 0.001 \
                    or not _k32.GetProcessAffinityMask(h, ctypes.byref(own), ctypes.byref(system)):
                return None
            before = own.value, _k32.GetPriorityClass(h)
            if not before[1]:
                return None
            if threads and own.value and own.value != threads:
                _k32.SetProcessAffinityMask(h, threads)
            if priority and priority != before[1]:
                _k32.SetPriorityClass(h, priority)
            return before
        finally:
            _k32.CloseHandle(h)
