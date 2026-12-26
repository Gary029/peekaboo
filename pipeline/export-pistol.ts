// Writes pistol round counts and Boo-style round lists for the site. Usage: npm run export:pistol
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapData } from './bot-data.ts';
import { loadPistol } from './pistol-data.ts';
import { countPistol } from './pistol.ts';

const data = countPistol(loadPistol()), text = JSON.stringify(data);
writeFileSync(join(import.meta.dirname, '../public/results/pistol.json'), text);
console.log(`pistol.json: ${(text.length / 1024).toFixed(0)} KB`, JSON.stringify(data.all));
for (const [id, t] of Object.entries(data.teams)) console.log(
  mapData.teams[id],
  JSON.stringify(t),
  'habits',
  Object.entries(data.sides).filter(([k]) => k.startsWith(`${id}|`)).reduce((n, [, s]) => n + s.uses.length, 0)
);
