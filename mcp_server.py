#!/usr/bin/env python3
"""MCP server (standard input/output) for the AIs that speak MCP: tools `report` and `studio_state`. Nothing to install.

Configuration of the client:  {"mcpServers": {"stationside": {"command": "python", "args": ["/full/path/mcp_server.py"]}}}
An id is made for each client process, unless the AI gives one or STATIONSIDE_ID is set."""
import http.client
import json
import os
import sys
import time
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from engine import config, reports  # noqa: E402

VERSIONS = ('2025-06-18', '2025-03-26', '2024-11-05')
ID = os.environ.get('STATIONSIDE_ID') or f'mcp-{os.getppid()}-{int(time.time()):x}'
OURS = set()  # closed with the connection
TEXT = {'type': 'string'}
ITEM = lambda *needed, **p: {'type': 'array', 'items': {'type': 'object', 'required': list(needed), 'properties': dict(p, id=TEXT, remove={'type': 'boolean'})}}
TOOLS = [
    {'name': 'report',
     'description': 'Tell the studio window what you are doing, so that the human can follow. Call it when you start, when your activity changes, at each step of a long task, '
                    'when you need an answer (question), and with state "idle" when you are done. Fields you leave out keep their value; lists are merged by id, and {id, remove: true} takes one item away.',
     'inputSchema': {'type': 'object', 'properties': {
         'id': dict(TEXT, description='Your session; leave out to use the one of this connection'),
         'name': dict(TEXT, description='Short title of your work, shown above your room'),
         'state': {'type': 'string', 'enum': list(reports.STATES)}, 'activity': dict(TEXT, description='What you do right now, in 2 to 6 words'),
         'question': dict(TEXT, description='The question the human must answer; "" once answered'), 'kind': {'type': 'string', 'enum': ['', *reports.KINDS]},
         'agents': dict(ITEM('id', name=TEXT, activity=TEXT), description='Your helpers'),
         'tasks': dict(ITEM('id', title=TEXT, progress=dict(TEXT, description='"3/8" or "40%"'), detail=TEXT, end=dict(TEXT, description='"16:30"'),
                            state={'type': 'string', 'enum': ['running', 'done', 'failed']}, result=TEXT), description='Your long tasks; a new id for each'),
         'messages': dict(ITEM(to=TEXT, text=TEXT), description='What you said to other sessions; to: an id, a name or "*"')}}},
    {'name': 'studio_state', 'description': 'What the studio shows now: the other sessions, their tasks, the load of the computer, and whether the human is there.',
     'inputSchema': {'type': 'object', 'properties': {}}}]


def studio_state(home):
    try:
        with open(os.path.join(home, 'address.txt'), encoding='utf-8') as f:
            address = f.read().strip()
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(address + 'state', timeout=10) as r:
            s = json.loads(r.read())
    except (OSError, ValueError, http.client.HTTPException):
        return 'The studio window is closed (python studio.py opens it). Reports are kept and will be shown when it opens.'
    keep = ('id', 'name', 'state', 'activity', 'question', 'since', 'tasks')
    return json.dumps(dict(pc=s['pc'], rooms=[{k: r[k] for k in keep} for r in s['rooms']], your_id=ID), ensure_ascii=False)


def call(name, arguments):
    home = config.home(config.load())
    if name == 'report':
        d = dict(arguments)
        d['id'] = d.get('id') or ID
        reports.update(home, d)
        OURS.add(d['id'])
        return f'Shown (id {d["id"]}).'
    if name == 'studio_state':
        return studio_state(home)
    raise ValueError(f'unknown tool: {name}')


def answer(m):
    method, p = m.get('method'), m.get('params') or {}
    if method == 'initialize':
        asked = p.get('protocolVersion')
        return {'protocolVersion': asked if asked in VERSIONS else VERSIONS[0], 'capabilities': {'tools': {}}, 'serverInfo': {'name': 'stationside', 'version': '1.0.0'}}
    if method == 'tools/list':
        return {'tools': TOOLS}
    if method == 'tools/call':
        try:
            return {'content': [{'type': 'text', 'text': call(p.get('name'), p.get('arguments') or {})}]}
        except (ValueError, OSError, TypeError, AttributeError) as e:
            return {'content': [{'type': 'text', 'text': str(e)}], 'isError': True}
    if method == 'ping':
        return {}
    return None


def main():
    source, out = sys.stdin.buffer, sys.stdout.buffer
    for line in source:
        try:
            m = json.loads(line)
        except ValueError:
            continue
        if not isinstance(m, dict) or 'id' not in m or 'method' not in m:
            continue  # a notification: nothing to answer
        r = answer(m)
        body = {'result': r} if r is not None else {'error': {'code': -32601, 'message': 'Method not found'}}
        out.write(json.dumps({'jsonrpc': '2.0', 'id': m['id'], **body}, ensure_ascii=False).encode() + b'\n')
        out.flush()
    for i in OURS:
        try:
            reports.update(config.home(config.load()), {'id': i, 'state': 'closed'})
        except (ValueError, OSError):
            pass


if __name__ == '__main__':
    main()
