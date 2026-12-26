// What a team usually does, one line per round: where it plants, how fast, who takes the first fight, where players stand
// when the round opens, and who holds the Operator. Pure functions, so tests can feed made-up rounds.
import { blended } from '../src/cards.ts';
import type { SideName } from './map-counts.ts';
import type { Point, Round } from './types.ts';

export type Kind = 'site' | 'pace' | 'first' | 'stand' | 'op';
/** `who` is a player, or empty for the whole team. `choice` is what they did in this round; empty means it did not happen. */
export type Seen = {
  kind: Kind;
  map: string;
  side: SideName;
  team: string;
  who: string;
  agent: string;
  choice: string;
  game: string;
  date: string;
  round: number
};
/** What the app shows, and what the check tests. */
export const MIN_ROUNDS = 15, MIN_GAMES = 2, MIN_GAP = 0.1;
export const pace = (t: number) => (t < 35 ? 'fast' : t < 65 ? 'middle' : 'slow');

/** `players` are the five who played this match on each team, with their agents. `site` names the site of a plant. */
export function usualOf(r: Round, players: (team: string) => Map<string, string>, site: (p: Point) => string): Seen[] {
  const out: Seen[] = [],
    add = (kind: Kind, side: SideName, choice: string, who = '', agent = '') => out.push({
      kind,
      map: r.map,
      side,
      team: r[side].team,
      who,
      agent,
      choice,
      game: r.game,
      date: r.date,
      round: r.round
    });
  if (r.plant) {
    add('site', 'attack', site(r.plant));
    add('pace', 'attack', pace(r.plant.t));
  }
  const first = [...r.kills].sort((a, b) => a.t - b.t).find((k) => k.t >= 0 && k.killer && k.killerTeam
    !== k.victimTeam);
  for (const side of ['attack', 'defend'] as const) {
    const team = r[side].team,
      holds = new Set(r.operator.filter((o) => o.team === team && o.t >= 0).map((o) => o.player));
    for (const [p, agent] of players(team)) {
      if (first) add('first', side, first.killer === p || first.victim === p ? 'yes' : '', p, agent);
      add('op', side, holds.has(p) ? 'yes' : '', p, agent);
    }
  }
  return out;
}

export type Usual = {
  choice: string;
  n: number;
  rounds: number;
  games: number;
  played: number;
  usual: number;
  others: number
};

/** The most common choices of one team or player, next to other teams. `mine` and `others` are rounds of the same kind, map and side. */
export function usually(mine: Seen[], others: Seen[]): Usual[] {
  const played = new Set(mine.map((s) => s.game)).size;
  return [...Map.groupBy(mine.filter((s) => s.choice), (s) => s.choice)].map(([choice, same]) => ({
    choice, n: same.length, rounds: mine.length, games: new Set(same.map((s) => s.game)).size, played,
    usual: others.length ? others.filter((s) => s.choice === choice).length / others.length : 0, others: others.length,
  })).sort((a, b) => b.n - a.n || a.choice.localeCompare(b.choice));
}

/** How far this team is from the others, after few rounds are pulled towards the usual rate. */
export const gapOf = (u: Usual) => blended(u.n, u.rounds, u.usual) - u.usual;
