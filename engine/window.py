"""The window of the studio: a Chromium browser opened on one bare page (`--app=`), with a profile of its own.

Windows: Edge, Chrome, Brave, Chromium or Vivaldi; Opera too, by another way (see OPERA). Tried for real: Edge, Opera GX. The window can shrink to a small view in a corner, in front of the others, and the browser
can never outlive this program. Linux and macOS: the same bare window when such a browser is there (macOS: never tried on a real one),
without the small view (Opera there: an ordinary window, with its tabs). No such browser: a tab in the default one.
"""
import ctypes
import json
import os
import pathlib
import shutil
import signal
import subprocess
import threading
import time
import webbrowser

from .config import BROWSERS, read_json, write_json
from .processes import MAC, WINDOWS, descendants, snapshot
from .texts import t

COMPACT = 440, 170  # what the page sees, in points
GAP = 12
QUIET = ["--no-default-browser-check", "--disable-sync", "--disable-background-mode", "--disable-background-networking",
         "--disable-component-update", "--disable-extensions", "--disable-default-apps", "--disable-domain-reliability", "--no-pings",
         "--disable-breakpad", "--hide-crash-restore-bubble", "--disable-session-crashed-bubble", "--no-service-autorun",
         "--autoplay-policy=no-user-gesture-required"]  # sounds without waiting for a first click
# No network for this window (127.0.0.1 needs no proxy), no search for televisions, and no sign-in with the account of the computer.
# Edge (to Microsoft) and Opera (to Opera) still open one connection of their own when they start; for Edge, no option closes it.
INSIDE = ["--proxy-server=127.0.0.1:9", "--disable-features=MediaRouter,msImplicitSignin,msEdgeImplicitSignin,msOneAuthEnabled,OneAuth,"
          "msSingleSignOnOSForPrimaryAccountIsShared"]

# Opera does not know --app. It opens a page of ours, which opens the studio in a window apart (one thin line with the address, no tabs); then the
# first window goes away. SIGN is the title of that first page: nothing else tells the two windows from each other.
OPERA = "opera", "opera-gx"
SIGN, DONE = "Stationside is opening", "(done)"  # the title, and what it gains once the window apart is there
DOOR = """<!DOCTYPE html><meta charset="utf-8"><title>%s</title><style>html{background:#0b1220}</style>
<script>setTimeout(() => { if (window.open(%s, "_blank", "popup,width=1000,height=700")) document.title += " %s"; else location.replace(%s); }, 300)</script>
"""


