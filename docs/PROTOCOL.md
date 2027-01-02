# Protocol

Two contracts. You only need the first one to connect an AI.

1. **Report**: what a session (an AI, an agent, a script) says about itself. One small JSON file.
2. **State**: what the engine sends to the page. Read this one to write another engine or another page.

## 1. Report

One file per session: `<home>/reports/<id>.json`, UTF-8. `<home>` is `~/.stationside`, or the environment variable `STATIONSIDE_HOME`,
or `home` in `settings.json`. `<id>`: 1 to 80 characters among `A-Z a-z 0-9 . _ -`, starting with a letter or a digit. Always the same
for the same session.

Write to a temporary file next to it (any name that does not end in `.json`), then rename it: the page never reads half a file.
Write it again whenever something changes, and at least every ten minutes while working.

```json
{
  "name": "Website redesign",
  "state": "working",
  "activity": "Writes the login page",
  "question": "",
  "kind": "build",
  "agents": [ { "id": "a1", "name": "Reviewer", "activity": "Reads the code" } ],
  "tasks": [ { "id": "t1", "title": "Rebuild the login page", "progress": "3/8", "detail": "Password reset", "end": "16:30" } ],
  "messages": [ { "id": "m1", "to": "other-session-id", "text": "The API is ready" } ],
  "pid": 12345
}
```

Only `name` is worth always giving; everything else is optional, and an unknown field is ignored.

| Field | Meaning |
|---|---|
| `name` | Shown above the room. Default: the id. |
| `state` | `working` (thinks, writes) · `running` (waits for a long program) · `waiting` (needs an answer from the human) · `idle` · `closed` (the room disappears). Default: `waiting` if there is a `question`, `running` if a task is running, else `working`. |
| `activity` | What it does right now, in a few words. |
| `question` | The question for the human. With it, the state is always `waiting`: the character goes to the human's desk. |
| `kind` | What the work looks like in the room: `build`, `tests`, `simulation`, `game`, `images`, `push`, or nothing. |
| `agents` | Its helpers, one small robot each: `id`, `name`, `activity`. |
| `tasks` | Its long tasks, see below. |
| `messages` | What it said to other sessions: `id` (unique), `to` (an id or a name; `"*"`: everybody), `text`, `date` (seconds since 1970, optional). Carried from room to room, by drones when sent to several. |
| `pid` | Its program. Gone = the session is closed. Also tells what the session uses of the computer. Optional. |
| `within` | Name of another source that already shows this session under the same id (`claude_code`): only the tasks and messages are taken from here. |

A task: `id`, `title`, `progress` (0 to 1, or `"3/8"`, or `"40%"`), `detail`, `end` (`"16:30"`, or seconds since 1970; without it the
engine works it out from the pace; milliseconds are understood too), `state` (`running`, `done`, `failed`), `result` (one sentence once finished), `log` (last lines, a list), `on` (name of the other computer where it runs, see REMOTE.md).
A task `done` or `failed` is carried to the archives; it can then be removed from the file.

A report not rewritten for ten minutes is shown idle, unless its `pid` is alive or it waits for the human. After a day (`sleep_after_hours`) it moves to the
sleep pods; after seven days it disappears. The file is never deleted by the engine, except when `closed` for a day.

A session that goes from `working` or `running` to `idle`, after at least a minute of work, leaves a note on the human's desk: the title and `result` of its last
finished task, or its `activity`. It stays until the human looks at it. So say `idle` when you have finished; `closed` removes the room without a note.

### Four ways to send it

- **The file**, from any language.
- **The command**: `python report.py --id my-agent --name "My agent" --activity "Writes the tests" --task t1 --title "Test suite" --progress 3/8`.
  It merges with what is already there. `python report.py --help`.
- **HTTP**: `POST <address>report` with the same JSON plus `"id"`. `<address>` is the only line of `<home>/address.txt`; it is private and
  only answers on this computer. The answer is `{ok, error}`, with status 400 when the report was refused.
- **MCP**: `python mcp_server.py`, a standard input/output MCP server with the tools `report` and `studio_state`.

