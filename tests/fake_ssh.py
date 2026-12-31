"""Stands for ssh in the tests: "the other computer" is this one, in another folder. Hosts: off (no answer), stray (its shell talks first), frozen (never answers),
cut (the connection ends in the middle, once), mute (its answers to a sending are lost), tied (as on Windows: all that the connection started ends with it), nopython, limited (this key runs one program only), killed (ssh itself was), anything else: works."""
import os
import subprocess
import sys

host, line = sys.argv[-2:]
if '-o' not in sys.argv or 'BatchMode=yes' not in sys.argv:
    sys.exit('a password could be asked')
if host == 'off':
    print('ssh: connect to host off port 22: Connection timed out', file=sys.stderr)
    sys.exit(255)
if host == 'nopython':
    print('python3: command not found', file=sys.stderr)
    sys.exit(127)
if host == 'limited':
    print('{"ok": false}')
    sys.exit(0)
if host == 'killed':
    sys.exit(1)
if host == 'frozen':
    import time
    time.sleep(60)
if host == 'stray':
    print('Welcome to this computer!', flush=True)
if host == 'tied' and os.name == 'nt':
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    from engine import relay
    assert relay.tie()
once = os.path.join(os.environ['STATIONSIDE_RELAY'] + '-cut')
program, _, rest = line.partition(' ')
assert rest.startswith('-c "') and rest.endswith('"') and '"' not in rest[4:-1] and '$' not in rest and "'" not in rest  # the same for sh, cmd and PowerShell
command = [sys.executable, '-c', rest[4:-1]]
if host == 'cut' and not os.path.exists(once) and os.path.isdir(os.path.join(os.environ['STATIONSIDE_RELAY'], 'jobs')) and os.listdir(os.path.join(os.environ['STATIONSIDE_RELAY'], 'jobs')):
    open(once, 'w').close()
    out = subprocess.run(command, stdout=subprocess.PIPE).stdout
    sys.stdout.buffer.write(out[:-3])
    sys.exit(255)
if host == 'mute':
    out = subprocess.run(command, stdout=subprocess.PIPE).stdout
    if b'"system"' not in out and b'"stopped"' not in out:
        sys.exit(255)
    sys.stdout.buffer.write(out)
    sys.exit(0)
sys.exit(subprocess.run(command).returncode)
