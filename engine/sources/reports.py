"""Source: the reports written in <home>/reports by any AI, agent or script."""
import os

from .. import processes, reports
from ..config import read_json

SILENT = 600        # not rewritten for ten minutes: idle, unless its program lives
FORGET = 7 * 86400  # then the room disappears
CLOSED = 86400      # a closed report is deleted after a day


class Source:
    name = 'reports'

    def __init__(self, settings, home):
        self.folder, self.settings = reports.folder(home), settings
        self.problem = ''  # files that cannot be read, told in the window
        self.seen = {}  # file → (date, size, report)

    def read(self, now):
        try:
            files = [e for e in os.scandir(self.folder) if e.name.endswith('.json') and reports.ID.fullmatch(e.name[:-5])]
        except FileNotFoundError:
            return []
        sessions, seen, broken = [], {}, []
        for e in files:
            try:
                s = os.stat(e.path)
            except OSError:
                continue
            before = self.seen.get(e.path)
            if before and before[:2] == (s.st_mtime_ns, s.st_size):
                seen[e.path] = before
            else:
                d = read_json(e.path) if s.st_size <= reports.SIZE_MAX else None
                r = reports.clean(e.name[:-5], d, s.st_mtime) if d is not None else before and before[2]  # broken: the last good one
                seen[e.path] = (s.st_mtime_ns if d is not None else 0, s.st_size, r)
                if d is None:
                    broken.append(e.name)
            r = seen[e.path][2]
            age = now - s.st_mtime
            if not r:
                continue
            if r['state'] == 'closed':
                if age > CLOSED:
                    try:
                        os.remove(e.path)
                    except OSError:
                        pass
                sessions += self.last_words(r)
                continue
            if age > FORGET:
                continue
            alive = processes.same(r['pid'], s.st_mtime) if r['pid'] else None
            if alive is False:
                sessions += self.last_words(r)
                continue
            silent = age > SILENT and not alive and r['state'] in ('working', 'running')
            if r['state'] == 'waiting' and not alive and age > self.settings['sleep_after_hours'] * 3600:
                r = dict(r, state='idle', question='')  # nobody to answer to any more
            sessions.append(dict(r, state='idle' if silent else r['state'], silent=silent, since=s.st_mtime))
        self.seen, self.problem = seen, ', '.join(broken[:3])
        return sessions

    @staticmethod
    def last_words(r):
        """A session that is gone: no room, but the tasks it finished still go to the archives."""
        ended = [t for t in r['tasks'] if t['state'] != 'running']
        return [dict(r, state='closed', since=r['updated'], tasks=ended)] if ended else []
