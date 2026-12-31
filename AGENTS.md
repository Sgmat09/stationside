# Stationside, for AI agents

A window where a human follows AI sessions: each session is a room of a small 3D space station. Python 3.9+ (standard library only) serves one page
(WebGL2, plain JavaScript) on 127.0.0.1. No dependency, no build step.

You are here for one of two things: **connect yourself** (part 1) or **change the tool** (part 2). `/path/to` below is the folder of this file.

## 1. Connect yourself

Pick the first way you can use. All four end in the same place and can be mixed. Exact fields: `docs/PROTOCOL.md`, part 1.

**A command** (any agent with a shell; `python3` on Linux and Mac):

```
python /path/to/report.py --id my-session --name "Login page" --activity "Reads the code"
python /path/to/report.py --id my-session --task t1 --title "Test suite" --progress 3/8 --kind tests
python /path/to/report.py --id my-session --task t1 --done "212 tests passed"
python /path/to/report.py --id my-session --ask "Keep the old address working?"      (then --answered)
python /path/to/report.py --id my-session --state idle
```

**MCP** (tools `report` and `studio_state`): `{"mcpServers": {"stationside": {"command": "python", "args": ["/path/to/mcp_server.py"]}}}`

**A file**, from any language: `~/.stationside/reports/<id>.json` with `{"name": "…", "state": "working", "activity": "…"}`; write a temporary file, then rename it.

**HTTP**, while the window is open: `POST <address>report` with the same JSON plus `"id"`; `<address>` is the line of `~/.stationside/address.txt`. The answer is
`{"ok": true}`, or status 400 with `error`.

**Claude Code** is read on its own: name, activity, helpers, messages and questions need no report. Only report your long tasks, for their progress:
`python /path/to/report.py --task t1 --title "…" --progress 3/8`, without `--id` (it finds your session).

### When to report

- When you start, and each time your activity changes. Two to six words, in the human's language: “Writes the login page”, not a file path.
- For a task longer than a minute: `--task`, with `--progress` at each step. The end time is worked out from the pace; give `--end 16:30` if you know better.
- When you need the human: `--ask`. Your character walks to their desk. Then `--answered`.
- When you are done: `--done` or `--failed` on the task, then `--state idle`. A new activity or task wakes the room up again. `--close` removes it.
- `--kind` gives the room its scene: `build`, `tests`, `simulation`, `game`, `images` or `push`. It ends with the last running task; without a task, clear it with `--kind`
  and nothing after.
- For a command longer than ten minutes, during which you cannot report: `python /path/to/examples/follow.py --id my-session --title "…" -- <command>` runs it, shows its
  progress in your room and keeps the room awake.
- If the human linked another computer (`python /path/to/remote.py status`), send it your long computations and test suites:
  `python /path/to/remote.py run --title "Test suite" --out results -- <command>`, from the project folder. Output and exit code are the same, the progress is shown on its own,
  and it runs here when that computer is off or full. Give `--out` for every folder you need back; run it in the background, for a kill does not stop the job
  (`remote.py stop <job>` does). Not for speed measurements, screens, or work that changes something outside its folder. Read `docs/REMOTE.md` first. Never link a computer yourself: the human decides.
- `--pid <number of your main program>` (optional) lets the window show what you use of the computer, and close your room when that program ends.
- Keep one id for the whole session, and a new `--task` id for each new task. At least one report every ten minutes while you work; after that the room looks idle.
- In PowerShell, give JSON on the standard input (`--json -`): quotes given in the command are lost.
- Never put a secret in a report: it is shown on screen. A failed report must never stop your real work.

To check: `python /path/to/studio.py --state` prints what the window shows.

### Lines to put in your permanent instructions

If the human asks for a lasting connection, add this to their instruction file (`AGENTS.md`, `.cursor/rules`, …), with the real path:

```
Progress window: report your work with `python /path/to/report.py --id <one id for the session> --name "<title>" --activity "<2 to 6 words>"`.
Report when you start, when your activity changes, at each step of a task longer than a minute (`--task <id> --title "…" --progress 3/8`, then `--done "…"` or
`--failed "…"`), when you need me (`--ask "…"`), and at the end (`--state idle`). Never a secret in a report; if the command fails, go on. Details: /path/to/AGENTS.md
```

In a `CLAUDE.md`, for Claude Code, only this (the rest is read on its own; another id would make a second room):

```
Progress window: for a task longer than a minute, run `python /path/to/report.py --task <id> --title "…" --progress 3/8` at each step, without --id, then
`--task <id> --done "…"` or `--failed "…"`. If the command fails, go on.
```

`examples/` has a small client in Python, in JavaScript and in shell, and `follow.py`, which runs any command and shows its progress.

## 2. Change the tool

Everything may be changed; the licence is MIT. Read `docs/CHANGING.md`: map of the files, recipes, glossary of the French names inside the page.

- See your changes: open `python studio.py --demo`. If a studio is already open, or to open no window (`--serve --demo`), it prints the address of the demo instead. A saved file of `web/` shows at once, on its own. A file of `engine/` needs the window reopened.
- Look without a server: open `web/index.html` directly, with switches: `?regime=fond`, `?genre=tous`, `?nuit=1` (list at the top of `web/exemple.js`).
- Personal settings go in `settings.json` (ignored by git), never in `settings.example.json`, which holds the defaults.

Rules that keep it working:

1. The page and the engine only meet in `docs/PROTOCOL.md`. Change it, `web/contract.js` and `engine/state.py` together.
2. Text coming from a session is foreign: escape it (`ech(…)`) before any `innerHTML`. No `style="…"` in HTML and no inline script: the page's security policy blocks them.
3. Every text on screen goes through `T('…')` (page) or `t("…")` (engine), in English, with its translation in `web/lang/fr.json` or `engine/lang/fr.json`.
4. At most 30 frames per second; nothing flashes more than three times per second. An endless CSS animation must be `paused` (`avanceCSS()` in studio.js moves it) and shadows over the station are `box-shadow`, never `filter`: otherwise the browser redraws the whole window at every refresh of the screen. Movements count in seconds (`dt`), never in frames.
5. `computers` (settings) never becomes changeable from the page, and no address of a computer goes into the state: programs run there.
6. The server only listens on 127.0.0.1, behind its key. Do not loosen the checks of `engine/server.py`.
7. No hiss in the sounds: notes only, no noise generator.
8. Finish with `python -m unittest discover tests`, then open the demo and look at it, in English and in French.
