"""The programs running on this computer: who started whom, since when, and how much processor time each one used.

Windows: one system call for everything. Linux: /proc. macOS: `ps` (written from its documentation, never tried on a Mac).
Nothing here changes anything.
"""
import ctypes
import os
import re
import subprocess
import sys
import time

WINDOWS = sys.platform == "win32"
MAC = sys.platform == "darwin"


class Process:
    """One program. `cpu`: seconds of processor used; `memory`: bytes; `started`: seconds since 1970, or 0. A pid can be used again later, the pair
    (pid, started) cannot. `command` and `memory` are only read when asked for."""
    __slots__ = ("pid", "parent", "name", "cpu", "_memory", "started", "_command")

    def __init__(self, pid, parent=0, name="", command="", cpu=0.0, started=0.0, memory=0):
        self.pid, self.parent, self.name, self.cpu, self.started, self._memory = pid, parent, name, cpu, started, memory
        self._command = command

    @property
    def command(self):
        if callable(self._command):
            self._command = self._command()
        return self._command

    @property
    def memory(self):
        if callable(self._memory):
            self._memory = self._memory()
        return self._memory

    def __repr__(self):
        return f"Process({self.pid}, {self.name!r})"


def descendants(pid, processes, others=()):
    """The pids of everything this program started, directly or not (without itself, nor the `others` and what those started)."""
    children = {}
    for p in processes.values():
        children.setdefault(p.parent, []).append(p)
    found, todo = set(), [pid]
    while todo:
        parent = processes.get(todo.pop())
        for p in children.get(parent.pid, ()) if parent else ():
            # Older than its "parent": the real one is gone, and its number was given to another program.
            if p.pid not in found and p.pid != pid and p.pid not in others and not (p.started and parent.started and p.started < parent.started):
                found.add(p.pid)
                todo.append(p.pid)
    return found


def families(roots, processes):
    """{room: pids} from {room: pid of its session}: the session and all it started. A program counts only once, for the session closest to it;
    one that serves several rooms cannot be shared out: those rooms get None."""
    pids, out = list(roots.values()), {}
    for room, root in roots.items():
        others = [p for p in pids if p != root]
        out[room] = None if pids.count(root) > 1 or root not in processes else {root} | descendants(root, processes, others)
    return out


class Watch:
    """How many cores each program used between the last two updates."""

    def __init__(self):
        self._before, self._time, self._cores = {}, None, {}

    def update(self, processes, now):
        after = {(p.pid, p.started): p.cpu for p in processes.values()}
        elapsed = now - self._time if self._time is not None else 0
        if self._time is not None and 0 <= elapsed < 0.2:
            return  # twice at the same moment: nothing to measure yet
        self._cores = {k[0]: max(0.0, cpu - self._before[k]) / elapsed for k, cpu in after.items() if k in self._before} if elapsed > 0 else {}
        self._before, self._time = after, now

    def cores(self, pid):
        """1.5: one core and a half; None: not seen twice yet, or gone."""
        return self._cores.get(pid)


# --- Windows -----------------------------------------------------------------------------------------------------------

