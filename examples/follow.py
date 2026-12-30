"""Runs a command and shows its progress in the studio. The output goes through unchanged; "3/8" or "40%" at the end of a line is the progress.

  python follow.py --id nightly --title "Nightly tests" [--name "…"] [--kind tests] -- pytest -q

With the id of a session that is already there, the command is shown in its room."""
import os
import re
import shutil
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from engine import config, processes, reports  # noqa: E402

PROGRESS = re.compile(r'(\d+)\s*/\s*(\d+)|(\d+(?:\.\d+)?)\s*%')


def main():
    if '--' not in sys.argv:
        sys.exit(__doc__)
    k = sys.argv.index('--')
    given, command = sys.argv[1:k], sys.argv[k + 1:]
    o = dict(zip([a.lstrip('-') for a in given[::2]], given[1::2]))
    if not command or set(o) - {'id', 'title', 'name', 'kind'}:
        sys.exit(__doc__)
    home, i, title = config.home(config.load()), o.get('id', 'follow'), o.get('title', ' '.join(command)[:80])

    there = config.read_json(reports.path_of(home, i), {}) if reports.ID.fullmatch(i) else {}
    joined = bool(there) and there.get('state') != 'closed'  # the room of someone else: its name and its program stay
    mine = not (joined and there.get('pid') and processes.alive(there['pid']))

    def tell(**task):
        over = task['state'] != 'running'
        d = dict(id=i, tasks=[dict(task, id='command', title=title)])
        if o.get('name') or not joined:
            d['name'] = o.get('name', title)
        if o.get('kind') and not over:
            d['kind'] = o['kind']
        if mine:
            d['pid'] = None if joined and over else os.getpid()
        try:
            reports.update(home, d)
        except (OSError, ValueError):
            pass  # following must never stop the work

    tell(state='running', progress=None)
    try:
        program = subprocess.Popen([shutil.which(command[0]) or command[0], *command[1:]], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, bufsize=0)
    except OSError as e:
        tell(state='failed', result=f'Could not start: {e}')
        print(e, file=sys.stderr)
        sys.exit(127)
    last, said = '', 0
    for raw in program.stdout:
        sys.stdout.buffer.write(raw)
        sys.stdout.buffer.flush()
        line = raw.decode('utf-8', 'replace').strip()
        if not line:
            continue
        last, found = line, None
        for found in PROGRESS.finditer(line):
            pass
        if time.time() - said > 2:
            said, task = time.time(), dict(state='running', detail=line[:200])
            if found and (found[3] and float(found[3]) <= 100 or found[2] and 0 < int(found[2]) >= int(found[1])):
                task['progress'] = found[0].replace(' ', '')
            tell(**task)
    code = program.wait()
    tell(state='failed' if code else 'done', result=last[:200] or f'exit code {code}')
    sys.exit(code)


if __name__ == '__main__':
    main()
