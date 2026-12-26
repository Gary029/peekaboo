// Writes public/results/watch.json: Boo's rounds to watch for each 2026 opponent, and how Cloud9 GC's habits went (Pe).
// Cloud9 confirmed that a demo may show data points like these: cloud9.devpost.com/forum_topics/46045
// Run after export:map. Usage: npm run export:watch
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { PLACES } from './places.ts';
import { PLACED } from './plays.ts';
import { cellOf, lineups, MAPS, mapVersion, publishableMap } from './map-counts.ts';
import { chance, fair, nameMaps, playsIn, surprise, winLine, winTable, type Play } from './watch.ts';
import { CLOUD9_GC, type MapData, type WatchData, type WatchRound } from '../src/data.ts';
import { findHabits, ownSpawn } from '../src/cards.ts';
import type { Round, SeriesResult } from './types.ts';

const OUT = join(import.meta.dirname, '../public/results'), RARE = 0.06, MIN_USES = 15, LIST = 10;
const map: MapData = JSON.parse(readFileSync(join(OUT, 'map.json'), 'utf8'));
const info = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
  === 'True').map((g) => [`${g.game_id}|${g.session}`, g]));
const dir = join(DERIVED_DIR, 'rounds'), idOf = (r: Round) => `${r.game}|${r.session}`;
const all = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(
  join(dir, f),
  'utf8'
)) as SeriesResult).rounds.filter((r) => info.has(idOf(r))));
const table = winTable(all), result: WatchData = { rare: RARE, lists: {}, wins: {} };

for (const m of nameMaps(
  all.filter((r) => MAPS.includes(r.map) && publishableMap(mapVersion(r.map, info.get(idOf(r))!.patch))),
  (r) => info.get(idOf(r))!.patch
)) {
  if (m.map.includes('-before-')) continue;
  const plays = m.rounds.flatMap((r) => playsIn(r, m)),
    byPlace = Map.groupBy(plays, (p) => p.where),
    places = PLACES[m.map].length;
  for (const team of Object.keys(map.teams)) {
    const now = new Set(map.lineup[team]), found: (WatchRound & { score: number })[] = [];
    for (const [, mine] of Map.groupBy(
      plays.filter((p) => p.team === team && now.has(p.player)),
      (p) => `${p.who}|${p.where}`
    )) for (const [game, here] of Map.groupBy(mine, (p) => p.round.game)) {
      // Judge each match by the player's other matches, so a new set-up is not hidden by its own rounds.
      const other = mine.filter((p) => p.round.game !== game);
      if (other.length < MIN_USES) continue;
      const everyone = byPlace.get(here[0].where)!.filter((p) => p.team !== team);
      for (const [place, same] of Map.groupBy(here, (p) => p.place)) {
        if (ownSpawn(here[0].side, map.maps[m.map].places[place].name)) continue;
        const own = other.filter((p) => p.place === place).length,
          them = everyone.filter((p) => p.place === place).length;
        const q = chance(own, other.length, them, everyone.length, places);
        if (q >= RARE) continue;
        // Area borders are approximate, so a spot within two squares of a usual one is not a surprise.
        const p = same.find((x) => other.filter((o) => near(o, x, m.grid.cols)).length / other.length <= RARE);
        if (!p) continue;
        const usual = [...Map.groupBy(other, (o) => o.place)].sort((a, b) => b[1].length - a[1].length)[0],
          g = info.get(idOf(p.round))!,
          foe = p.side === 'attack' ? p.round.defend : p.round.attack;
        const line = winLine(p.round, table, p.side);
        let turn = { t: 0, by: 0 };
        for (let i = 1; i < line.length - 1; i++) if (Math.abs(line[i][1] - line[i - 1][1]) > Math.abs(turn.by)) turn =
          { t: line[i][0], by: line[i][1] - line[i - 1][1] };
        found.push({
          id: `round|${p.round.game}|${p.round.round}|${p.player}|${p.ability}`,
          side: p.side,
          player: p.player,
          agent: p.agent,
          ability: p.ability,
          place,
          t: Math.round(p.t),
          date: p.round.date.slice(0, 10),
          foe: foe.name,
          number: Number(g.game_number),
          patch: g.patch,
          round: p.round.round,
          also: same.filter((x) => x.round.round !== p.round.round).map((x) => x.round.round),
          won: p.round.winner === team,
          chance: q,
          own,
          uses: other.length,
          games: new Set(other.map((o) => o.round.game)).size,
          others: them / everyone.length,
          usual: usual[0],
          usualShare: usual[1].length / other.length,
          line,
          turn,
          score: surprise(q),
        });
      }
    }
    // One entry per round. Traps and cameras come first: for smokes and recon we only know where the player stood.
    const rounds = new Set<string>(), key = (f: WatchRound) => f.id.split('|').slice(0, 3).join('|');
    result.lists[`${team}|${m.map}`] = fair(
      found.sort((a, b) => Number(PLACED.has(b.ability)) - Number(PLACED.has(a.ability)) || b.score - a.score
        || b.date.localeCompare(a.date)).filter((f) => !rounds.has(key(f)) && rounds.add(key(f))),
      (f) => f.player,
      LIST
    ).map(({ score: _, ...f }) => f);
  }
  // Pe: rounds won with and without each Cloud9 GC habit, for the same player, agent and side.
  const played = lineups(m.rounds);
  for (const h of findHabits(map, CLOUD9_GC, m.map)) {
    const w = { with: [0, 0] as [number, number], without: [0, 0] as [number, number] };
    for (const r of m.rounds) {
      if (r[h.side as 'attack' | 'defend'].team !== CLOUD9_GC || played.get(`${r.game}|${CLOUD9_GC}`)?.get(h.player)
        !== h.agent) continue;
      const used = r.casts.some((c) => {
        if (c.player !== h.player || c.ability !== h.ability) return false;
        const cell = cellOf(c, m.grid);
        return cell !== null && m.near[cell] === h.place;
      });
      const s = used ? w.with : w.without;
      s[1]++;
      if (r.winner === CLOUD9_GC) s[0]++;
    }
    result.wins[h.id] = w;
  }
}

function near(a: Play, b: Play, cols: number) {
  return Math.max(
    Math.abs((a.cell % cols) - (b.cell % cols)),
    Math.abs(Math.floor(a.cell / cols) - Math.floor(b.cell / cols))
  ) <= 2;
}

const text = JSON.stringify(result);
writeFileSync(join(OUT, 'watch.json'), text);
console.log(`watch.json: ${(text.length / 1024).toFixed(0)} KB`);
for (const [k, l] of Object.entries(result.lists)) {
  const [t, m] = k.split('|');
  console.log(`${map.teams[t]} ${m}: ${l.length}`);
  for (const x of l.slice(
    0,
    3
  )) console.log(`   ${x.date} vs ${x.foe} r${x.round}: ${map.players[x.player]} ${x.ability} ${map.maps[m].places[x.place].name} (usually ${map.maps[m].places[x.usual].name} ${Math.round(
    100 * x.usualShare)}%), ${x.own}/${x.uses} before, others ${Math.round(100 * x.others)}%, chance ${(100
    * x.chance).toFixed(1)}%, ${x.won ? 'won' : 'lost'}, also ${x.also.length}`);
}
for (const h of MAPS.flatMap((m) => findHabits(map, CLOUD9_GC, m))) console.log(
  map.players[h.player],
  h.ability,
  map.maps[h.map].places[h.place].name,
  h.side,
  JSON.stringify(result.wins[h.id])
);
