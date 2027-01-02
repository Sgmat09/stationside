# Stationside

**Watch your AI sessions work, as a small 3D space station.** Each session is a room. A dev sits in it with robots for its helpers; the progress of
its long tasks is written above the door. When a session needs you, its dev walks to your desk; when it has finished, it leaves you a note there.

![The station at work: sessions in their rooms, messages carried along the corridor, small drones](docs/studio.webp)

*[Lire en français](README.fr.md)*

- **Any AI can connect**: a small file, a command, a web request or an MCP server. Sessions of Claude Code are found on their own.
- **The room shows the work**: a forge for builds, a firing range for tests, a star map for simulations, a photo set for images, a rocket for a push.
- **It follows your computer**: quiet at rest, night when nobody is working or in the cafeteria any more, yellow alert when it is busy, red alert when it is flat out.
  Processor, graphics card, memory, disks (and the room left on them) and network each have their machine in the engine room; the options choose which ones you see.
- **Who uses the most?** A golden lightning bolt and a figure point at the session that uses the most of the computer.
- **A guide of the animations**: button “Animations”, bottom right. Every scene is played, with what it stands for.
- **Notes on your desk**: a session that has finished leaves one, with its last words. It stays until you look at it.
- **Messages travel**: a dev carries one to another room; small drones carry one sent to several.
- **Your other computers can help**: `remote.py` runs a long computation on another computer of yours and brings its results back. Each one is a small station next door, with its shuttle.
  Off until you link one: [docs/REMOTE.md](docs/REMOTE.md).
- **Sound effects and options**: gear button, top right. Sound is off until you turn it on.
- **Yours to change**: no dependency, no build step. Edit a file of `web/` and the open window shows it.

<table>
<tr>
<td width="50%"><img src="docs/doors.webp" alt="A dev leaves the room, walks along the corridor and goes through the door of your desk"><br><b>A question for you.</b> The dev walks to your desk. Each door shows what its room is for.</td>
<td width="50%"><img src="docs/warp.webp" alt="A ship drops out of warp next to the station, flies along it, then leaves"><br><b>A passing ship</b> drops out of warp, then leaves again. Just for the pleasure.</td>
</tr>
<tr>
<td colspan="2"><img src="docs/computers.webp" alt="Three small stations next door: one shuttle fetches a crate from a room, another brings one back"><br><b>Your other computers can help.</b> Each one is a small station next door. Its shuttle fetches a long computation, and brings the results back. See <a href="docs/REMOTE.md">docs/REMOTE.md</a>.</td>
</tr>
<tr>
<td colspan="2"><img src="docs/red-alert.webp" alt="The whole station turns red and everyone runs back to their desk"><br><b>Red alert.</b> The computer is flat out: the station turns red, and those on a break run back to their desks.</td>
</tr>
</table>

*Filmed in the demo, with made-up sessions.*

Everything stays on your computer: the page is served on `127.0.0.1` behind a private address, and Stationside sends nothing anywhere, except to the other computers
of yours that you link yourself, if any. Its window
opens in a browser profile of its own, cut off from the network and without your accounts; only Edge and Opera themselves still say hello to their makers when
they start, as they do with any window. (With `"window": "browser"`, it is a tab of your usual browser, which behaves as usual.)

## Start

You need [Python](https://www.python.org/downloads/) 3.9 or later and a browser; best with Edge, Chrome, Brave, Chromium, Vivaldi or Opera (a window of its own; the options choose which). Tried for real with Edge and Opera GX; if something looks wrong with another one, please tell us.

```
python studio.py --demo      made-up sessions, to see it live
python studio.py             your sessions
```

Or double-click `Start (Windows).cmd`, `Start (Mac).command` or `start-linux.sh`. On Linux and Mac the command is often `python3`.

| System | State |
|---|---|
| Windows 11 | tried in full; its first version was used there every day |
| Linux | engine and tests run on Ubuntu 24.04; the graphics card used by each session is not known; the window itself not tried on a Linux desktop |
| macOS | **written from the documentation, never tried on a Mac**: reports are welcome. The disks are not read there, nor the graphics card used by each session |

## Connect your AI

Tell it:

> Read `AGENTS.md` in the folder *(where you put Stationside)* and report your work to the studio.

Or paste the few lines under “Lines to put in your permanent instructions”, in [AGENTS.md](AGENTS.md), into the instructions of your AI yourself.
Claude Code needs nothing: open the studio and its sessions are there. To see it without an AI:

```
python report.py --id hello --name "My first room" --activity "Says hello" --task t1 --title "Count to eight" --progress 3/8
```

## Change it

Ask your AI: *“Read AGENTS.md, then add a …”*. By hand: [docs/CHANGING.md](docs/CHANGING.md) has the map of the files and recipes (a sound, an
option, a room layout, a scene, a language, another source of sessions). Settings: the gear button, or [docs/SETTINGS.md](docs/SETTINGS.md).

## What it reads

- the reports your sessions send, in `~/.stationside`;
- if `claude_code` is on, the session files that Claude Code keeps on your disk, read only, to know what each one is doing;
- the load of the processor, graphics card, memory, disks and network (how much, never what); the list of running programs and what each one uses;
- since when mouse and keyboard have not moved, whether the screen is locked and whether a program fills it. Never what is typed or shown.

## Licence and origin

[MIT](LICENSE): use it, change it, sell it, share it. It was born during the making of *SOVO — Sovereigns of the Void Online*, a space game by
[Pinus Corp](https://pinus-corp.fr), as the window where its AI sessions were followed. The station kept a little of its look.
