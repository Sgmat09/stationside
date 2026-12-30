"""The small web server of the page, on 127.0.0.1 only. Its address holds a random key: another site or another user cannot guess it."""
import hmac
import http.server
import json
import os
import re
import secrets
import socket
import subprocess
import sys
import threading
import zlib

from . import config, reports, texts
from .reserve import Reserve

WEB = os.path.join(config.ROOT, 'web')
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
         '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav'}
RULES = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; media-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; " \
        "frame-src 'self'; frame-ancestors 'self'"  # the frame: the demonstration of the guide of the animations


class Page:
    """The files of web/. Their version changes with them: the page then reloads itself, which makes changes visible at once."""

    @staticmethod
    def version():
        dates = []
        for d, _, files in os.walk(WEB):
            for f in files:
                try:
                    dates.append(f'{f}{os.stat(os.path.join(d, f)).st_mtime_ns}')
                except OSError:
                    pass
        return '%08x-%s' % (zlib.crc32(' '.join(sorted(dates)).encode()), texts.code)

    @staticmethod
    def read(name):
        if name == 'words.js':
            words = config.read_json(os.path.join(WEB, 'lang', texts.code + '.json'), {}) if texts.code != 'en' else {}
            return f'LANG.code = {json.dumps(texts.code)}; LANG.words = {json.dumps(words, ensure_ascii=False)};'.encode()
        path = os.path.realpath(os.path.join(WEB, *name.split('/')))
        if not path.startswith(os.path.realpath(WEB) + os.sep) or os.path.splitext(path)[1] not in TYPES:
            return None
        try:
            with open(path, 'rb') as f:
                return f.read()
        except OSError:
            return None


