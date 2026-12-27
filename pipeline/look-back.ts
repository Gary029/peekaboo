// A past match next to what Peekaboo would have said the day before. Pure functions, so tests can feed made-up rounds.
// The habits come from the app's own rule (`findHabits` in src/cards.ts), fed only with rounds from earlier dates.
import {
  addRound,
  emptyCounts,
  lineups,
  makeGrid,
  nameCells,
  outline,
  summarise,
  type Counts,
  type Grid,
  type Lineups
} from './map-counts.ts';
import { findHabits, type Habit } from '../src/cards.ts';
import type { MapData, Row } from '../src/data.ts';
import type { Point, Round } from './types.ts';

import { hideFew, lastMatch, MIN_LAST, type LastMatch } from '../src/last-match.ts';
import { verdict, type LookBackEntry, type Uses } from '../src/look-back-logic.ts';

export const CELL = 400, OUTLINE_MIN = 25, MAX_HABITS = 5;

const days = new WeakMap<Round[], Map<string, string>>();

/** The day each match started. Every round has its own time, so a match that runs past midnight would otherwise put
 * its own first rounds "before" itself. Two matches on the same day are never "earlier" than each other. */
export function startDays(rounds: Round[]): Map<string, string> {
  let m = days.get(rounds);
  if (!m) {
    days.set(rounds, (m = new Map()));
    for (const r of rounds) {
      const d = r.date.slice(0, 10), was = m.get(r.game);
      if (!was || d < was) m.set(r.game, d);
    }
  }
  return m;
}

/** The team's latest match among these rounds: the game with the latest start, or null if it never played. */
export function latestGame(rounds: Round[], team: string): { game: string; day: string; opponent: string } | null {
  let best: Round | null = null;
  for (const r of rounds) if ((r.attack.team === team || r.defend.team === team) && (!best || r.date > best.date
    || (r.date === best.date && r.game > best.game))) best = r;
  if (!best) return null;
  return {
    game: best.game,
    day: startDays(rounds).get(best.game)!,
    opponent: best.attack.team === team ? best.attack.name : best.defend.name
  };
}

/** The players of the team's most recent match before `before` (any map), as the app's line-up would have been then. */
export function lineupBefore(rounds: Round[], team: string, before: string): string[] {
  const started = startDays(rounds),
    earlier = rounds.filter((r) => started.get(r.game)! < before && (r.attack.team === team || r.defend.team === team));
  if (!earlier.length) return [];
  const last = earlier.reduce((a, b) => (b.date > a.date || (b.date === a.date && b.game > a.game) ? b : a));
  return [...(lineups(earlier.filter((r) => r.game === last.game)).get(`${last.game}|${team}`)?.keys() ?? [])];
}

type Geometry = { g: Grid; near: number[] };

/** Cells and place names worked out the same way as the map view, from the given rounds only. */
export function geometry(rounds: Round[], places: Point[]): Geometry {
  const g = makeGrid(rounds.flatMap((r) => [
    ...r.kills.flatMap((k) => [k.at, k.from].filter((p) => p !== null)),
    ...r.casts
  ]), CELL);
  return { g, near: nameCells(g, outline(rounds, g, OUTLINE_MIN), places).near };
}

const tallies = (m: Counts['rounds']) => Object.fromEntries([...m].map(([k, v]) => [
  k,
  [v.rounds, v.games.size] as [number, number]
]));

/** The part of map.json that `findHabits` reads, built from these rounds only. `skip` takes one player's rounds for other
 * teams out of the league, so a player is never compared with themself on an older team. */
export function mapData(
  c: Counts,
  league: Counts,
  near: number[],
  map: string,
  placeNames: string[],
  team: string,
  lineup: string[],
  placed: string[],
  skip?: string
): MapData {
  const split = (k: string) => k.split('|');
  const abilities: Row[] = [...c.abilities].filter(([k]) => split(k)[0] === team).map(([k, cells]) => {
    const s = summarise(cells, near), [t, m, side, player, agent, what] = split(k);
    return [t, m, side, player, agent, what, s.cells, s.places, s.total];
  });
  const sums = new Map<string, Map<number, number>>(), rounds = new Map<string, number>();
  for (const [k, cells] of league.abilities) {
    const [t, m, side, player, agent, ability] = split(k);
    if (m !== map || (skip && player === skip && t !== team)) continue;
    const key = `${m}|${side}|${agent}|${ability}`, flat = summarise(cells, near).places;
    let s = sums.get(key);
    if (!s) sums.set(key, (s = new Map()));
    for (let i = 0; i < flat.length; i += 3) s.set(flat[i], (s.get(flat[i]) ?? 0) + flat[i + 1]);
  }
  for (const [k, v] of league.agentRounds) {
    const [, m, side, agent] = split(k);
    if (m === map) rounds.set(`${m}|${side}|${agent}`, (rounds.get(`${m}|${side}|${agent}`) ?? 0) + v.rounds);
  }
  if (skip) for (const [k, v] of league.playerRounds) {
    const [t, m, side, player, agent] = split(k);
    if (m === map && player === skip && t !== team && agent) rounds.set(
      `${m}|${side}|${agent}`,
      (rounds.get(`${m}|${side}|${agent}`) ?? 0) - v.rounds
    );
  }
  const leagueOut: MapData['league'] = {};
  for (const [key, s] of sums) leagueOut[key] =
    { rounds: rounds.get(split(key).slice(0, 3).join('|')) ?? 0, places: [...s].sort((a, b) => a[0] - b[0]).flat() };
  return {
    minRounds: 15,
    bands: [],
    placed,
    players: {},
    spans: {},
    operator: [],
    teams: { [team]: team },
    lineup: { [team]: lineup },
    maps: {
      [map]: {
        name: map,
        label: map,
        cell: CELL,
        cols: 0,
        rows: 0,
        outline: [],
        near,
        next: [],
        places: placeNames.map((name) => ({ name, kind: '', col: 0, row: 0 }))
      }
    },
    rounds: tallies(c.rounds),
    agentRounds: tallies(c.agentRounds),
    playerRounds: tallies(c.playerRounds),
    league: leagueOut,
    abilities,
  };
}