if WINDOWS:
    from ctypes import wintypes

    # (WinDLL rather than windll: these declarations stay ours, other modules make their own.)
    _k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _nt = ctypes.WinDLL("ntdll")
    _k32.OpenProcess.restype = wintypes.HANDLE
    _k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    _k32.CloseHandle.argtypes = [wintypes.HANDLE]
    _k32.GetProcessTimes.argtypes = [wintypes.HANDLE] + [ctypes.POINTER(ctypes.c_uint64)] * 4
    _k32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    _nt.NtQueryInformationProcess.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.ULONG, ctypes.POINTER(wintypes.ULONG)]
    _nt.NtQuerySystemInformation.argtypes = [ctypes.c_int, ctypes.c_void_p, wintypes.ULONG, ctypes.POINTER(wintypes.ULONG)]

    class _UnicodeString(ctypes.Structure):
        _fields_ = [("length", wintypes.USHORT), ("maximum", wintypes.USHORT), ("buffer", ctypes.c_void_p)]

    class _Entry(ctypes.Structure):  # SYSTEM_PROCESS_INFORMATION, its beginning
        _fields_ = [("next", wintypes.ULONG), ("threads", wintypes.ULONG), ("private", ctypes.c_int64), ("faults", wintypes.ULONG),
                    ("most_threads", wintypes.ULONG), ("cycles", ctypes.c_uint64), ("created", ctypes.c_int64), ("user", ctypes.c_int64),
                    ("kernel", ctypes.c_int64), ("name", _UnicodeString), ("priority", wintypes.LONG), ("pid", ctypes.c_size_t),
                    ("parent", ctypes.c_size_t)]

    _commands = {}  # (pid, started) -> command line: it never changes

    def _since_1970(filetime):
        return filetime / 1e7 - 11644473600 if filetime else 0.0

    def _open(pid):
        return _k32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION

    def _read_command(pid):
        h = _open(pid)
        if not h:
            return ""
        try:
            size = wintypes.ULONG()
            _nt.NtQueryInformationProcess(h, 60, None, 0, ctypes.byref(size))  # ProcessCommandLineInformation
            if not size.value:
                return ""
            buffer = ctypes.create_string_buffer(size.value + 16)
            if _nt.NtQueryInformationProcess(h, 60, buffer, len(buffer), ctypes.byref(size)):
                return ""
            text = _UnicodeString.from_buffer(buffer)
            return ctypes.wstring_at(text.buffer, text.length // 2) if text.buffer else ""
        finally:
            _k32.CloseHandle(h)

    def _command(pid, start):
        if (pid, start) not in _commands:
            _commands[pid, start] = _read_command(pid) if started(pid) == start else ""
        return _commands[pid, start]

    def snapshot():
        """{pid: Process} of everything that runs."""
        size = 1 << 20
        while True:
            buffer, needed = ctypes.create_string_buffer(size), wintypes.ULONG()
            status = _nt.NtQuerySystemInformation(5, buffer, size, ctypes.byref(needed)) & 0xFFFFFFFF  # SystemProcessInformation
            if status != 0xC0000004:  # STATUS_INFO_LENGTH_MISMATCH: more programs than expected
                break
            size = max(size * 2, needed.value + 65536)
        if status:
            raise OSError(f"the list of programs cannot be read (0x{status:08X})")
        found, offset = {}, 0
        while True:
            e = _Entry.from_buffer(buffer, offset)
            if e.pid:  # 0: the idle time of the processor, not a program
                name = ctypes.wstring_at(e.name.buffer, e.name.length // 2) if e.name.buffer else ""
                start = _since_1970(e.created)
                found[e.pid] = Process(e.pid, e.parent, name, lambda k=(e.pid, start): _command(*k), (e.user + e.kernel) / 1e7, start,
                                       max(0, e.private))
            if not e.next:
                break
            offset += e.next
        if len(_commands) > 2 * len(found) + 200:
            here = {(p.pid, p.started) for p in found.values()}
            for key in [k for k in list(_commands) if k not in here]:
                _commands.pop(key, None)
        return found

    def alive(pid):
        """This program still runs."""
        h = _open(pid)
        if not h:
            return ctypes.get_last_error() == 5  # ERROR_ACCESS_DENIED: it is there, but not ours
        try:
            code = wintypes.DWORD()
            return not _k32.GetExitCodeProcess(h, ctypes.byref(code)) or code.value == 259  # STILL_ACTIVE
        finally:
            _k32.CloseHandle(h)

    def started(pid):
        """When this program started, in seconds since 1970; 0: gone, or unknown."""
        h = _open(pid)
        if not h:
            return 0.0
        try:
            code, t = wintypes.DWORD(), [ctypes.c_uint64() for _ in range(4)]
            if _k32.GetExitCodeProcess(h, ctypes.byref(code)) and code.value != 259 or not _k32.GetProcessTimes(h, *map(ctypes.byref, t)):
                return 0.0
            return _since_1970(t[0].value)
        finally:
            _k32.CloseHandle(h)

# --- Linux -------------------------------------------------------------------------------------------------------------

elif not MAC:
    _TICKS, _PAGE = os.sysconf("SC_CLK_TCK"), os.sysconf("SC_PAGE_SIZE")
    _boot = None

    def _boot_time():
        global _boot
        if _boot is None:  # read once: Linux corrects it now and then, and the starts would seem to move
            _boot = 0.0
            with open("/proc/stat") as f:
                _boot = next((float(line.split()[1]) for line in f if line.startswith("btime ")), 0.0)
        return _boot

    def _stat(pid):
        """(name, fields after the name) of /proc/<pid>/stat, or None. The name may contain spaces and parentheses."""
        try:
            with open(f"/proc/{pid}/stat", encoding="utf-8", errors="replace") as f:
                text = f.read()
        except OSError:
            return None
        rest = text[text.rfind(")") + 2:].split()
        return (text[text.find("(") + 1:text.rfind(")")], rest) if len(rest) > 19 and rest[0] not in "ZX" else None  # Z: finished

    def _command(pid):
        try:
            with open(f"/proc/{pid}/cmdline", encoding="utf-8", errors="replace") as f:
                return f.read().rstrip("\0").replace("\0", " ")
        except OSError:
            return ""

    def snapshot():
        """{pid: Process} of everything that runs."""
        found = {}
        for entry in os.listdir("/proc"):
            s = _stat(entry) if entry.isdigit() else None
            if not s:
                continue
            pid, (name, f) = int(entry), s
            command = lambda pid=pid: _command(pid)
            if len(name) == 15:  # Linux cuts it there
                command = command()
                whole = os.path.basename(command.split(" ")[0])
                name = whole if whole.startswith(name) else name
            found[pid] = Process(pid, int(f[1]), name, command, (int(f[11]) + int(f[12])) / _TICKS,
                                 _boot_time() + int(f[19]) / _TICKS, lambda pid=pid, all=int(f[21]): _own_memory(pid, all * _PAGE))
        return found

    def _own_memory(pid, resident):
        """What several programs share is divided between them; the resident memory would count it once each."""
        try:
            with open(f"/proc/{pid}/smaps_rollup") as f:
                return next(1024 * int(line.split()[1]) for line in f if line.startswith("Pss:"))
        except (OSError, StopIteration):  # gone, someone else's, or an old Linux
            return max(0, resident)

    def alive(pid):
        """This program still runs."""
        return _stat(pid) is not None

    def started(pid):
        """When this program started, in seconds since 1970; 0: gone, or unknown."""
        s = _stat(pid)
        return _boot_time() + int(s[1][19]) / _TICKS if s else 0.0

# --- macOS (never tried on a real one) ---------------------------------------------------------------------------------


def _ps(*options):
    try:
        return subprocess.run(["ps", *options], stdin=subprocess.DEVNULL, capture_output=True, text=True, errors="replace", timeout=10,
                              env=dict(os.environ, LC_ALL="C")).stdout
    except (OSError, subprocess.SubprocessError):
        return ""


def _ps_date(text):
    try:
        return time.mktime(time.strptime(" ".join(text.split()), "%a %b %d %H:%M:%S %Y"))
    except (ValueError, OverflowError):
        return 0.0


def _ps_list(text):
    """What `ps -axo pid=,ppid=,rss=,time=,lstart=,command=` prints -> {pid: Process}."""
    found = {}
    for line in text.splitlines():
        m = re.match(r"\s*(\d+)\s+(\d+)\s+(\d+)\s+(?:(\d+)-)?([\d:.]+)\s+(\w{3}\s+\w{3}\s+\d+\s+[\d:]+\s+\d{4})\s*(.*)", line)
        if not m:
            continue
        cpu = 0.0
        for part in m.group(5).split(":"):  # "12:34.56" or "1:02:03"
            cpu = cpu * 60 + float(part or 0)
        command = m.group(7).strip()
        # A path may contain spaces: "/Applications/Some Browser.app/Contents/MacOS/Some Browser --flag".
        inside = re.search(r"/Contents/MacOS/([^/]+?)(?= -|$)", command)
        name = inside.group(1) if inside else os.path.basename(command.split(" ")[0])
        found[int(m.group(1))] = Process(int(m.group(1)), int(m.group(2)), name, command, cpu + 86400 * int(m.group(4) or 0),
                                         _ps_date(m.group(6)), 1024 * int(m.group(3)))
    return found


if MAC:
    def snapshot():
        """{pid: Process} of everything that runs."""
        return _ps_list(_ps("-axo", "pid=,ppid=,rss=,time=,lstart=,command="))

    def alive(pid):
        """This program still runs."""
        try:
            os.kill(pid, 0)  # signal 0: only asks
        except PermissionError:
            return True
        except (OSError, OverflowError):
            return False
        return True

    def started(pid):
        """When this program started, in seconds since 1970; 0: gone, or unknown."""
        return _ps_date(_ps("-p", str(pid), "-o", "lstart="))


def same(pid, written):
    """Still there, and not another program that was given the same number since."""
    return alive(pid) and started(pid) <= written + 5
