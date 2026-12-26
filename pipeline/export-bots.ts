// Writes the practice bots: one small file per team, map and side in public/results/bots/.
// Counts per player and match. No full routes and no round numbers, but one match is a small sample, so many counts are 1.
// Usage: npm run export:bots
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { toLog, type BotMatch, type BotTeam, type League, type Typical } from '../src/bots.ts';
import { ENOUGH } from '../src/round.ts';
import { loadSeen, mapData } from './bot-data.ts';

const OUT = join(import.meta.dirname, '../public/results/bots'),
  all = loadSeen().filter((s) => !s.map.includes('-before-')),
  seen = all.filter((s) => mapData.teams[s.team]);
mkdirSync(OUT, { recursive: true });
let bytes = 0, files = 0, biggest = 0;
for (const [key, list] of Map.groupBy(seen, (s) => `${s.team}-${s.map}-${s.side}`)) {
  const { team, map, side } = list[0], { near } = mapData.maps[map], abilities: string[] = [];
  const index = (a: string) => {
    const i = abilities.indexOf(a);
    return i >= 0 ? i : abilities.push(a) - 1;
  };
  const matches: BotMatch[] = [...Map.groupBy(list, (s) => s.game).values()].sort((
    a,
    b
  ) => b[0].date.localeCompare(a[0].date)).map((g, i) => ({
    id: `${g[0].date.slice(0, 10)}-${i}`,
    date: g[0].date.slice(0, 10),
    foe: g[0].foe.trim(),
    rounds: new Set(g.map((s) => s.round)).size,
    players: Object.fromEntries([...Map.groupBy(g, (s) => s.player)].map(([p, rounds]) => [
      p,
      toLog(rounds, near, index)
    ])),
  }));
  const text = JSON.stringify({ team, map, side, abilities, matches } satisfies BotTeam);
  writeFileSync(join(OUT, `${key}.json`), text);
  bytes += text.length;
  files++;
  biggest = Math.max(biggest, text.length);
}
for (const [key, list] of Map.groupBy(all, (s) => `${s.map}-${s.side}`)) {
  // Abilities go in a file of their own, for a bot whose agent is changed by hand. Rarely played agents are left out.
  const league: League = Object.fromEntries([...Map.groupBy(list, (s) => s.agent)].map(([a, rounds]) => [
    a,
    toLog(rounds.map((r) => ({ ...r, uses: [] })), mapData.maps[list[0].map].near, () => 0)
  ]));
  const abilities: string[] = [], index = (a: string) => {
    const i = abilities.indexOf(a);
    return i >= 0 ? i : abilities.push(a) - 1;
  };
  const typical: Typical = {
    abilities,
    uses: Object.fromEntries([...Map.groupBy(list, (s) => s.agent)].flatMap(([a, rounds]) => (rounds.length >= ENOUGH
      ? [[a, toLog(rounds, mapData.maps[list[0].map].near, index).uses]]
      : [])))
  };
  for (const [name, what] of [['everyone', league], ['agents', typical]] as const) {
    const text = JSON.stringify(what);
    writeFileSync(join(OUT, `${name}-${key}.json`), text);
    bytes += text.length;
    files++;
  }
}
console.log(`${files} files, ${Math.round(bytes / 1024)} KB together, the biggest ${Math.round(biggest / 1024)} KB`);
