// Loads rounds on supported maps as "what they usually do" lines. Shared by the export and the check.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STEP } from '../src/bots.ts';
import { loadSeen, mapData } from './bot-data.ts';
import { baseMap, forMap, lineups, MAPS, publishableMap, turn } from './map-counts.ts';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { PLACES } from './places.ts';
import { usualOf, type Seen } from './usual.ts';
import type { Point, SeriesResult } from './types.ts';

/** Seconds into the round when we note where a player stands: the barriers are down and nobody has gone far. */
export const OPENING = 2 * STEP;
/** The agents one team played in one match. */
export type Comp = { game: string; team: string; map: string; date: string; agents: string[] };

export function loadUsual(): { seen: Seen[]; fives: Map<string, Set<string>>; comps: Comp[] } {
  const info = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
    === 'True').map((g) => [`${g.game_id}|${g.session}`, g]));
  const dir = join(DERIVED_DIR, 'rounds'),
    seen: Seen[] = [],
    fives = new Map<string, Set<string>>(),
    comps: Comp[] = [];
  for (const f of readdirSync(dir)) {
    const rounds = (JSON.parse(readFileSync(
      join(dir, f),
      'utf8'
    )) as SeriesResult).rounds.filter((r) => MAPS.includes(r.map)
      && info.has(`${r.game}|${r.session}`)).map((r) => forMap(
      r,
      info.get(`${r.game}|${r.session}`)!.patch
    )).filter((r) => publishableMap(r.map));
    const who = lineups(rounds);
    for (const [k, v] of who) {
      fives.set(k, new Set(v.keys()));
      const [game, team] = k.split('|'), r = rounds.find((x) => x.game === game)!;
      comps.push({ game, team, map: r.map, date: r.date, agents: [...v.values()].filter(Boolean).sort() });
    }
    for (const r of rounds) {
      const sites = PLACES[baseMap(r.map)].filter((p) => p.kind === 'site').map(turn),
        far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
      for (const s of usualOf(
        r,
        (t) => who.get(`${r.game}|${t}`) ?? new Map(),
        (p) => sites.reduce((a, b) => (far(b, p) < far(a, p) ? b : a)).name
      )) seen.push(s);
    }
  }
  for (const s of loadSeen()) {
    const c = s.walk[OPENING / STEP];
    if (c === null || c === undefined) continue;
    seen.push({
      kind: 'stand',
      map: s.map,
      side: s.side,
      team: s.team,
      who: s.player,
      agent: s.agent,
      choice: mapData.maps[s.map].places[mapData.maps[s.map].near[c]].name,
      game: s.game,
      date: s.date,
      round: s.round
    });
  }
  return { seen, fives, comps };
}
