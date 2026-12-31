"""Runs a command and shows its progress in the studio. The output goes through unchanged; "3/8" or "40%" at the end of a line is the progress.

  python follow.py --id nightly --title "Nightly tests" [--name "…"] [--kind tests] -- pytest -q

With the id of a session that is already there, the command is shown in its room."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from engine import config, reports  # noqa: E402


def main():
    if '--' not in sys.argv:
        sys.exit(__doc__)
    k = sys.argv.index('--')
    given, command = sys.argv[1:k], sys.argv[k + 1:]
    o = dict(zip([a.lstrip('-') for a in given[::2]], given[1::2]))
    if not command or set(o) - {'id', 'title', 'name', 'kind'}:
        sys.exit(__doc__)
    title = o.get('title', ' '.join(command)[:80])
    sys.exit(reports.Teller(config.home(config.load()), o.get('id', 'follow'), title, name=o.get('name'), kind=o.get('kind')).run(command))


if __name__ == '__main__':
    main()
