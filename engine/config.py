"""Settings and files. settings.json (next to studio.py) overrides settings.example.json; every key is explained in docs/SETTINGS.md."""
import json
import os
import re
import time

from .texts import t

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIMITS = {'yellow_alert': (5, 100), 'red_alert': (5, 100), 'max_rooms': (1, 12), 'sleep_after_hours': (1, 720), 'archive_days': (1, 90),
          'night_after_minutes': (1, 1440), 'away_after_minutes': (1, 1440), 'port': (0, 65535)}
BROWSERS = {'edge': 'Microsoft Edge', 'chrome': 'Google Chrome', 'brave': 'Brave', 'chromium': 'Chromium', 'vivaldi': 'Vivaldi',
            'opera': 'Opera', 'opera-gx': 'Opera GX'}  # those that can open a bare window


def read_json(path, default=None):
    """The object in a file, or the default when it is absent or broken."""
    for _ in range(5):
        try:
            with open(path, encoding='utf-8-sig') as f:
                d = json.load(f)
            return d if isinstance(d, dict) else default
        except (FileNotFoundError, ValueError, RecursionError):
            return default
        except OSError:  # being replaced at this very moment
            time.sleep(0.02)
    return default


def write_json(path, d):
    """All at once: nobody ever reads half a file."""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    temporary = f'{path}.{os.getpid()}.tmp'
    with open(temporary, 'w', encoding='utf-8', errors='replace') as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    for attempt in range(10):
        try:
            return os.replace(temporary, path)
        except PermissionError:  # Windows: somebody is reading it
            if attempt == 9:
                os.remove(temporary)
                raise
            time.sleep(0.03)


def path_of_settings():
    return os.environ.get('STATIONSIDE_SETTINGS') or os.path.join(ROOT, 'settings.json')


def load(path=None):
    """The settings, checked: a wrong value gives way to the default one and is told in `problems`."""
    default = read_json(os.path.join(ROOT, 'settings.example.json'), {})
    path = path or path_of_settings()
    mine = read_json(path)
    problems = []
    if mine is None:
        if os.path.exists(path):
            problems.append(t('The file settings.json cannot be read: is a comma or a quote missing?'))
        mine = {}
    s = dict(default)
    for k, v in mine.items():
        if k not in default:
            problems.append(t('Unknown setting in settings.json: {0}', k))
        elif isinstance(default[k], bool) and not isinstance(v, bool) or isinstance(default[k], str) and not isinstance(v, str) \
                or isinstance(default[k], (dict, list)) and not isinstance(v, type(default[k])) \
                or k in LIMITS and (isinstance(v, bool) or not isinstance(v, (int, float)) or not LIMITS[k][0] <= v <= LIMITS[k][1]):
            problems.append(t('Wrong value for the setting {0}', k))
        else:
            s[k] = {**default[k], **v} if isinstance(v, dict) else v
    for k, good in (('sound', _sound), ('sources', _switches), ('engine_room', _switches), ('window', ('app', 'browser', 'none').__contains__),
                    ('browser', ('auto', *BROWSERS).__contains__), ('computers', good_computers)):
        if not good(s[k]):
            problems.append(t('Wrong value for the setting {0}', k))
            s[k] = default[k]
    if s['red_alert'] < s['yellow_alert']:
        s['red_alert'] = s['yellow_alert']
    s['problems'] = problems
    return s


def home(settings=None):
    """Where reports and memory live."""
    d = os.environ.get('STATIONSIDE_HOME') or (settings or {}).get('home') or os.path.join('~', '.stationside')
    return os.path.abspath(os.path.expanduser(d))


FROM_THE_PAGE = ('language', 'browser', 'title', 'badge', 'yellow_alert', 'red_alert', 'max_rooms', 'sleep_after_hours', 'archive_days', 'night_after_minutes',
                 'away_after_minutes', 'sources', 'sound', 'engine_room', 'reserve_computer', 'use_computers')  # never `computers`: programs run there


def change(settings, values, path=None, by_hand=False):
    """Changes made in the window: checked, saved in settings.json (whose other keys stay as they are), then used at once (`browser`: at the next opening). by_hand: by remote.py, from a terminal."""
    path = path or path_of_settings()
    if not isinstance(values, dict) or not values or any(k not in FROM_THE_PAGE for k in values if not (by_hand and k == 'computers')):
        raise ValueError(t('Unknown setting in settings.json: {0}', next(iter(values), '') if isinstance(values, dict) else ''))
    before = read_json(path)
    if before is None and os.path.exists(path):
        raise ValueError(t('The file settings.json cannot be read, correct it first'))
    before = before or {}
    after = {**before, **{k: {**(before.get(k) if isinstance(before.get(k), dict) else {}), **v} if isinstance(v, dict) else v for k, v in values.items()}}
    if ('red_alert' in values) != ('yellow_alert' in values):  # red never below yellow: the one that was moved takes the other along
        low, high = after.get('yellow_alert', settings['yellow_alert']), after.get('red_alert', settings['red_alert'])
        if isinstance(low, (int, float)) and isinstance(high, (int, float)) and high < low:
            after.update(yellow_alert=high) if 'red_alert' in values else after.update(red_alert=low)
    trial = path + '.new'
    try:
        write_json(trial, after)
        checked = load(trial)
    finally:
        if os.path.exists(trial):
            os.remove(trial)
    wrong = next((p for k in values for p in [t('Wrong value for the setting {0}', k)] if p in checked['problems']), None)
    if wrong:
        raise ValueError(wrong)
    write_json(path, after)
    settings.update(checked)  # always the same keys: another thread may be going through them


def _switches(s):
    return all(isinstance(v, bool) for v in s.values())


NAME = re.compile(r'[^\W_][\w .-]{0,29}')
TARGET = re.compile(r'[A-Za-z0-9_][\w.@:%-]{0,199}')  # user@host, or a name of ~/.ssh/config; never an option
PYTHON = re.compile(r'[A-Za-z0-9_/~][\w.:/\\~-]{0,199}')


def good_computers(v):
    """The other computers: [{name, ssh, python, cores}]."""
    names = set()
    for c in v:
        if not isinstance(c, dict) or set(c) - {'name', 'ssh', 'python', 'cores'} or not all(isinstance(c.get(k, ''), str) for k in ('name', 'ssh', 'python')):
            return False
        cores, name = c.get('cores', 0), c.get('name', '').lower()
        if not NAME.fullmatch(name) or name in names or not TARGET.fullmatch(c.get('ssh', '')) or c.get('python') and not PYTHON.fullmatch(c['python']) \
                or isinstance(cores, bool) or not isinstance(cores, int) or not 0 <= cores <= 4096:
            return False
        names.add(name)
    return True


def _sound(s):
    v = s.get('volume')
    return isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v <= 1 and all(isinstance(x, bool) for k, x in s.items() if k != 'volume')
