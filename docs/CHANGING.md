# Changing it

## The map

```
studio.py            opens the window; --demo, --serve, --state
report.py            the command to report            mcp_server.py   the same for MCP
remote.py            sends a command to another computer: docs/REMOTE.md
settings.example.json  defaults; yours in settings.json
engine/              the engine (Python)
  sources/*.py       where sessions come from: one file per source
  state.py           puts everything together: the state sent to the page, archives, end times; reads every 3 s (15 when nobody looks)
  server.py          the web server on 127.0.0.1, and the actions of the human
  reports.py         checks and merges reports        config.py   settings and files
  processes.py       running programs                 machine.py  load, night, absence
  computers.py       talking to the other computers   relay.py    what runs on them, sent through SSH
  window.py          the window                       reserve.py  “I'm using the computer”
  texts.py, lang/    texts of the engine
web/                 the page: plain scripts, loaded in the order of index.html
  contract.js        protocol (English) ↔ names used inside the page (French)
  lang.js, lang/     texts of the page
  studio.js          the heart: drawing, floor plan, characters and their errands, labels, panels, loop
  salles.js          furniture and the eight layouts of the rooms
  genres.js          the scene of each kind of work   machines.js   the engine room
  equipage.js        the crew quarters: who goes to bed, and how
  vie.js             the midnight snack and the chase, greetings, the cat
  ambiances.js       rest, night, rush, heat          moments.js    tasks done or failed, memory full, you leaving and coming back
  alerte.js          yellow and red alerts            drones.js     messages sent to several
  gourmande.js       the session that uses the most   guide.js, guide.css   the guide of the animations
  portes.js          the doors: colour, logo and word of each room
  notes.js           the notes left on your desk by the sessions that have finished
  annexe.js          the other computers: small stations next door, and their shuttle
  dehors.js          space around the station         exemple.js    the made-up sessions of the demo
  sounds.js          sounds                           options.js, options.css   the options panel
  studio.css         the look of labels and panels
```

The page asks `GET state` every 3 s → `CONTRACT.read` → `recu(…)` in studio.js → everyone reads the variable `etat`. A click → `agir({ quoi: … })` →
`CONTRACT.action` → `POST action` → `Server.do`.

## Modules

A scene or a mood is an object pushed into `MODULES`; studio.js calls what it has. One that fails is put aside and the studio goes on.

```js
MODULES.push({ nom: 'mine',
  batis() {},                 // the station was built or rebuilt: put fixed scenery here with D
  recu(before, now, direct) {}, // a new state; direct: nobody was watching, skip the animations
  pas(dt) {},                 // time passes (seconds), at most 30 times per second
  dessine(t) {},              // draw what moves, with V (each frame)
});
```

`D` draws what stays (built once), `V` what moves (each frame). Same shapes for both: boxes, cylinders, spheres, sticks. A place is a matrix:
`TR(m, x, y, z)` moves, `RX RY RZ(m, angle)` turn. In a room, x goes right (0 to `s.l`), y up, z towards the viewer (0 to `PROF`); metres. `lumiere(…)` lights
the floor, `halo(…)` glows, `grains.jet/vers/flux(…)` throws particles. `PC` holds the load, smoothed; `ALERTE.jaune` and `ALERTE.rouge` go from 0 to 1.
The quickest way to learn: `alerte.js` for a module, `dehors.js` for drawing (called by name from studio.js: it is not a module). Both are short. A new file needs its
`<script>` line in `index.html`, after `salles.js`.

## Recipes

**A colour of the interface**: `:root` at the top of `studio.css`. **A colour of the station**: `COUL` in studio.js. **Hues of the devs**: `TEINTES`.

**A sound**: a line in `SOUNDS` (sounds.js): notes with their start, frequency, length and loudness. Then `play('name')` in `recu`. A new group also needs its
switch: `sound` in `settings.example.json`, and a line in options.js.

**An option**: the key and its default in `settings.example.json`, its limits in `LIMITS` and its name in `FROM_THE_PAGE` (engine/config.py), a line in options.js,
its row in `docs/SETTINGS.md` (a test checks it) and its default in `contract.js` (for the page opened as a file). The page reads it in `CONTRACT.settings`, the engine in `settings`.