/** What Peekaboo would have listed before the match, in the order the screen shows them (clearest gap first), at most five.
 * Each player is checked against a league without their own rounds for other teams; the rule itself is `findHabits`. */
export function habitsBefore(
  earlier: Round[],
  geo: Geometry,
  map: string,
  placeNames: string[],
  team: string,
  lineup: string[],
  placed: string[]
): Habit[] {
  const everyone = new Set(earlier.flatMap((r) => [r.attack.team, r.defend.team])), played: Lineups = lineups(earlier);
  const c = emptyCounts(), league = emptyCounts();
  for (const r of earlier) {
    addRound(c, r, geo.g, new Set([team]), played);
    addRound(league, r, geo.g, everyone, played);
  }
  const placedSet = new Set(placed),
    app = (a: Habit, b: Habit) => Number(placedSet.has(b.ability)) - Number(placedSet.has(a.ability)) || b.gap - a.gap;
  const all = lineup.flatMap((p) => findHabits(
    mapData(c, league, geo.near, map, placeNames, team, [p], placed, p),
    team,
    map
  ));
  // Pe sorts findHabits' list by gap; a stable sort keeps findHabits' own order for ties.
  return all.sort(app).sort((a, b) => b.gap - a.gap).slice(0, MAX_HABITS);
}

/** What the player did in the match itself, or null if they did not play that agent on that side. */
export function after(game: Round[], geo: Geometry, team: string, h: Habit): Uses | null {
  const c = emptyCounts();
  for (const r of game) addRound(c, r, geo.g, new Set([team]), lineups(game));
  const base = `${team}|${h.map}|${h.side}|${h.player}|${h.agent}`, played = c.playerRounds.get(base);
  if (!played) return null;
  const cells = c.abilities.get(`${base}|${h.ability}`), flat = cells ? summarise(cells, geo.near).places : [];
  let uses = 0;
  for (let i = 0; i < flat.length; i += 3) if (flat[i] === h.place) uses = flat[i + 1];
  return { uses, rounds: played.rounds };
}

/** The whole look-back for one opponent on one map. `rounds` is every round of this map version (any date); `everywhere`
 * is every round on every map, only used for the line-up. Nothing from the match day or later reaches the habits. */
export function lookBack(
  rounds: Round[],
  everywhere: Round[],
  team: string,
  map: string,
  places: Point[],
  placeNames: string[],
  players: Record<string, string>,
  placed: string[]
): LookBackEntry | null {
  const latest = latestGame(rounds, team);
  if (!latest) return null;
  const started = startDays(rounds),
    earlier = rounds.filter((r) => started.get(r.game)! < latest.day),
    game = rounds.filter((r) => r.game === latest.game);
  const entry: LookBackEntry = { date: latest.day, opponent: latest.opponent, habits: [] };
  if (!earlier.length) return entry;
  const geo = geometry(earlier, places), lineup = lineupBefore(everywhere, team, latest.day);
  entry.habits = habitsBefore(earlier, geo, map, placeNames, team, lineup, placed).map((h) => {
    const did = after(game, geo, team, h), known = {
      side: h.side,
      player: players[h.player] ?? h.player,
      agent: h.agent,
      ability: h.ability,
      place: placeNames[h.place],
      before: { uses: h.n, rounds: h.rounds, matches: h.played, seen: h.games },
      others: +h.usual.toFixed(3),
      othersRounds: h.others
    };
    return {
      ...known,
      after: did && { uses: hideFew(did.uses), rounds: did.rounds },
      word: verdict({ ...known, after: did })
    };
  });
  return entry;
}

/** One of today's habits in the latest match where the player had at least five rounds of that agent on that side. */
export function newest(rounds: Round[], geo: Geometry, h: Habit): LastMatch | null {
  const did = perMatch(rounds, geo, h).find((x) => x.rounds >= MIN_LAST);
  return did ? lastMatch(did.date, did.uses, did.rounds, h.n / h.rounds, h.usual) : null;
}

/** The habit in every match where the player had that agent on that side, newest first. Exact numbers: hide the small ones. */
export function perMatch(rounds: Round[], geo: Geometry, h: Habit): (Uses & { date: string; against: string })[] {
  const started = startDays(rounds), side = h.side as 'attack' | 'defend', games = [...Map.groupBy(
    rounds.filter((r) => r[side].team === h.team),
    (r) => r.game
  ).values()].map((g) => ({ g, at: g.reduce((a, r) => (r.date > a ? r.date : a), '') })).sort((a, b) => b.at.localeCompare(
    a.at));
  return games.flatMap(({ g }) => {
    const did = after(g, geo, h.team, h);
    return did ? [{ ...did, date: started.get(g[0].game)!.slice(0, 10), against: g[0][side === 'attack' ? 'defend' : 'attack'].name }] : [];
  });
}
