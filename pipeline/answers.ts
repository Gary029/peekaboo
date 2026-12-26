// Aggregate only: round observations are transient and are never written to public results.
import { cellOf, mapVersion, type Grid } from './map-counts.ts';
import { nameMaps } from './watch.ts';
import { PLACED } from './plays.ts';
import { DEFENCE_ONLY } from '../src/cards.ts';
import type { Round } from './types.ts';

export type Observation = { id: string; team: string; won: boolean; answers: Set<string> };
export type Tally = { wins: number; rounds: number };
export type Answer = ({ kind: 'ability'; ability: string; place: number } | { kind: 'timing'; timing: string }) & {
  with: Tally;
  without: Tally
};
export type Side = 'attack' | 'defend';
export const opposite = (side: Side): Side => side === 'attack' ? 'defend' : 'attack';
export const roundId = (r: Round) => `${r.series}|${r.game}|${r.session}|${r.round}`;
export const gameId = (r: Round) => `${r.series}|${r.game}|${r.session}`;
export const fullBuy = (r: Round) => Number.isFinite(r.attack.loadout) && Number.isFinite(r.defend.loadout)
  && r.attack.loadout >= 19000 && r.defend.loadout >= 19000;
export const nameCheckMaps = (rounds: Round[], patch: (r: Round) => string) =>
  [...Map.groupBy(rounds, (r) => mapVersion(r.map, patch(r))).values()].flatMap((rs) => nameMaps(rs, patch));

/** Input coordinates have already been turned into map-view coordinates. */
export function answerKeys(r: Round, side: Side, grid: Grid, near: number[]): Set<string> {
  const first = Math.min(...r.kills.filter((k) => k.killer && k.killerTeam && k.killerTeam !== k.victimTeam
    && Number.isFinite(k.t) && k.t >= 0 && (r.end === null || k.t <= r.end)).map((k) => k.t));
  if (!Number.isFinite(first)) return new Set();
  const result = new Set([JSON.stringify(['timing', first < 15 ? 'before-15' : first < 30 ? '15-30' : 'after-30'])]);
  for (const c of r.casts) {
    if (c.team !== r[opposite(side)].team || !Number.isFinite(c.t) || c.t >= first) continue;
    const cell = cellOf(c, grid), place = cell === null ? -1 : near[cell];
    if (place !== undefined && place >= 0) result.add(JSON.stringify(['ability', c.ability, place]));
  }
  return result;
}

export function answerCounts(rs: Observation[], limit = 3): Answer[] {
  const totalWins = rs.reduce((n, r) => n + Number(r.won), 0), counts = new Map<string, Tally>();
  for (const r of rs) for (const key of r.answers) {
    const value = counts.get(key) ?? { wins: 0, rounds: 0 };
    value.rounds++;
    value.wins += Number(r.won);
    counts.set(key, value);
  }
  return [...counts].filter(([, withIt]) => withIt.rounds >= 10 && rs.length - withIt.rounds >= 10)
    .sort((a, b) => b[1].rounds - a[1].rounds || a[0].localeCompare(b[0])).slice(0, limit)
    .map(([key, withIt]) => {
      const [kind, value, place] = JSON.parse(key) as [string, string, number];
      const what = kind === 'ability' ? { kind: 'ability' as const, ability: value, place } : {
        kind: 'timing' as const,
        timing: value
      };
      return { ...what, with: withIt, without: { wins: totalWins - withIt.wins, rounds: rs.length - withIt.rounds } };
    });
}

export function choosePool(own: Observation[], others: Observation[], team: string): {
  pooled: boolean;
  rounds: Observation[]
} {
  if (own.length >= 15) return { pooled: false, rounds: own };
  const seen = new Set(own.map((r) => r.id)), rounds = [...own];
  for (const r of others) if (r.team !== team && !seen.has(r.id)) {
    seen.add(r.id);
    rounds.push(r);
  }
  return { pooled: true, rounds };
}

export const cohortKey = (map: string, side: Side, ability: string, place: number) => JSON.stringify([
  map,
  side,
  ability,
  place
]);
export const personalKey = (
  team: string,
  map: string,
  side: Side,
  player: string,
  agent: string,
  ability: string,
  place: number
) =>
  JSON.stringify([team, map, side, player, agent, ability, place]);
type Named = { grid: Grid; near: number[]; rounds: Round[] };

/** Count a round once per matching habit, even if the ability is cast more than once. */
export function indexRounds(named: Named, wanted?: Set<string>) {
  const cohorts = new Map<string, Observation[]>(), personal = new Map<string, Observation[]>();
  const add = (m: Map<string, Observation[]>, k: string, r: Observation) => {
    const a = m.get(k);
    if (a) a.push(r); else m.set(k, [r]);
  };
  const seenRounds = new Set<string>();
  for (const r of named.rounds) {
    const id = roundId(r);
    if (seenRounds.has(id)) throw new Error(`Duplicate round ${id}`);
    seenRounds.add(id);
    if (!r.attack.team || !r.defend.team || r.attack.team === r.defend.team || ![r.attack.team, r.defend.team].includes(
        r.winner ?? '') ||
      !fullBuy(r)) continue;
    for (const side of ['attack', 'defend'] as const) {
      const team = r[side].team, groups = new Set<string>(), people = new Set<string>();
      for (const c of r.casts) {
        if (c.team !== team || !c.player || !c.agent || !(PLACED.has(c.ability) || (side === 'defend'
          && DEFENCE_ONLY.has(c.ability)))) continue;
        const cell = cellOf(c, named.grid), place = cell === null ? -1 : named.near[cell];
        if (place === undefined || place < 0) continue;
        const key = cohortKey(r.map, side, c.ability, place);
        if (wanted && !wanted.has(key)) continue;
        groups.add(key);
        people.add(personalKey(team, r.map, side, c.player, c.agent, c.ability, place));
      }
      if (!groups.size) continue;
      const observation = {
        id,
        team,
        won: r.winner === r[opposite(side)].team,
        answers: answerKeys(r, side, named.grid, named.near)
      };
      for (const key of groups) add(cohorts, key, observation);
      for (const key of people) add(personal, key, observation);
    }
  }
  return { cohorts, personal };
}

