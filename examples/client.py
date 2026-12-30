"""Report to the studio from Python, in fifteen lines. Copy it anywhere.   python client.py   shows a first room."""
import json
import os
import tempfile


def report(id, **fields):
    home = os.path.expanduser(os.environ.get('STATIONSIDE_HOME') or '~/.stationside')
    folder = os.path.join(home, 'reports')
    os.makedirs(folder, exist_ok=True)
    handle, temporary = tempfile.mkstemp(dir=folder, suffix='.tmp')
    with os.fdopen(handle, 'w', encoding='utf-8') as f:
        json.dump(fields, f, ensure_ascii=False)
    os.replace(temporary, os.path.join(folder, id + '.json'))


if __name__ == '__main__':
    report('example-python', name='Example in Python', activity='Counts', tasks=[dict(id='t1', title='Count to eight', progress='3/8')])
