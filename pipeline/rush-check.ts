// How many attackers are near the site when a team goes there? Boo uses this when a coach says "they rush B" without a number.
// Usage: npm run check:rush
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lettersOf, liveRound } from './live.ts';
import { loadPistol } from './pistol-data.ts';
import { loadNear } from './stand.ts';

/** A plant this early is a rush. `BEFORE`: seconds before the plant, so that they are arriving and nobody plants yet. */
const FAST = 35, BEFORE = [10, 5, 3], input = loadPistol(), near = loadNear(input);
type Count = { rounds: number; median: number; share: number[] };
const seen: Record<string, number[]> = {};
for (const r of input.current) {
  const m = input.maps[r.map];
  if (!m) continue;
  const letters = lettersOf(m), l = liveRound(r, m), i = l.site ? letters.indexOf(l.site) : -1;
  if (i < 0 || l.plant === null) continue;
  for (const b of BEFORE) {
    if (l.plant <= b) continue;
    const n = near(r, l.plant - b), max = Math.max(...n);
    // The coach sees a group at this site. Rounds where they are still elsewhere are not "they rush B".
    if (n[i] < 2 || n[i] < max) continue;
    for (const kind of l.plant <= FAST ? ['all', 'fast'] : ['all']) (seen[`${kind}${b}`] ??= []).push(n[i]);
  }
}
const count = (l: number[]): Count => ({
  rounds: l.length,
  median: [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)],
  share: [2, 3, 4, 5].map((k) => +(l.filter((v) => v === k).length / l.length).toFixed(3))
});
const out = { fast: FAST, sizes: [2, 3, 4, 5], ...Object.fromEntries(Object.entries(seen).map(([k, l]) => [k, count(l)])) };
writeFileSync(join(import.meta.dirname, '../public/results/rush-check.json'), JSON.stringify(out));
console.log(out);
