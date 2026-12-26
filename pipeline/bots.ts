// Where players stood every five seconds, and how surprised a set of counts is by a later round.
import { STEP, STEPS, type Walk } from '../src/bots.ts';

/** The cell at each step, from `[t, x, y, ...]`. A position is good for `stale` seconds, because the feed only sends changes. */
export function walk(
  track: number[],
  cell: (x: number, y: number) => number | null,
  outAt = Infinity,
  stale = 12
): Walk {
  const out: Walk = [];
  for (let s = 0; s < STEPS; s++) {
    const t = s * STEP;
    let at = -1;
    for (let i = 0; i < track.length && track[i] <= t + 0.5; i += 3) at = i;
    out.push(at < 0 || t >= outAt || t - track[at] > stale ? null : cell(track[at + 1], track[at + 2]));
  }
  return out;
}

export type Counts = Map<number, number>;
export const total = (m: Counts | undefined) => (m ? [...m.values()].reduce((a, b) => a + b, 0) : 0);
export const add = (m: Counts, k: number, n = 1) => m.set(k, (m.get(k) ?? 0) + n);

/** How many times each place was used at each step. */
export function placesAt(walks: Walk[], near: number[]): Counts[] {
  const out = Array.from({ length: STEPS }, () => new Map<number, number>());
  for (const w of walks) w.forEach((c, s) => { if (c !== null) add(out[s], near[c]); });
  return out;
}

/** The chance of a place: this player's own past, leaning on other teams' players when there is little of it. */
export function chance(own: Counts | undefined, league: Counts, place: number, places: number, lean = 8): number {
  const base = ((league.get(place) ?? 0) + 0.5) / (total(league) + 0.5 * places);
  return ((own?.get(place) ?? 0) + lean * base) / (total(own) + lean);
}