The file replaces the whole report. The three others **merge**: a field left out keeps its value, `null` clears it. Lists are merged by `id`; an item with
`"remove": true` is taken away, and an empty `agents` means no helper left. Every task and agent needs an `id`. A finished task that gets a new `progress`, or `"state": "running"`, starts again from
scratch; the `kind` ends with the last running task; an `idle` session that
reports an activity, a question, a helper or a running task is at work again. They refuse a value they cannot understand and say why; in a file, it is just left out.

## 2. State

The page asks `GET state` every 3 seconds (every 30 when hidden) and shows it. All texts are plain text, never HTML; an absent text is `""`.

```
{ version,                 // changes when the files of web/ change: the page reloads itself
  mode,                    // "full" or "compact"
  can_compact,             // the window can shrink to the small corner view
  now, clock,              // seconds, "23:43"
  playing,                 // a full-screen program is in front: the page freezes to leave it the graphics card
  settings: {…},           // as in settings.json, plus languages: the codes available, and can_reserve: the computer can be reserved here,
                           // and computers: how many are linked (their addresses are never sent to the page)
                           // and browsers: those found here that can open the window, the automatic choice first; [] when a tab was asked for, or none was found
  pc: { cpu, gpu, memory,  // 0 to 100; gpu may be null
        disks: [{ name, load, free, total }],   // "C:" or "sda"; 0 to 100: the share of the time it works. Empty when unknown (always, on macOS);
                                      // free, total: bytes, null when unknown
        network: { received, sent },  // bytes per second through the real network cards; null when unknown
        heaviest,          // id of the room that uses the most of the processor, graphics card or memory; null below 5%
        level,             // "calm", "normal", "busy" (yellow alert), "full" (red alert)
        night, present,    // no session at work and a calm computer for a while; the human is there
        back,              // null, or { id, absence: "2 h 10", done, failed, waiting } when the human returns
        reserved, until, slowed, next, schedule: [{ id, text }] },   // "I'm using the computer"; until, next: text or null
  rooms: [{ id, name, state, kind, since, idle_since, activity, question, no_dev,
            agents: [{ id, name, activity }],
            uses: { cpu, gpu, memory },   // 0 to 100: its program (`pid`) and all it started; gpu and memory may be null; uses is null when unknown.
                                          // On macOS, memory shared by several programs counts once each: a high estimate
            tasks: [{ name, title, on, detail, progress, end, estimated, announced, late, cores, measure, why, color,
                      steps: [[time, text]], log: [text] }] }],
  sleeping: [{ id, name, since }],
  done: [{ id, when, date, duration, room, room_name, title, result, ok }],      // most recent first
  messages: [{ id, from, to, text, date }],                                      // last ten minutes
  notes: [{ id, name, date, when, worked, error, text }],                        // left on the desk by the sessions that have finished (id: the room), most recent first
  computers: [{ name, state,                                                     // the other computers of the human: "on", "off" (no answer), "paused", "unknown" (not asked yet)
                cpu, memory, cores, used, why,                                   // 0 to 100 or null; cores lent, cores taken; why it does not answer
                jobs: [{ id, title, room, cores, since }] }],                    // id: also the name of the task of the room that sent it
  hidden, notice }         // number of tasks left out; one sentence when something could not be read
```

`state`: `working`, `running`, `waiting`, `idle`. `idle_since`: when an idle session stopped (seconds), else null; after half an hour its dev goes to bed. `progress`: 0 to 1, or null. `color`: `good`, `waiting`, `alert`. `estimated`: the end was
worked out by the engine, `announced` keeps the one the session gave. `no_dev`: tasks whose session is closed or unknown; the page
gives them no room, they are read in the list and in the engine room. Rooms keep their order.

`POST action` → `{ ok, error }`: `{do:"reserve", seconds}` (null: until released) · `{do:"release"}` · `{do:"schedule", from:"20:00", to:"23:00",
days:[0..6]}` (0: Monday; empty: next time only) · `{do:"unschedule", id}` · `{do:"compact"}` · `{do:"expand"}` · `{do:"folder"}` ·
`{do:"settings", values:{…}}` (keys of `settings.json`; saved there and used at once, except `browser`: the next time the studio opens).

`{do:"seen", notes:{id: date}}`: these notes have been looked at; a newer note of the same session stays.

`{do:"show"}` brings the window to the front.

The page itself uses French names inside (it was first written in French): `web/contract.js` is the only place where the two meet.