/** Hold out whole series, splitting by eligible rounds; use all rounds to detect overlapping series. */
export function splitGames(
  rounds: Round[],
  endOf: (r: Round) => number = (r) => Date.parse(r.date) + (r.end ?? Infinity) * 1000,
  eligible: (r: Round) => boolean = () => true
) {
  const games = [...Map.groupBy(rounds, (r) => r.series).values()].map((rs) => ({
    rs,
    count: rs.filter(eligible).length,
    start: Math.min(...rs.map((r) => Date.parse(r.date))),
    end: Math.max(...rs.map(endOf))
  }))
    .sort((a, b) => a.start - b.start);
  if (games.some((g) => !Number.isFinite(g.start))) throw new Error('Invalid game date');
  const weighted = games.filter((g) => g.count > 0), target = weighted.reduce((n, g) => n + g.count, 0) * 0.6;
  let n = 0, at = 0;
  while (at < weighted.length - 1 && n + weighted[at].count <= target) n += weighted[at++].count;
  if (!at || at === weighted.length) throw new Error('Not enough games for a date split');
  const cutoff = weighted[at].start;
  return {
    earlier: games.filter((g) => g.start < cutoff && g.end < cutoff).flatMap((g) => g.rs),
    later: games.filter((g) => g.start >= cutoff).flatMap((g) => g.rs), cutoff: new Date(cutoff).toISOString()
  };
}

const delta = (a: Answer) => a.with.wins / a.with.rounds - a.without.wins / a.without.rounds;
const keyOf = (a: Answer) => a.kind === 'ability'
  ? JSON.stringify(['ability', a.ability, a.place])
  : JSON.stringify(['timing', a.timing]);

/** Best earlier association, measured unchanged on later matches. All values are proportions, not percentages. */
export function forwardCheck(earlier: Map<string, Observation[]>, later: Map<string, Observation[]>) {
  const paired: {
    map: string;
    earlier: number;
    later: number;
    answer: Answer;
    before: Observation[];
    rows: Observation[]
  }[] = [];
  for (const [key, before] of earlier) {
    const ranked = answerCounts(before, Infinity).sort((a, b) => delta(b) - delta(a)
      || keyOf(a).localeCompare(keyOf(b)));
    if (!ranked.length) continue;
    const rows = later.get(key) ?? [], next = answerCounts(rows, Infinity).find((a) => keyOf(a) === keyOf(ranked[0]));
    if (next) paired.push({
      map: key.startsWith('[') ? (JSON.parse(key) as string[])[0] : key,
      earlier: delta(ranked[0]),
      later: delta(next),
      answer: next,
      before,
      rows
    });
  }
  const mean = (f: (x: typeof paired[number]) => number) => paired.length ? paired.reduce((s, x) => s + f(x), 0)
    / paired.length : null;
  const laterMean = mean((x) => x.later);
  // Cluster influence by game: the same game can contribute many rounds and several habits.
  const games = new Map<string, number>();
  for (const x of paired) {
    const key = keyOf(x.answer),
      pw = x.answer.with.wins / x.answer.with.rounds,
      pn = x.answer.without.wins / x.answer.without.rounds;
    for (const r of x.rows) {
      const withIt = r.answers.has(key),
        part = withIt ? (Number(r.won) - pw) / x.answer.with.rounds : -(Number(r.won) - pn) / x.answer.without.rounds;
      const game = r.id.split('|').slice(0, -1).join('|');
      games.set(game, (games.get(game) ?? 0) + part / paired.length);
    }
  }
  const se = games.size > 1 ? Math.sqrt([...games.values()].reduce((s, x) => s + x * x, 0) * games.size / (games.size
    - 1)) : null;
  const testsByMap = Object.fromEntries([...Map.groupBy(paired, (x) => x.map)].map(([map, cases]) => [
    map,
    cases.length
  ]));
  return {
    tests: paired.length,
    testsByMap,
    earlierHabitRoundObservations: paired.reduce((n, x) => n + x.before.length, 0),
    laterHabitRoundObservations: paired.reduce((n, x) => n + x.rows.length, 0),
    earlierUniqueRounds: new Set(paired.flatMap((x) => x.before.map((r) => r.id))).size,
    laterUniqueRounds: new Set(paired.flatMap((x) => x.rows.map((r) => r.id))).size,
    earlier: mean((x) => x.earlier),
    later: laterMean,
    better: mean((x) => Number(x.later > 0)),
    lower: se === null ? null : Math.max(-1, laterMean! - 1.96 * se),
    upper: se === null ? null : Math.min(1, laterMean! + 1.96 * se)
  };
}
