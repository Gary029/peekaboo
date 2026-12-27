// Do set-ups at a site (traps, turrets, cameras) hurt the attackers who go there? And do earlier matches tell us which site has fewer?
// The first is why a call says "look first". The second is why no call says "they usually set up at B, so go C".
// Usage: npm run check:set-up
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lettersOf, liveRound } from './live.ts';
import { loadPistol } from './pistol-data.ts';
import { AT, SEEN, TOGETHER } from '../src/site-choice.ts';
import { loadNear, setUpsAt } from './stand.ts';

/** `BEFORE`: rounds of earlier matches that we need. `COMMON`: a site needs this many rounds of all teams. */
const BEFORE = 15, COMMON = 300;
type Row = { map: string; date: string; site: string; won: number; traps: number[]; defenders: number; letters: string[]; game: string; team: string };
const input = loadPistol(), near = loadNear(input), held = loadNear(input, 'defend'), rows: Row[] = [];
for (const r of input.current) {
  const m = input.maps[r.map];
  if (!m) continue;
  const letters = lettersOf(m), { end } = liveRound(r, m);
  if (!r.winner || (end !== null && end <= AT)) continue;
  const i = near(r, AT).findIndex((n) => n >= TOGETHER);
  if (i < 0) continue;
  rows.push({ map: r.map, date: r.date, site: letters[i], won: Number(r.winner === r.attack.team), traps: letters.map((l) => setUpsAt(r, m, letters, l)),
    defenders: held(r, SEEN)[i], letters, game: r.game, team: r.defend.team });
}
const mean = (l: number[]) => l.reduce((a, x) => a + x, 0) / l.length, key = (r: Row) => `${r.map}|${r.site}`,
  usual = new Map([...Map.groupBy(rows, key)].map(([k, l]) => [k, { won: mean(l.map((r) => r.won)), n: l.length }]));
/** The slope of a line through the points, in percentage points for one more set-up, and its standard error. */
const slope = (l: { x: number; y: number }[]) => {
  const x = mean(l.map((p) => p.x)), y = mean(l.map((p) => p.y)), sxx = l.reduce((a, p) => a + (p.x - x) ** 2, 0), b = l.reduce((a, p) => a + (p.x - x) * (p.y - y), 0) / sxx,
    left = l.reduce((a, p) => a + (p.y - y - b * (p.x - x)) ** 2, 0) / (l.length - 2);
  return { points: +(100 * b).toFixed(1), error: +(100 * Math.sqrt(left / sxx)).toFixed(1), rounds: l.length };
};
const over = (r: Row) => r.won - usual.get(key(r))!.won, here = (r: Row) => r.traps[r.letters.indexOf(r.site)];
const byDefenders = [0, 1, 2, 3].map((n) => ({ defenders: n, traps: [0, 1, 2].map((k) => {
  const l = rows.filter((r) => Math.min(3, r.defenders) === n && Math.min(2, here(r)) === k);
  return { rounds: l.length, points: l.length ? +(100 * mean(l.map(over))).toFixed(1) : null };
}) }));
const later: { x: number; y: number }[] = [];
for (const l of Map.groupBy(rows, (r) => `${r.team}|${r.map}`).values()) for (const now of Map.groupBy(l, (r) => r.game).values()) {
  const past = l.filter((r) => r.date < now[0].date);
  if (past.length < BEFORE) continue;
  for (const r of now) if (usual.get(key(r))!.n > COMMON) later.push({ x: mean(past.map((p) => p.traps[r.letters.indexOf(r.site)])), y: over(r) });
}
const out = { rounds: rows.length, sameRound: slope(rows.map((r) => ({ x: here(r), y: over(r) }))), earlierMatches: slope(later), byDefenders };
writeFileSync(join(import.meta.dirname, '../public/results/set-up-check.json'), JSON.stringify(out));
console.dir(out, { depth: 5 });
