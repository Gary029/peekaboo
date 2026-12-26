// Trains the site model on all current rounds. The file stays on this computer and inside the running app: git ignores it, because of the data licence (section 3d).
// Usage: npm run train:site
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPistol } from './pistol-data.ts';
import { rowsOf, train } from './site-train.ts';
import { loadNear } from './stand.ts';

const input = loadPistol(),
  near = loadNear(input),
  rows = input.current.filter((r) => r.map in input.maps).flatMap((r) => rowsOf(r, input.maps[r.map], near)),
  dir = join(import.meta.dirname, '../public/model');
mkdirSync(dir, { recursive: true });
const text = JSON.stringify(train(rows, input.maps));
writeFileSync(join(dir, 'site.json'), text);
console.log(`public/model/site.json: ${(text.length / 1024).toFixed(0)} KB from ${rows.length} rows`);
