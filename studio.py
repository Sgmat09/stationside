#!/usr/bin/env python3
"""Opens the studio: a small space station where each room is an AI session at work.

  python studio.py              opens the window (closing it stops everything)
  python studio.py --demo       the same page with made-up sessions
  python studio.py --serve      no window: prints the address, stops with Ctrl+C
  python studio.py --state      prints what the page would show, as JSON
  python studio.py --home=DIR   other folder for reports and memory (default ~/.stationside)

Python 3.9 or later, nothing to install. Settings: settings.json (docs/SETTINGS.md). To connect an AI or change anything: AGENTS.md."""
import http.client
import json
import os
import signal
import sys
import threading
import time
import traceback
import urllib.request

if sys.version_info < (3, 9):
    sys.exit('Python 3.9 or later is needed.')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engine import config, texts  # noqa: E402

ALONE = 180  # without a window of our own: seconds without any page before stopping


def address_file(home):
    return os.path.join(home, 'address.txt')


def already_open(home):
    """The address of a studio already running on the same folder, brought to the front."""
    try:
        with open(address_file(home), encoding='utf-8') as f:
            address = f.read().strip()
        if not address.startswith('http://127.0.0.1:'):
            return None
        request = urllib.request.Request(address + 'action', b'{"do": "show"}', {'Content-Type': 'application/json'})
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=3) as r:
            return address if 'ok' in json.loads(r.read()) else None
    except (OSError, ValueError, http.client.HTTPException):
        return None


def only_one(home):
    """A file held locked while this studio runs; None when another one holds it. The system lets go of it whatever happens to us."""
    f = open(os.path.join(home, 'lock'), 'a')
    try:
        if os.name == 'nt':
            import msvcrt
            msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return f
    except OSError:
        f.close()


def serve(loop, home, port):
    from engine.server import Server
    last = (config.read_json(os.path.join(home, 'server.json'), {}) or {}).get('port')
    for p in ([port] if port else []) + ([last] if isinstance(last, int) else []) + [0]:  # the same port as last time: the browser keeps what it remembers
        try:
            server = Server(loop, home, p)
            if port and p != port:
                print(f'Port {port} is taken: another one is used this time.')
            return server
        except (OSError, OverflowError):
            continue
    sys.exit('No free port on 127.0.0.1.')


def main():
    if '--help' in sys.argv or '-h' in sys.argv:
        print(__doc__)
        return
    options = dict(a[2:].partition('=')[::2] for a in sys.argv[1:] if a.startswith('--'))
    unknown = [o for o in options if o not in ('demo', 'serve', 'state', 'home')]
    if unknown:
        sys.exit(f'Unknown option: --{unknown[0]}   (python studio.py --help)')
    if options.get('home'):
        os.environ['STATIONSIDE_HOME'] = os.path.abspath(options['home'])
    settings = config.load()
    home = config.home(settings)
    os.makedirs(home, exist_ok=True)
    if os.name != 'nt':
        os.chmod(home, 0o700)  # reports and address: for this user only
    texts.use(settings['language'])
    settings = config.load()  # its remarks, in the right language
    from engine.state import Engine, Loop
    if 'state' in options:
        engine = Engine(settings, home, keep=False)
        engine.read()
        time.sleep(2)
        if hasattr(sys.stdout, 'reconfigure'):
            sys.stdout.reconfigure(encoding='utf-8')
        print(json.dumps(engine.read(), ensure_ascii=False, indent=1))
        return
    demo = '?demo=1' if 'demo' in options else ''
    alone = only_one(home)
    for _ in range(20):  # another one may be opening at this very moment
        running = None if alone else already_open(home)
        if alone or running:
            break
        time.sleep(0.5)
        alone = only_one(home)
    if not alone:
        print(f'Already open: {running + demo if running else "(it does not answer)"}')
        return
    from engine.window import Window
    loop = Loop(Engine(settings, home))
    server = serve(loop, home, int(settings['port']))
    config.write_json(os.path.join(home, 'server.json'), dict(port=server.server_port))
    with open(address_file(home), 'w', encoding='utf-8') as f:
        f.write(server.address + '\n')
    threading.Thread(target=server.serve_forever, daemon=True).start()
    loop.start()
    signal.signal(signal.SIGTERM, signal.default_int_handler)  # asked to stop: everything is closed as with Ctrl+C
    window = None
    try:
        if 'serve' in options or settings['window'] == 'none':
            print(f'Studio: {server.address}{demo}\nCtrl+C to stop.', flush=True)
            while True:
                time.sleep(3600)
        window = Window(lambda: server.once_only(demo), home, settings)
        server.window = loop.engine.window = window
        window.open()
        print(f'Studio open: {server.address}\nClose its window to stop, or press Ctrl+C.', flush=True)
        while True:
            time.sleep(1)
            window.follow()
            if not window.is_open() or not window.tracked and time.time() - loop.asked > ALONE:
                break
    except KeyboardInterrupt:
        pass
    finally:
        if window:
            window.close()
        server.shutdown()
        loop.finish()
        try:
            os.remove(address_file(home))
        except OSError:
            pass


if __name__ == '__main__':
    try:
        main()
    except Exception:
        d = config.home()
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, 'error.txt'), 'w', encoding='utf-8') as f:
            f.write(traceback.format_exc())
        raise
