// Writes the practice bots: one small file per team, map and side in public/results/bots/.
// One match only holds what a player did in at least HIDE rounds: no walks, no routes, no round numbers. The other files hold everyone
// together, also without numbers under HIDE. pipeline/bot-files.test.ts checks the files.
// Usage: npm run export:bots
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ANYONE,
  hideSmall,
  thin,
  toLog,
  type BotMatch,
  type BotTeam,
  type League,
  type Typical
} from '../src/bots.ts';
import { ENOUGH } from '../src/round.ts';
import { loadSeen, mapData } from './bot-data.ts';

const OUT = join(import.meta.dirname, '../public/results/bots'),
  all = loadSeen().filter((s) => !s.map.includes('-before-')),
  seen = all.filter((s) => mapData.teams[s.team]);
mkdirSync(OUT, { recursive: true });
let bytes = 0, files = 0, biggest = 0;
/** A match that runs past midnight has one date: the day it started. */
const began = new Map<string, string>();
for (const s of seen) { const was = began.get(s.game); if (!was || s.date < was) began.set(s.game, s.date); }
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
    id: `${began.get(g[0].game)!.slice(0, 10)}-${i}`,
    date: began.get(g[0].game)!.slice(0, 10),
    foe: g[0].foe.trim(),
    rounds: new Set(g.map((s) => s.round)).size,
    players: Object.fromEntries([...Map.groupBy(g, (s) => s.player)].map(([p, rounds]) => [
      p,
      hideSmall(toLog(rounds, near, index))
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
  const league: League = Object.fromEntries([
    ...[...Map.groupBy(list, (s) => s.agent)].filter(([, rounds]) => rounds.length >= ENOUGH),
    [ANYONE, list] as const
  ].map(([a, rounds]) => [
    a,
    { ...thin(toLog(rounds.map((r) => ({ ...r, uses: [] })), mapData.maps[list[0].map].near, () => 0)), agent: a }
  ]));
  const abilities: string[] = [], index = (a: string) => {
    const i = abilities.indexOf(a);
    return i >= 0 ? i : abilities.push(a) - 1;
  };
  const typical: Typical = {
    abilities,
    uses: Object.fromEntries([...Map.groupBy(list, (s) => s.agent)].flatMap(([a, rounds]) => (rounds.length >= ENOUGH
      ? [[a, thin(toLog(rounds, mapData.maps[list[0].map].near, index)).uses]]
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
