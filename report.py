#!/usr/bin/env python3
"""Tells the studio what a session is doing. Works from any AI, agent or script; nothing to install.

  python report.py --id my-agent --name "My agent" --activity "Writes the login page"
  python report.py --id my-agent --task t1 --title "Test suite" --progress 3/8 --end 16:30
  python report.py --id my-agent --task t1 --done "212 tests passed"        (or --failed "why")
  python report.py --id my-agent --ask "Keep the old address working?"      (--answered, once it is)
  python report.py --id my-agent --helper reviewer="Reads the code"         (--helper-done reviewer)
  python report.py --id my-agent --to other-agent --say "The API is ready"  (--to "*": everybody)
  python report.py --id my-agent --state idle | --close
  python report.py --json '{"id": "my-agent", "state": "working"}'          (- reads standard input: safer in PowerShell)

What you do not give keeps its value. The id can also come from the variable STATIONSIDE_ID
(inside Claude Code, it is the session itself: only its long tasks are worth reporting). Fields: docs/PROTOCOL.md.
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engine import config, reports  # noqa: E402


def build(o):
    d = json.loads(sys.stdin.read() if o.json == '-' else o.json) if o.json else {}
    if not isinstance(d, dict):
        raise ValueError('a report is a JSON object')
    if o.id or 'id' not in d:
        d['id'] = o.id or os.environ.get('STATIONSIDE_ID') or os.environ.get('CLAUDE_CODE_SESSION_ID') or ''
        if d['id'] and d['id'] == os.environ.get('CLAUDE_CODE_SESSION_ID'):
            d['within'] = 'claude_code'  # its room comes from there: these are only its tasks
    for k in ('name', 'state', 'activity', 'kind', 'pid'):
        if getattr(o, k) is not None:
            d[k] = getattr(o, k)
    if o.ask is not None or o.answered:
        d['question'] = o.ask or ''
    if o.close:
        d['state'] = 'closed'
    task = {k: v for k, v in dict(title=o.title, progress=o.progress, detail=o.detail, end=o.end).items() if v is not None}
    if o.done is not None or o.failed is not None:
        task.update(state='done' if o.done is not None else 'failed', result=o.done if o.done is not None else o.failed)
    if o.task:
        task.setdefault('state', 'running')
        d['tasks'] = [dict(task, id=o.task)]
    elif task:
        raise ValueError('--title, --progress, --detail, --end, --done and --failed need --task')
    helpers = [dict(id=n, name=n, activity=a) for n, _, a in (h.partition('=') for h in o.helper or [])] + [dict(id=n, remove=True) for n in o.helper_done or []]
    if helpers:
        d['agents'] = helpers
    if o.say is not None:
        if not o.to:
            raise ValueError('--say needs --to')
        d['messages'] = [dict(to=t, text=o.say) for t in o.to]
    return d


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('id', 'name', 'activity', 'task', 'title', 'progress', 'detail', 'end', 'done', 'failed', 'say', 'json'):
        p.add_argument('--' + name)
    p.add_argument('--state', choices=reports.STATES)
    p.add_argument('--ask', nargs='?', const='')
    p.add_argument('--answered', action='store_true')
    p.add_argument('--kind', nargs='?', const='', choices=('', *reports.KINDS))
    p.add_argument('--pid', type=int)
    p.add_argument('--helper', action='append', metavar='NAME=ACTIVITY')
    p.add_argument('--helper-done', action='append', metavar='NAME')
    p.add_argument('--to', action='append')
    p.add_argument('--close', action='store_true')
    o = p.parse_args()
    try:
        reports.update(config.home(config.load()), build(o))
    except (ValueError, OSError) as e:
        print(f'report.py: {e}', file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