class Request(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    server_version, sys_version, timeout = 'Stationside', '', 60
    left = 0  # what remains to be read of the body

    def log_message(self, *_):
        pass

    def drain(self):
        """A refusal is lost when the connection closes on a body that was not read."""
        self.left, left = 0, min(self.left, 2 * reports.SIZE_MAX)
        self.connection.settimeout(2)
        try:
            while left > 0:
                piece = self.rfile.read(min(left, 65536))
                left = left - len(piece) if piece else 0
        except OSError:
            pass

    def answer(self, code, body=b'', kind='text/plain; charset=utf-8', rules="default-src 'none'"):
        if self.left:
            self.drain()
        self.send_response(code)
        for name, value in (('Content-Type', kind), ('Content-Length', str(len(body))), ('Cache-Control', 'no-store'), ('Content-Security-Policy', rules),
                            ('X-Content-Type-Options', 'nosniff'), ('Referrer-Policy', 'no-referrer'), ('Cross-Origin-Resource-Policy', 'same-origin')):
            self.send_header(name, value)
        if code >= 400:
            self.send_header('Connection', 'close')
            self.close_connection = True
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def json(self, d, code=200):
        self.answer(code, json.dumps(d, ensure_ascii=False).encode('utf-8', 'replace'), TYPES['.json'])

    def asked(self):
        """What is asked, once sure that it comes from here; otherwise None, already answered."""
        s = self.server
        if self.headers.get_all('Host') != [s.host]:  # a foreign site pointing at 127.0.0.1 keeps its own name here
            return self.answer(403)
        once = re.fullmatch(r'/open/([^/?#]+)', self.path)
        if once:
            return self.go(s.once.pop(once.group(1), None))
        m = re.fullmatch(r'/([^/?#]+)/([^?#]*)(?:\?.*)?', self.path)
        if not m or not hmac.compare_digest(m.group(1).encode('utf-8', 'replace'), s.key.encode()):
            return self.answer(404)
        return m.group(2)

    def go(self, address):
        if not address:
            return self.answer(404)
        self.send_response(302)
        for name, value in (('Location', address), ('Content-Length', '0'), ('Cache-Control', 'no-store'), ('Referrer-Policy', 'no-referrer')):
            self.send_header(name, value)
        self.end_headers()

    def do_GET(self):
        what = self.asked()
        if what is None:
            return
        if what == 'state':
            state = self.server.state()
            return self.json(state) if state else self.answer(503)
        name = what or 'index.html'
        body = Page.read(name)
        if body is None:
            return self.answer(404)
        self.answer(200, body, TYPES[os.path.splitext(name)[1]], RULES if name.endswith('.html') else "default-src 'none'")

    def do_POST(self):
        size = self.headers.get('Content-Length') or ''
        self.left = int(size) if size.isascii() and size.isdigit() else 0
        what = self.asked()
        if what is None:
            return
        if self.headers.get('Origin', 'http://' + self.server.host) != 'http://' + self.server.host or self.headers.get('Sec-Fetch-Site', 'same-origin') != 'same-origin':
            return self.answer(403)
        if what not in ('action', 'report'):
            return self.answer(404)
        if self.left > (reports.SIZE_MAX if what == 'report' else 10_000):
            return self.json(dict(ok=False, error='the report is too long' if what == 'report' else 'too long'), 400)
        try:
            size, self.left = self.left, 0
            d = json.loads(self.rfile.read(size))
        except (ValueError, RecursionError):
            d = None
        r = dict(ok=False, error='not a JSON object') if not isinstance(d, dict) else self.server.report(d) if what == 'report' else self.server.act(d)
        self.json(r, 200 if r['ok'] or what == 'action' else 400)


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 64  # a page asks for all its files at once
    allow_reuse_address = os.name != 'nt'  # on Windows, another program could take the same address

    def __init__(self, loop, home, port=0):
        super().__init__(('127.0.0.1', port), Request)
        self.loop, self.home, self.window = loop, home, None
        self.key = secrets.token_urlsafe(24)
        self.host = f'127.0.0.1:{self.server_port}'
        self.address = f'http://{self.host}/{self.key}/'
        self.one, self.once = threading.Lock(), {}

    def once_only(self, end=''):
        """An address that opens the page a single time: a command line can be read by the other users of the computer."""
        token = secrets.token_urlsafe(24)
        self.once[token] = self.address + end
        return f'http://{self.host}/open/{token}'

    def server_bind(self):
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        elif self.allow_reuse_address:  # the same port when reopened soon after
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.socket.bind(self.server_address)
        self.server_address = self.socket.getsockname()
        self.server_name, self.server_port = self.server_address[:2]

    def handle_error(self, *_):
        pass  # a page closing in the middle of an answer

    def state(self):
        s, w = self.loop.get(), self.window
        # The settings of this instant: the last reading may be older than a change just made.
        return s and dict(s, settings=self.loop.engine.public_settings(), version=Page.version(), mode=w.mode if w else 'full', can_compact=bool(w and w.can_compact))

    def report(self, d):
        try:
            reports.update(self.home, d)
            return dict(ok=True, error='')
        except (ValueError, OSError) as e:
            return dict(ok=False, error=str(e))

    def act(self, d):
        """An action of the human in the page."""
        try:
            with self.one:
                if not self.do(d):
                    return dict(ok=False, error=texts.t('Unknown action'))
            return dict(ok=True, error='')
        except ValueError as e:
            return dict(ok=False, error=str(e))
        except Exception as e:
            if os.environ.get('STATIONSIDE_DEBUG'):
                raise
            return dict(ok=False, error=texts.t('That did not work: {0}', type(e).__name__))

    def do(self, d):
        what, engine = d.get('do'), self.loop.engine
        number = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
        if what in ('compact', 'expand', 'show'):
            if not self.window or what != 'show' and not self.window.can_compact:
                raise ValueError(texts.t('Not possible in an ordinary browser'))
            getattr(self.window, what)()
            return True
        if what == 'folder':
            open_folder(self.home)
            return True
        with self.loop.work:
            if what == 'settings':
                self.change(d.get('values'))
            elif what == 'seen':
                if not isinstance(d.get('notes'), dict) or not d['notes'] or not all(map(number, d['notes'].values())):
                    raise ValueError(texts.t('Unknown note'))
                engine.forget_notes(d['notes'])
            elif what in ('reserve', 'release', 'schedule', 'unschedule'):
                r = engine.reserve
                if not r.available:
                    raise ValueError(texts.t('Turn this on in the options first'))
                if what == 'reserve':
                    s = d.get('seconds')
                    if s is not None and not (number(s) and 60 <= s <= 7 * 86400):
                        raise ValueError(texts.t('Wrong duration'))
                    r.reserve(s)
                elif what == 'release':
                    r.release()
                elif what == 'schedule':
                    days = d.get('days') or []
                    if not isinstance(d.get('from'), str) or not isinstance(d.get('to'), str) or not isinstance(days, list) or not all(type(j) is int and 0 <= j <= 6 for j in days):
                        raise ValueError(texts.t('Wrong time'))
                    r.schedule(d['from'], d['to'], days)
                else:
                    r.unschedule(d.get('id'))
            else:
                return False
        self.loop.refresh()
        return True

    def change(self, values):
        engine = self.loop.engine
        config.change(engine.settings, values)
        texts.use(engine.settings['language'])
        if 'sources' in values:
            engine.load_sources()
        if 'reserve_computer' in values:
            engine.reserve.close()
            engine.reserve = Reserve(self.home, bool(engine.settings['reserve_computer']))


def open_folder(path):
    if os.name == 'nt':
        os.startfile(path)
    else:
        subprocess.Popen(['open' if sys.platform == 'darwin' else 'xdg-open', path], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
