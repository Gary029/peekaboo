// What an opponent does later in a round: abilities that usually come 20 seconds in or more, and not at the start.
// Few teams have such a habit, so most calls get no line. The counts are small: the line says how many rounds.
import type { LiveData, Move } from '../pipeline/live.ts';
import { nice } from './cards.ts';
import type { MapData } from './data.ts';
import { inCast, type Cast } from './match-plan.ts';

/** Their abilities whose usual moment is this late, in at least a quarter of ten rounds or more, and five times at least. */
export const LATE = 20, LATE_ROUNDS = 10, LATE_SEEN = 5, LATE_SHARE = 0.25;
export function laterMoves(live: LiveData, team: string, map: string, side: 'attack' | 'defend', cast?: Cast): Move[] {
  return (live.moves[`${team}|${map}|${side}`] ?? []).filter((m) => m.t[1] >= LATE && m.rounds >= LATE_ROUNDS && m.n >= LATE_SEEN && m.n / m.rounds >= LATE_SHARE && inCast(cast, m))
    .sort((a, b) => b.n / b.rounds - a.n / a.rounds);
}
/** One or two sentences for a call. `site`: only what comes near the site we go to, or every site for our defence. */
export function laterText(d: MapData, live: LiveData, team: string, map: string, side: 'attack' | 'defend', site: string | null, cast?: Cast): string {
  const places = d.maps[map].places, l = laterMoves(live, team, map, side, cast).filter((m) => !site || places[m.place].name.startsWith(`${site[0]} `)).slice(0, 2);
  // The same clock as the call: what the game shows, counting down from 1:40.
  const clock = (s: number) => { const left = Math.max(0, 100 - Math.round(s)); return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; };
  return l.map((m) => `${m.n / m.rounds >= 0.5 ? 'Often' : 'Sometimes'} ${d.players[m.player] ?? m.player}'s ${nice(m.ability)} at ${places[m.place].name}, between ${clock(m.t[0])} and ${clock(m.t[2])} on the clock (${m.n} of ${m.rounds} rounds).`).join(' ');
}
