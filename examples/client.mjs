// Report to the studio from JavaScript (Node, Bun, Deno). Copy it anywhere.   node client.mjs   shows a first room.
import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function report(id, fields) {
  const folder = join(process.env.STATIONSIDE_HOME || join(homedir(), '.stationside'), 'reports'), temporary = join(folder, `${id}.${process.pid}.tmp`);
  mkdirSync(folder, { recursive: true });
  writeFileSync(temporary, JSON.stringify(fields));
  renameSync(temporary, join(folder, id + '.json'));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href)
  report('example-javascript', { name: 'Example in JavaScript', activity: 'Counts', tasks: [{ id: 't1', title: 'Count to eight', progress: '3/8' }] });
