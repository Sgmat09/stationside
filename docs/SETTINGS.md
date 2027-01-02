# Settings

The gear button of the window changes most of them. By hand: create `settings.json` next to `studio.py` with only the keys you want to change
(`settings.example.json` shows them all, with their default). A wrong value is ignored and reported in the window.

| Key | Default | Meaning |
|---|---|---|
| `language` | `"auto"` | `"auto"` (that of the computer), `"en"`, `"fr"`, or any code present in both `web/lang` and `engine/lang` |
| `title`, `badge` | `"The studio"`, `""` | Name at the top left, and a small word before it |
| `home` | `""` | Folder of the reports and of the memory; empty: `~/.stationside` |
| `port` | `0` | Port on 127.0.0.1; 0: a free one, kept from one time to the next |
| `window` | `"app"` | `"app"`: a window of its own (Edge, Chrome, Brave, Chromium, Vivaldi, Opera) · `"browser"`: a tab of your usual browser · `"none"`: only the address |
| `browser` | `"auto"` | The browser of the window of its own: `"edge"`, `"chrome"`, `"brave"`, `"chromium"`, `"vivaldi"`, `"opera"` or `"opera-gx"`; `"auto"`: the first one found (on Windows Edge, elsewhere Chrome, then the others). Counts the next time the studio opens; if it is not there, the automatic choice is used and the window says so. Each browser has its own profile. Tried for real so far: Edge and Opera GX. Opera keeps a thin line with the address at the top of the window (outside Windows: its tabs too). Another one (Firefox…): `"window": "browser"` |
| `yellow_alert`, `red_alert` | `55`, `85` | Load of the processor or graphics card, in %, over twenty seconds |
| `max_rooms` | `12` | Rooms at most (12 is the most the station holds) |
| `sleep_after_hours` | `24` | A session silent for that long goes to the sleep pods, at the far end of the crew quarters |
| `archive_days` | `14` | How long finished tasks stay in the archives; older ones are hidden, and erased after 90 days |
| `away_after_minutes` | `10` | Nothing touched for that long: your character goes to rest |
| `night_after_minutes` | `30` | Idle for that long, a dev leaves the cafeteria for bed. Night falls when nobody is working or in the cafeteria any more |
| `sources` | both `true` | `reports`: what any AI sends · `claude_code`: the sessions of Claude Code · yours: see CHANGING.md |
| `sound` | off, `0.5` | `on`, `volume` (0 to 1), then what is heard: `alerts`, `waiting`, `finished`, `messages`, `arrivals`, `ambience` (a low hum, off) |
| `engine_room` | all `true` | What the engine room shows: `processor`, `graphics`, `memory`, `disks`, `space` (what is left on the disks), `network` |
| `reserve_computer` | `false` | Windows only: the button “I'm using the computer”. While you use it, the programs started by the sessions run slower, then get their speed back. Nothing is stopped. |
| `computers` | `[]` | Your other computers: `[{"name": "Tower", "ssh": "alex@192.168.1.20", "cores": 8, "python": "python3"}]`. Written by `python remote.py add`; never changed by the window. See [REMOTE.md](REMOTE.md) |
| `use_computers` | `true` | `false`: nothing is sent to them any more, everything runs here |

Environment variables: `STATIONSIDE_HOME` (instead of `home`), `STATIONSIDE_SETTINGS` (another settings file), `STATIONSIDE_ID` (id used by `report.py` and
`mcp_server.py`), `STATIONSIDE_DEBUG=1` (errors are shown instead of being put aside), `STATIONSIDE_SSH` (the program used by `remote.py` instead of `ssh`).