def find_browsers():
    """The browsers of this computer that can open a bare window, {name: path}. The first one is the automatic choice."""
    if WINDOWS:
        places = [p for p in map(os.environ.get, ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")) if p]
        known = {"edge": r"Microsoft\Edge\Application\msedge.exe", "chrome": r"Google\Chrome\Application\chrome.exe",
                 "brave": r"BraveSoftware\Brave-Browser\Application\brave.exe", "chromium": r"Chromium\Application\chrome.exe",
                 "vivaldi": r"Vivaldi\Application\vivaldi.exe", "opera": r"Opera\opera.exe", "opera-gx": r"Opera GX\opera.exe"}
        places += [os.path.join(p, "Programs") for p in places[-1:]]  # where Opera goes when it is installed for one person
        paths = {name: [os.path.join(place, program) for place in places] for name, program in known.items()}
    elif MAC:
        known = {"chrome": "Google Chrome", "edge": "Microsoft Edge", "brave": "Brave Browser", "chromium": "Chromium", "vivaldi": "Vivaldi",
                 "opera": "Opera", "opera-gx": "Opera GX"}
        paths = {name: [f"{place}/{app}.app/Contents/MacOS/{app}" for place in ("/Applications", os.path.expanduser("~/Applications"))]
                 for name, app in known.items()}
    else:
        known = {"chrome": ("google-chrome", "google-chrome-stable"), "edge": ("microsoft-edge", "microsoft-edge-stable"),
                 "brave": ("brave-browser", "brave"), "chromium": ("chromium", "chromium-browser"),
                 "vivaldi": ("vivaldi", "vivaldi-stable"), "opera": ("opera", "opera-stable")}
        paths = {name: [p for p in map(shutil.which, programs) if p] for name, programs in known.items()}
    found = {name: next(filter(os.path.isfile, where), None) for name, where in paths.items()}
    return {name: path for name, path in found.items() if path}


def _is_place(p):
    return isinstance(p, list) and len(p) == 4 and all(type(n) is int for n in p) and p[2] > 100 and p[3] > 60


class Window:
    """kind: "app" (a bare window of ours), "browser" (a tab somewhere) or "none".
    address: a function that gives the address to open, different each time.
    tracked: is_open() really knows. When it is false, is_open() always says yes: only the page, by asking for the state or not, tells."""

    def __init__(self, address, home, settings):
        self.address, self.kind = address, settings.get("window", "app")
        if self.kind not in ("app", "browser", "none"):
            self.kind = "app"
        self._memory = os.path.join(home, "window.json")
        r = read_json(self._memory, {})
        self.browsers = find_browsers() if self.kind == "app" else {}  # what the options offer; a change counts at the next opening
        wanted, usual = settings.get("browser", "auto"), next(iter(self.browsers), None)
        if self.kind == "app" and wanted in BROWSERS and wanted not in self.browsers:
            settings.setdefault("problems", []).append(t("{0} was not found on this computer: another browser is used", BROWSERS[wanted]))
        name = wanted if wanted in self.browsers else usual
        if self.kind == "app" and not name:
            self.kind = "browser"
        self._browser, self._is_opera = self.browsers.get(name), name in OPERA
        # Each browser has its own profile: one may refuse, or damage, that of another. The folder "browser" belongs to the first one that used it
        # (when nothing says which: the automatic choice, the only one there was at first).
        self._first = r.get("browser") if r.get("browser") in BROWSERS else usual if os.path.isdir(os.path.join(home, "browser")) else name
        self._profiles = [os.path.join(os.path.abspath(home), f) for f in ("browser", *("browser-" + b for b in BROWSERS))]
        self._profiles += [_profile_for(path, self._profiles[0]) for path in self.browsers.values()]  # (those of snaps are elsewhere)
        self._profile = _profile_for(self._browser, self._profiles[0] + ("" if name == self._first else "-" + name)) if name else None
        self.mode = "compact" if self.can_compact and r.get("mode") == "compact" else "full"
        self._full, self._small = (r.get(n) if _is_place(r.get(n)) else None for n in ("full", "compact"))
        self._maximized = r.get("maximized") is True
        self._program = self._job = self._h = None
        self._known, self._known_until = set(), 0.0
        self._busy = threading.RLock()  # the page asks from another thread
        if WINDOWS and self.kind == "app":
            _true_pixels()

    @property
    def can_compact(self):
        return WINDOWS and self.kind == "app"

    @property
    def tracked(self):
        return self.kind == "app" and not MAC  # on macOS, a browser stays there after its last window is closed

    def open(self):
        with self._busy:
            if self.kind == "app":
                try:
                    return self._open_app()
                except OSError:  # no window came: a tab is better than nothing
                    self._stop()
                    self.kind, self.mode = "browser", "full"
            # (Without a screen, Linux would open a text browser in the terminal.)
            if self.kind == "browser" and (WINDOWS or MAC or os.environ.get("DISPLAY") or os.environ.get("WAYLAND_DISPLAY")):
                webbrowser.open(self.address())

    def is_open(self):
        if not self.tracked:
            return True
        with self._busy:
            if WINDOWS:
                if not self._h or not _u32.IsWindow(self._h):
                    self._h = self._find()
                return bool(self._h)
            return bool(self._program) and self._program.poll() is None

    def pids(self):
        """Every program of our window. Up to ten seconds old."""
        program, job = self._program, self._job  # (asked from another thread, perhaps while the window opens or closes)
        if not program:
            return set()
        if job:
            return set(job.pids())
        if time.monotonic() >= self._known_until:
            self._known = {program.pid} | descendants(program.pid, snapshot())
            self._known_until = time.monotonic() + 10
        return set(self._known)

    def show(self):
        """Brings the window back in front (the human opened the studio a second time)."""
        with self._busy:
            if not self.can_compact or not self.is_open():
                return
            if _u32.IsIconic(self._h):
                _u32.ShowWindow(self._h, 9)  # SW_RESTORE
            _u32.SetForegroundWindow(self._h)
            if self.mode == "full":  # Windows often refuses the keyboard to a program in the background: at least on top
                _u32.SetWindowPos(self._h, _IN_FRONT, 0, 0, 0, 0, _WITHOUT_FOCUS | 3)
                _u32.SetWindowPos(self._h, _NOT_IN_FRONT, 0, 0, 0, 0, _WITHOUT_FOCUS | 3)

    def close(self):
        with self._busy:
            if self._job:
                for h in _windows_of(self.pids()):
                    _u32.PostMessageW(h, 0x10, 0, 0)  # WM_CLOSE
                self._job.wait(5)
            self._stop()
            self._h = None

    # --- Opening

    def _open_app(self):
        self._prepare_profile()
        self._stop_leftover()
        # Some versions of some browsers do not like some of these options: once more without them.
        if not self._launch(QUIET):
            self._stop()
            if not self._launch([]):
                raise OSError("the window did not open")
        if WINDOWS:
            self._put(_IN_FRONT if self.mode == "compact" else _NOT_IN_FRONT, self._wanted())
            if self.mode == "full" and self._maximized:
                _u32.ShowWindow(self._h, 3)  # SW_MAXIMIZE

    def _prepare_profile(self):
        """A new profile must neither welcome the human, nor sign in, nor stay in the background."""
        self._save()  # whose profile it is
        if os.path.exists(os.path.join(self._profile, "Local State")):
            return
        write_json(os.path.join(self._profile, "Local State"), {
            "background_mode": {"enabled": False}, "startup_boost": {"enabled": False}, "fre": {"has_user_seen_fre": True}})
        write_json(os.path.join(self._profile, "Default", "Preferences"), {
            "signin": {"allowed": False, "allowed_on_next_startup": False}, "credentials_enable_service": False,
            "browser": {"show_hub_apps_tower": False, "has_seen_welcome_page": True}, "translate": {"enabled": False},
            "search": {"suggest_enabled": False}, "autofill": {"profile_enabled": False, "credit_card_enabled": False}})

    def _stop_leftover(self):
        """A browser that still holds one of our profiles after a crash would show a dead address. Only ours: the profile says so."""
        flags = [f"--user-data-dir={p} ".lower() for p in {self._profile, *self._profiles}]
        for p in snapshot().values():
            if p.pid == os.getpid() or not any(n in p.name.lower() for n in ("edge", "chrom", "brave", "vivaldi", "opera")):
                continue
            command = p.command.lower().replace('"', "") + " "
            if any(f in command for f in flags) and "--type=" not in command:
                try:
                    os.kill(p.pid, signal.SIGTERM)
                    time.sleep(0.5)
                except OSError:
                    pass

    def _launch(self, options):
        """True once the window is there."""
        command = [self._browser, *self._page(), f"--user-data-dir={self._profile}", "--no-first-run", *INSIDE, *options]
        quiet = dict(stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, close_fds=True, cwd=os.path.expanduser("~"))
        if not WINDOWS:
            self._program = subprocess.Popen(command + ["--window-size=1280,800"], start_new_session=True, **quiet)
            try:
                self._program.wait(3)
                return False  # gone at once: no screen, or damaged
            except subprocess.TimeoutExpired:
                return True
        x, y, width, height = self._wanted()
        self._job = self._job or _Job()
        self._program = subprocess.Popen(command + [f"--window-position={x},{y}", f"--window-size={width},{height}",
                                                    "--edge-skip-compat-layer-relaunch"], creationflags=0x4, **quiet)  # CREATE_SUSPENDED
        try:
            self._job.adopt(int(self._program._handle))
        except OSError:
            self._program.kill()
            raise
        end, look = time.monotonic() + 20, self._find_apart if self._is_opera else self._find
        self._door_seen = False
        while time.monotonic() < end:
            time.sleep(0.1)
            self._h = look()
            if self._h:
                return True
            if not self._job.pids():
                break
        return False

    def _page(self):
        """What the command line says to open our page."""
        address = self.address()
        if not self._is_opera:
            return [f"--app={address}"]
        for folder in "Sessions", "Sessions_Encrypted":  # Opera would open the windows of the last time again, at dead addresses
            shutil.rmtree(os.path.join(self._profile, "Default", folder), ignore_errors=True)
        if not WINDOWS:
            return [address]
        door = os.path.join(self._profile, "door.html")
        with open(door, "w", encoding="utf-8") as f:
            f.write(DOOR % (SIGN, json.dumps(address), DONE, json.dumps(address)))
        return ["--disable-popup-blocking", pathlib.Path(door).as_uri()]

    def _find_apart(self):
        """Opera: the window that our first page opened, or None for now. The first one goes away."""
        windows = _windows_of(self.pids())
        first = [h for h in windows if SIGN in _title_of(h)]
        self._door_seen = self._door_seen or bool(first)
        # Too early: the first window has no title yet, or has not opened ours. (Without its title again: refused, it shows the studio itself.)
        if not self._door_seen or first and not any(DONE in _title_of(h) for h in first):
            return None
        found = self._find(first + [h for h in windows if _u32.GetWindow(h, 4)])  # GW_OWNER: a bubble of Opera, never ours
        for h in first if found else ():
            _u32.ShowWindow(h, 0)  # SW_HIDE
            _u32.PostMessageW(h, 0x10, 0, 0)  # WM_CLOSE
        return found

    def _stop(self):
        """The browser stops now, whatever it is doing."""
        if self._job:
            self._job.end()
            self._job = None
        elif self._program and not WINDOWS:
            for sign in (signal.SIGTERM, signal.SIGKILL):
                try:
                    os.killpg(self._program.pid, sign)  # its own group: see start_new_session
                    self._program.wait(5)
                except (OSError, subprocess.TimeoutExpired):
                    continue
                break
        self._program = None

    # --- Place and size (Windows)

    def compact(self):
        """A small view in the corner of its screen, always in front, without taking the keyboard."""
        if not self.can_compact:
            return
        with self._busy:
            if not self.is_open():
                return
            if self.mode == "full":
                self.follow()
            if _u32.IsZoomed(self._h) or _u32.IsIconic(self._h):
                _u32.ShowWindow(self._h, 4)  # SW_SHOWNOACTIVATE
                time.sleep(0.15)
            self.mode = "compact"
            self._small = _corner(_screen_of(self._h)[1], (_u32.GetDpiForWindow(self._h) or 96) / 96, self._frame())
            self._put(_IN_FRONT, self._small)
            self._save()

    def expand(self):
        if not self.can_compact:
            return
        with self._busy:
            if not self.is_open():
                return
            self.mode = "full"
            if _u32.IsIconic(self._h):
                _u32.ShowWindow(self._h, 4)
            self._put(_NOT_IN_FRONT, self._wanted())
            if self._maximized:
                _u32.ShowWindow(self._h, 3)
            self._save()

    def follow(self):
        """Remembers where the human puts the window. To be called every second."""
        if not self.can_compact:
            return
        with self._busy:
            if not self._h or not _u32.IsWindow(self._h) or _u32.IsIconic(self._h):
                return
            before = self.mode, self._full, self._small, self._maximized
            maximized, place = bool(_u32.IsZoomed(self._h)), _place_of(self._h)
            if self.mode == "compact" and maximized:  # made big from its title bar
                self.mode = "full"
                _u32.SetWindowPos(self._h, _NOT_IN_FRONT, 0, 0, 0, 0, _WITHOUT_FOCUS | 3)  # without moving it
            if self.mode == "compact":
                self._small = place
            else:
                self._maximized = maximized
                if not maximized:
                    self._full = place
                else:  # maximized on another screen: that is where it will open again
                    everything, free = _screen_of(self._h)
                    if not self._full or not _middle_in(self._full, everything):
                        self._full = _first_place(free)
            if before != (self.mode, self._full, self._small, self._maximized):
                self._save()

    def _save(self):
        try:
            write_json(self._memory, dict(mode=self.mode, full=self._full, compact=self._small, maximized=self._maximized, browser=self._first))
        except OSError:  # a full disk must not close the window
            pass

    def _find(self, except_for=()):
        """Our window: the largest one (browsers sometimes open small ones beside it), or None."""
        found = []
        for h in _windows_of(self.pids()):
            if h in except_for:
                continue
            _, _, width, height = _place_of(h)
            if width > 200 and height > 60 or _u32.IsIconic(h):  # (minimized, it has no size left)
                found.append((width * height, h))
        return max(found)[1] if found else None

    def _wanted(self):
        """The remembered place for this mode if it is still on a screen, else the one of a first time."""
        screens = _screens()
        place = self._small if self.mode == "compact" else self._full
        if place and _visible(place, screens):
            return place
        free = next((s[1] for s in screens if s[2]), (0, 0, 1920, 1040))  # (no screen lit)
        return _corner(free, 1, (0, 32)) if self.mode == "compact" else _first_place(free)

    def _put(self, rank, place):
        for _ in range(2):  # twice: when the screen changes, Windows rescales the window right after the first one
            _u32.SetWindowPos(self._h, rank, *place, _WITHOUT_FOCUS)
            time.sleep(0.05)

    def _frame(self):
        """What the window adds around the page (title bar and borders), in pixels: (width, height)."""
        pages = []

        def note(h, _):
            if _class_of(h) == "Chrome_RenderWidgetHostHWND" and _u32.IsWindowVisible(h):
                pages.append(_place_of(h))
            return True

        _u32.EnumChildWindows(self._h, _ON_WINDOW(note), 0)
        whole = _place_of(self._h)
        if pages:
            page = max(pages, key=lambda p: p[2] * p[3])
            if 0 <= whole[2] - page[2] < 80 and 0 <= whole[3] - page[3] < 160:
                return whole[2] - page[2], whole[3] - page[3]
        scale = _u32.GetDpiForWindow(self._h) / 96
        return round(16 * scale), round(40 * scale)


def _profile_for(browser, profile):
    if not WINDOWS and not MAC:
        # A snap may not read the hidden folders of the home folder: its own folder, then.
        name = "chromium" if "chromium" in os.path.basename(browser) else os.path.basename(browser)
        shared = os.path.expanduser(f"~/snap/{name}/common")
        if os.path.exists(f"/snap/bin/{name}") and (name == "chromium" or browser.startswith("/snap/")):
            profile = os.path.join(shared, "stationside")
    return profile


# Places are [x, y, width, height]; screens and their free parts (left, top, right, bottom); everything in real pixels.


def _corner(free, scale, frame):
    """The place of the small view, at the bottom right of the free part of a screen."""
    width, height, gap = round(COMPACT[0] * scale) + frame[0], round(COMPACT[1] * scale) + frame[1], round(GAP * scale)
    return [max(free[0], free[2] - width - gap), max(free[1], free[3] - height - gap), width, height]


def _first_place(free):
    width, height = free[2] - free[0], free[3] - free[1]
    return [free[0] + width // 10, free[1] + height // 10, width * 8 // 10, height * 8 // 10]


def _visible(place, screens):
    """Enough of it is still on a screen: an unplugged screen must not take the window away."""
    x, y, width, _ = place
    return any(min(x + width, s[2]) - max(x, s[0]) >= 120 and s[1] - 20 <= y <= s[3] - 60 for s, _, _ in screens)


def _middle_in(place, screen):
    x, y = place[0] + place[2] // 2, place[1] + place[3] // 2
    return screen[0] <= x < screen[2] and screen[1] <= y < screen[3]


# --- Windows -----------------------------------------------------------------------------------------------------------

if WINDOWS:
    from ctypes import wintypes

    _u32 = ctypes.WinDLL("user32", use_last_error=True)
    _k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _nt = ctypes.WinDLL("ntdll")
    _IN_FRONT, _NOT_IN_FRONT, _WITHOUT_FOCUS = -1, -2, 0x10  # HWND_TOPMOST, HWND_NOTOPMOST, SWP_NOACTIVATE
    _ON_WINDOW = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    _ON_SCREEN = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HMONITOR, wintypes.HDC, ctypes.c_void_p, wintypes.LPARAM)

    class _MonitorInfo(ctypes.Structure):
        _fields_ = [("size", wintypes.DWORD), ("all", wintypes.RECT), ("free", wintypes.RECT), ("flags", wintypes.DWORD)]

    _u32.EnumWindows.argtypes = [_ON_WINDOW, wintypes.LPARAM]
    _u32.EnumChildWindows.argtypes = [wintypes.HWND, _ON_WINDOW, wintypes.LPARAM]
    _u32.EnumDisplayMonitors.argtypes = [wintypes.HDC, ctypes.c_void_p, _ON_SCREEN, wintypes.LPARAM]
    _u32.GetMonitorInfoW.argtypes = [wintypes.HMONITOR, ctypes.POINTER(_MonitorInfo)]
    _u32.MonitorFromWindow.restype = wintypes.HMONITOR
    _u32.MonitorFromWindow.argtypes = [wintypes.HWND, wintypes.DWORD]
    _u32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    _u32.GetClassNameW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    _u32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    _u32.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
    _u32.SetWindowPos.argtypes = [wintypes.HWND, ctypes.c_void_p] + [ctypes.c_int] * 4 + [wintypes.UINT]
    _u32.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
    _u32.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    _u32.GetWindow.restype = wintypes.HWND
    _u32.GetWindow.argtypes = [wintypes.HWND, wintypes.UINT]
    for _f in (_u32.IsWindow, _u32.IsWindowVisible, _u32.IsIconic, _u32.IsZoomed, _u32.GetDpiForWindow, _u32.SetForegroundWindow):
        _f.argtypes = [wintypes.HWND]
    _k32.CreateJobObjectW.restype = wintypes.HANDLE
    _k32.CreateJobObjectW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
    _k32.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    _k32.QueryInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD, ctypes.c_void_p]
    _k32.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    _k32.TerminateJobObject.argtypes = [wintypes.HANDLE, wintypes.UINT]
    _k32.CloseHandle.argtypes = [wintypes.HANDLE]
    _nt.NtResumeProcess.argtypes = [wintypes.HANDLE]

    class _Job:
        """A Windows job that takes the whole browser with it: even if this program is killed, nothing stays behind."""

        class _Limits(ctypes.Structure):  # JOBOBJECT_EXTENDED_LIMIT_INFORMATION
            _fields_ = [("times", ctypes.c_int64 * 2), ("flags", wintypes.DWORD), ("sizes", ctypes.c_size_t * 2), ("active", wintypes.DWORD),
                        ("affinity", ctypes.c_size_t), ("classes", wintypes.DWORD * 2), ("io", ctypes.c_uint64 * 6), ("memory", ctypes.c_size_t * 4)]

        class _List(ctypes.Structure):  # JOBOBJECT_BASIC_PROCESS_ID_LIST
            _fields_ = [("assigned", wintypes.DWORD), ("listed", wintypes.DWORD), ("pids", ctypes.c_size_t * 256)]

        def __init__(self):
            self._job, limits = _k32.CreateJobObjectW(None, None), self._Limits(flags=0x2000)  # KILL_ON_JOB_CLOSE
            if not self._job or not _k32.SetInformationJobObject(self._job, 9, ctypes.byref(limits), ctypes.sizeof(limits)):
                raise ctypes.WinError(ctypes.get_last_error())

        def adopt(self, process):
            """Takes a program started suspended, then lets it run."""
            if not _k32.AssignProcessToJobObject(self._job, process):
                raise ctypes.WinError(ctypes.get_last_error())
            _nt.NtResumeProcess(process)

        def pids(self):
            found = self._List()
            _k32.QueryInformationJobObject(self._job, 3, ctypes.byref(found), ctypes.sizeof(found), None)
            return list(found.pids[:found.listed])

        def wait(self, seconds):
            end = time.monotonic() + seconds
            while self.pids() and time.monotonic() < end:
                time.sleep(0.1)

        def end(self):
            _k32.TerminateJobObject(self._job, 0)
            self.wait(5)
            _k32.CloseHandle(self._job)

    def _true_pixels():
        """Real pixels, even on screens with different scales."""
        try:
            _u32.SetProcessDpiAwarenessContext.argtypes = [ctypes.c_void_p]
            _u32.SetProcessDpiAwarenessContext(-4)  # per monitor, version 2
        except (AttributeError, OSError):
            pass

    def _rect(r):
        return r.left, r.top, r.right, r.bottom

    def _screens():
        """[(whole screen, its free part, it is the main one)]"""
        found = []

        def note(monitor, *_):
            i = _MonitorInfo(size=ctypes.sizeof(_MonitorInfo))
            if _u32.GetMonitorInfoW(monitor, ctypes.byref(i)):
                found.append((_rect(i.all), _rect(i.free), bool(i.flags & 1)))
            return True

        _u32.EnumDisplayMonitors(None, None, _ON_SCREEN(note), 0)
        return found

    def _screen_of(h):
        """(whole screen, its free part) where this window is."""
        i = _MonitorInfo(size=ctypes.sizeof(_MonitorInfo))
        if _u32.GetMonitorInfoW(_u32.MonitorFromWindow(h, 2), ctypes.byref(i)):  # 2: the nearest
            return _rect(i.all), _rect(i.free)
        return (0, 0, 1920, 1080), (0, 0, 1920, 1040)

    def _place_of(h):
        r = wintypes.RECT()
        _u32.GetWindowRect(h, ctypes.byref(r))
        return [r.left, r.top, r.right - r.left, r.bottom - r.top]

    def _class_of(h):
        name = ctypes.create_unicode_buffer(80)
        _u32.GetClassNameW(h, name, 80)
        return name.value

    def _title_of(h):
        title = ctypes.create_unicode_buffer(200)
        _u32.GetWindowTextW(h, title, 200)
        return title.value

    def _windows_of(pids):
        """The browser windows of these programs."""
        found = []

        def note(h, _):
            pid = wintypes.DWORD()
            _u32.GetWindowThreadProcessId(h, ctypes.byref(pid))
            if pid.value in pids and _u32.IsWindowVisible(h) and _class_of(h) == "Chrome_WidgetWin_1":
                found.append(h)
            return True

        _u32.EnumWindows(_ON_WINDOW(note), 0)
        return found
