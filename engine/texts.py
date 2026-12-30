"""Texts made by the engine. English in the code; engine/lang/<code>.json gives the translations: {"Writes code": "Écrit le code"}.
Values are {0}, {1}…: t("{0} of {1}", 3, 8). A missing text stays in English."""
import json
import locale
import os

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lang')
_words = {}
code = 'en'


def available():
    return ['en'] + sorted(f[:-5] for f in os.listdir(HERE) if f.endswith('.json'))


def system_language():
    if os.name == 'nt':
        import ctypes
        name = locale.windows_locale.get(ctypes.windll.kernel32.GetUserDefaultUILanguage(), '')
    else:
        name = os.environ.get('LC_ALL') or os.environ.get('LC_MESSAGES') or os.environ.get('LANG') or ''
    return name[:2].lower()


def use(language):
    """'auto' follows the computer. Anything unknown gives English."""
    global code, _words
    wanted = system_language() if language in ('auto', '', None) else str(language).lower()
    code, _words = 'en', {}
    wanted = next((c for c in available() if c.lower() == wanted), 'en')
    if wanted != 'en':
        with open(os.path.join(HERE, wanted + '.json'), encoding='utf-8') as f:
            _words, code = json.load(f), wanted
    return code


def t(text, *values):
    s = _words.get(text, text)
    for i, v in enumerate(values):
        s = s.replace('{%d}' % i, str(v))
    return s


def duration(seconds):
    """How long ago, in a few characters: "12 min", "2 h 10", "3 days"."""
    m = max(0, int(seconds // 60))
    if m < 1:
        return t('a moment')
    if m < 60:
        return t('{0} min', m)
    if m < 48 * 60:
        return t('{0} h {1}', m // 60, '%02d' % (m % 60)) if m % 60 else t('{0} h', m // 60)
    return t('{0} days', m // 1440)