**A layout of room**: copy a function of `AMENAGEMENTS` (salles.js). It must give the dev's seat (`siege`), the places of six robots (`postes`), the spot of the
visitor (`visite`), and leave a way from the door.

**A scene for a kind of work**: its name in `KINDS` (engine/reports.py and contract.js) and in `TRAVAUX` (studio.js), then `SCENES.<french name>` in genres.js with
`neuf(st, e, direct)`, which returns its state (an object, then read as `st.d`), `dessine(st, e, S, k, t, A)` and, if it moves on its own, `pas(st, e, dt)`. A mistake is told in
the console of the browser: the scenes are then put aside. Its colour goes in `TEINTES_G` and the side it faces in `FACE` (genres.js), its name for the engine room in `MOT_GENRE` (machines.js),
an example in `GENRES_EXEMPLE` (exemple.js), and its line in `docs/PROTOCOL.md`. Then translate
that name and the sentence of the example in each `web/lang/*.json`. Try it with `?genre=<french name>`.

**A new animation** also deserves its line in the guide: `LISTE` in guide.js (title, what it stands for, switches of the demo, room shown). A little story of its own goes in
`DEMONSTRATIONS` (exemple.js) and is asked with `montre=<name>`; `vitrine=<room>` shows that room alone.

**Another source of sessions** (another AI tool that keeps files on the disk): `engine/sources/<name>.py` (letters, digits and _ only), then `"sources": {"<name>": true}`.

```python
class Source:
    name = 'mytool'
    def __init__(self, settings, home): ...
    def read(self, now):      # every 3 s, and light: remember what was read, only read what changed
        return [dict(id='abc', name='Fixes the login', state='working', activity='Writes code', since=now - 60, updated=now,
                     agents=[], tasks=[], messages=[])]
```

What you leave out gets a default. Fields: those of a report, plus `since` (last real change, seconds), `updated`, `pid` (its program: what the room uses of the computer comes from it), `host` (what the session
runs in, when its conversation may change: it keeps its room), `aliases` (other names used in messages)
and `last` (what the session said last, for its note on the desk: see `last_word` in state.py). In `tasks`, `progress` is a
number from 0 to 1 or None, and `end` seconds or None; the easiest is to build a report and pass it through `reports.clean`. An error only puts this source
aside and is told in the window; `STATIONSIDE_DEBUG=1` shows it in full.

**A language**: copy `web/lang/fr.json` and `engine/lang/fr.json` under the new code, translate the values, keep `{0}`. It then appears in the options. A key you
remove is shown in English; the tests list every missing one. BUSY, MEMORY, PROCESSOR, GRAPHICS CARD, DISKS, NETWORK, MB/S, YELLOW ALERT and RED ALERT are
built in 3D from the signs of `SIGNES` (machines.js: A to Z, digits); with other letters they stay in English until you add their signs.

**Another page**: the state is enough (`docs/PROTOCOL.md`, part 2). `python studio.py --serve` prints an address; write your own `web/index.html`.

## Glossary

The page was first written in French; its inner names stayed so.

| | |
|---|---|
| `etat` state · `salle` room · `sess(id)` session · `travaux` tasks · `finis` done · `eteintes` sleeping | `travail` working · `calcul` running · `attend` waiting · `repos` idle |
| `recu` received · `pas(dt)` step · `dessine` draws · `batis` built · `image` one frame | `regime`: `tranquille` calm · `normal` · `charge` busy · `fond` flat out |
| `persos` characters · `devs` · `robot` · `moi` the human · `courses` errands · `geste` activity | `compile` build · `essais` tests · `simule` simulation · `jeu` game · `envoi` push |
| `eti` label · `fiche` side panel · `bulle` bubble · `ligne` message at the top · `volet` drop-down | `bureau` desk · `quartiers` your quarters · `equipage` crew quarters · `lits` bunks · `cafe` cafeteria · `machines` engine room |
| `boite` box · `cyl` cylinder · `membre` stick · `lumiere` light · `grains` particles | `haut` top/high · `bas` low · `l` width · `p` depth · `t` time · `k` 0 to 1 |
| `ech` escapes text · `dire` says at the top · `agir` acts · `garde` browser memory | `borne` clamp · `mel` mix · `doux`/`lisse` smooth step · `alea` random |

## Tests

`python -m unittest discover tests`. Switches of the demo are at the top of `web/exemple.js`; `?mesure` prints how long a frame takes.
