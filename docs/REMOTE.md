# Your other computers

A long test suite or a simulation can run on another computer of yours: the sessions keep the first one free. You put one command in front of the work; the files
leave, the output comes back as if it were here, then the results. When no other computer is free, or when they are off, the same command simply runs here.

In the window, each one is a small station moored next to yours: its reactor follows its processor, one robot for each job, and its shuttle carries the crates. A click shows
its load and what runs there. Dark with a red lamp: it does not answer.

Nothing of this exists until you link a computer. Then, and only then, files leave this computer: to that one, through SSH, when a session (or you) runs `remote.py`.

## Link a computer, once

**1. On the other computer**: Python 3.9 or later, the tools your work needs (Node, a compiler…), and an SSH server.

| System | SSH server |
|---|---|
| Linux | the package `openssh-server` |
| macOS | System Settings → General → Sharing → Remote Login |
| Windows | Settings → System → Optional features → OpenSSH Server, then start the service “OpenSSH SSH Server” and set it to start on its own |

An account made only for this, without administrator rights, is a good idea: whatever the sessions send will run under that account. Keep that SSH server inside your
home network; never open it to the internet for this. And that computer must not fall asleep.

**2. On this computer**, a key, so that no password is ever asked:

```
ssh-keygen -t ed25519                  (once, if you have no key yet)
ssh alex@192.168.1.20                  (answer yes, after checking the fingerprint it shows)
```

Add the content of `~/.ssh/id_ed25519.pub` to the file `~/.ssh/authorized_keys` of that account on the other computer (on Linux and Mac, `ssh-copy-id alex@192.168.1.20` does it;
on Windows, for an administrator account, the file is `C:\ProgramData\ssh\administrators_authorized_keys`). `ssh alex@192.168.1.20` must now enter without a question.
That key must be allowed to run any command: one limited to a single program (`ForceCommand`, `command=`) is not enough.

**3. Link it**, under the name you want to see:

```
python remote.py add tower alex@192.168.1.20
```

If Python is not found there, give its path with `--python`, without spaces: on Windows, `C:/PROGRA~1/Python313/python.exe`. `--cores 8` lends eight cores (without it, all but two). As many computers as you want; the window shows the first four. `python remote.py check` tells whether they answer,
`python remote.py remove tower` takes away the link and what was put there. To stop using them for a while: the options of the window, or `"use_computers": false`.

## Send a job

```
python remote.py run --title "Test suite" -- python -m pytest -q
python remote.py run --title "Ten years" --out results --cores 4 -- python simulate.py --years 10
```

| Option | Meaning |
|---|---|
| `--out PATH` | A folder or file to bring back, inside the project. Repeat it for several. End a folder with `/` to have it created there first. **Without it, only the output comes back.** Only what the job created or changed comes back, and it replaces what is here. |
| `--send PATH` | Send only this folder or file, even if git ignores it. Repeat it for several. Without it: what git knows, and the new files it does not ignore. Submodules, repositories inside the repository and links to folders do not leave: name them, with all that is needed. |
| `--cores N` | Cores the work uses; jobs share a computer as long as cores are left. Without it, the job takes all those lent, so one at a time. It is a booking, not a limit: tell your program too. |
| `--on NAME`, `--os SYSTEM` | Only that computer; only `windows`, `linux`, `mac`, or `same` as this one. |
| `--wait` | Wait for a free computer instead of running here. |
| `--env NAME` or `NAME=VALUE` | Give a variable to the command. None is given otherwise. |
| `--title`, `--id`, `--name`, `--kind` | For the window, as in `report.py`. Inside Claude Code, the session is found on its own. |

The job runs in a new empty folder with only what was sent (not the `.git` folder), from the same subfolder as here. `python` is replaced by the Python of that computer; every other
program must be installed there. The exit code is that of the command.

- **The connection is lost, this computer restarts**: the job goes on. `remote.py` tries again for half an hour, then ends with code 75; `python remote.py follow JOB` takes it up again,
  output and results included. Results nobody came for are erased after three days; a job nobody asked about for six hours is stopped.
- **A result cannot be written here** (a program holds the file, the disk is full): the exit code is not 0, everything stays there for three days, and `python remote.py follow JOB` brings it back.
- **That computer restarts**: the job starts again from the beginning, three times in all.
- **Stop**: Ctrl+C stops the job there too (exit code 130). If the command was killed in another way, the job goes on there: `python remote.py stop JOB`. `python remote.py status` lists the jobs.

Do not send there what measures speed, needs a screen, changes something outside its folder (a database, a deployment), or reads files that were not sent.

## What to know about safety

- A linked computer runs whatever a session of this one sends it, with the rights of the account you chose. Link only computers that are yours.
- The page can never link a computer nor run anything: only `remote.py` and `settings.json` do.
- `git ls-files -co --exclude-standard` shows what would leave. A file with a password that git does not ignore would leave too: ignore it, or use `--send`.
- What comes back is only written inside the folders given with `--out`; a link, or a path that goes elsewhere, is refused.
- `remote.py` never asks for a password and never accepts an unknown computer by itself. The address stays in `settings.json`; the window only shows the name.

## How it works

`remote.py` opens an ordinary SSH connection for each request, and sends `engine/relay.py` through it: nothing is installed there. That program puts each job in
`~/.stationside-relay/jobs`, starts it on its own, out of reach of the connection, and answers questions about it. `STATIONSIDE_SSH` may name another `ssh` program.

Tried for real from Windows and Linux towards a Windows 11 computer (its own OpenSSH server, an account without administrator rights): results, cut connections, a killed command,
stops, 300 MB sent. Restarts of that computer, and Linux at the other end, were tried with a stand-in for the SSH connection. **A Mac is still to be tried**, reports are welcome.
