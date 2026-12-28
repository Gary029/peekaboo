// Writes the counts for the match plan and the live helper. Usage: npm run export:live
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLOUD9_GC } from '../src/data.ts';
import { mapData } from './bot-data.ts';
import { countAlive, countLooks, countSigns, lettersOf, liveRound, meetings, movesOf, type LiveData } from './live.ts';
import { loadPistol } from './pistol-data.ts';
import { ownSpawn } from '../src/cards.ts';
import { counterOf } from '../src/counters.ts';
import { KNOWN, SAME } from '../src/site-choice.ts';
import { countOpen, countAlone, countPosts, countSetUps, countSites, countStand, loadNear, loadStanding } from './stand.ts';

const input = loadPistol(), { maps, lineups, fives } = input,
  near = loadNear(input),
  held = loadNear(input, 'defend'),
  standing = loadStanding(input, 'defend'),
  sites: NonNullable<LiveData['sites']> = {},
  stand: NonNullable<LiveData['stand']> = {},
  look: NonNullable<LiveData['look']> = { none: [0, 0], set: [0, 0] },
  out: LiveData = {
    signs: {},
    stand,
    sites,
    look,
    open: {},
    teams: {},
    alive: countAlive(input.current),
    meetings: {},
    moves: {},
    agents: {}
  };
const same = (game: string, team: string) => [
  ...(fives.get(`${game}|${team}`)?.keys() ?? [])
].filter((p) => lineups[team].includes(p)).length >= 3;
for (const [map, m] of Object.entries(maps)) {
  const letters = lettersOf(m),
    here = input.current.filter((r) => r.map === map),
    live = here.map((r) => liveRound(r, m));
  out.signs[map] = countLooks(live, letters);
  stand[map] = countStand(here, m, near);
  sites[map] = countSites(here, m, near, held);
  countSetUps(here, m, near, held, look);
  for (const team of input.teams) {
    const mine = live.filter((r) => r.team === team && same(r.game, team));
    const now = here.filter((r) => r.defend.team === team && lineups[team].filter((p) => fives.get(`${r.game}|${team}`)?.has(p)).length >= SAME),
      open = countOpen(now, here.filter((r) => r.defend.team !== team), m, held);
    if (open.rounds >= KNOWN) out.open![`${team}|${map}`] = open;
    if (mine.length) out.teams[`${team}|${map}`] = countSigns(mine, letters);
    for (const side of ['attack', 'defend'] as const) {
      const l = movesOf(
        here.filter((r) => same(r.game, team)),
        m,
        team,
        side,
        lineups[team],
        CLOUD9_GC,
        fives
      ).filter((v) => !ownSpawn(side, m.places[v.place].name));
      if (side === 'defend') for (const v of l) if (counterOf(v.ability)?.how === 'wait') {
        const theirs = here.filter((r) => r.defend.team === team && same(r.game, team)), alone = countAlone(theirs, m, v.player, v.ability, v.place, standing);
        if (alone !== null) { v.alone = alone; const posts = countPosts(theirs, m, v.player, v.ability, v.place, held); if (posts) v.posts = posts; }
      }
      if (l.length) out.moves[`${team}|${map}|${side}`] =
        [...Map.groupBy(l, (v) => v.player).values()].flatMap((x) => x.slice(0, 4));
    }
  }
}
for (const team of input.teams) if (team !== CLOUD9_GC) out.meetings[team] =
  meetings(input.all, CLOUD9_GC, team).filter((m) => !(m.map in maps) || input.current.some((r) => r.map === m.map
    && r.date.startsWith(m.date))); // an older layout of a map is another map
for (const p of lineups[CLOUD9_GC]) {
  const n = new Map<string, number>();
  for (const [k, five] of fives) if (k.endsWith(`|${CLOUD9_GC}`) && five.get(p)) n.set(
    five.get(p)!,
    (n.get(five.get(p)!) ?? 0) + 1
  );
  out.agents[p] = [...n].sort((a, b) => b[1] - a[1]);
}
const text = JSON.stringify(out);
writeFileSync(join(import.meta.dirname, '../public/results/live.json'), text);
console.log(`live.json: ${(text.length / 1024).toFixed(0)} KB`);
for (const [t, l] of Object.entries(out.meetings)) console.log(
  mapData.teams[t],
  l.map((x) => `${x.date} ${x.map} ${x.us}-${x.them}`).join(', ')
);
console.log(out.alive.before['5v4'], out.alive.before['4v5'], out.alive.after['3v3'], out.signs.pearl['25']['20']);
