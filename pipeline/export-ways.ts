// Writes public/results/ways.json: the ways into each site. Totals only, never one round or one walk. Usage: npm run export:ways
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DERIVED_DIR } from './paths.ts';
import { loadPistol } from './pistol-data.ts';
import type { Tracks } from './read-routes.ts';
import { countWays, type WayMap, type WayRound } from './ways.ts';
import type { WaysFile } from './ways-types.ts';

const input = loadPistol(), keyOf = (r: { game: string; session: number; round: number }) => `${r.game}|${r.session}|${r.round}`,
  rounds = new Map(input.current.filter((r) => r.map in input.maps).map((r) => [keyOf(r), r])), list = new Map<string, WayRound[]>(),
  five = (game: string, team: string) => [...(input.fives.get(`${game}|${team}`)?.keys() ?? [])];
for (const f of readdirSync(join(DERIVED_DIR, 'routes')).filter((x) => x.endsWith('.json')).sort()) for (const t of
  JSON.parse(readFileSync(join(DERIVED_DIR, 'routes', f), 'utf8')) as Tracks[]) {
  const r = rounds.get(keyOf(t));
  if (r) list.set(r.map, [...list.get(r.map) ?? [], { r, tracks: t.tracks, attackers: five(r.game, r.attack.team), defenders: five(r.game, r.defend.team) }]);
}
const out: WaysFile = { about: 'Ways into each site, counted from past rounds of all teams. Names are the nearest label on the map.', sites: {}, foes: {} };
for (const [map, l] of [...list].sort(([a], [b]) => a.localeCompare(b))) {
  const x = countWays(l, input.maps[map] as WayMap, l.map((y) => y.r), input.teams, input.lineups);
  Object.assign(out.sites, x.sites);
  Object.assign(out.foes, Object.fromEntries(Object.entries(x.foes).sort(([a], [b]) => a.localeCompare(b))));
}
writeFileSync(join(import.meta.dirname, '../public/results/ways.json'), `${JSON.stringify(out)}\n`);
for (const [k, s] of Object.entries(out.sites)) {
  const p = input.maps[k.split('|')[0]].places;
  console.log(`${k}: ${s.rounds} rounds. ${s.ways.map((w) => `${w.steps.map((i) => p[i].name).join(' > ')} ${Math.round(100 * w.share)}% ${w.t}s`).join(' | ')} | one way ${s.split.one} more ${s.split.more}`);
}
