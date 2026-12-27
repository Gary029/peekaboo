// Exact spots for our own abilities. The coach chooses them: the match data shows where a player stood, not where a smoke landed.
import { nice, type Card } from './cards.ts';
import type { MapData, MapInfo } from './data.ts';
import { weAttack } from './match-plan.ts';

/** `call` counts from 0. `cell` is a square of the map. */
export type Spot = { call: number; cell: number; player: string; name: string; ability: string; when: string; place: string };
export const MAX_SPOTS = 4;
export const WHEN = { attack: ['before we go in', 'when we go in', 'after the plant'], defend: ['at the start', 'when they come'] };
export const whenFor = (c: Card) => WHEN[weAttack(c.title) ? 'attack' : 'defend'];

export const spotCard = (d: MapData, map: string, s: Pick<Spot, 'call' | 'cell' | 'player' | 'ability' | 'when'>): Card => {
  const g = d.maps[map];
  return {
    kind: 'spot',
    title: `${d.players[s.player] ?? s.player}: ${nice(s.ability)} on ${g.places[g.near[s.cell]].name}`,
    detail: s.when,
    habit: ['spot', s.call, s.cell, s.player, s.ability].join('|')
  };
};
/** A plan can come from a link, so a spot that is not on this map is left out. */
export function spotsOf(d: MapData, map: string, cards: Card[]): Spot[] {
  const g = d.maps[map];
  return !g ? [] : cards.flatMap((c) => {
    const [kind, call, cell, player, ability] = c.habit.split('|'), at = Number(cell), n = Number(call);
    if (c.kind !== 'spot' || kind !== 'spot' || !ability || !Number.isInteger(n) || !g.outline.includes(at) || !g.places[g.near[at]]) return [];
    return [{ call: n, cell: at, player, name: d.players[player] ?? 'A player', ability, when: c.detail, place: g.places[g.near[at]].name }];
  });
}
/** "Dark cover on C Long, before we go in". */
export const spotText = (s: Spot, who = false) => `${who ? `${s.name}: ` : ''}${nice(s.ability)} on ${s.place}${s.when && `, ${s.when}`}`;
/** The closest square of the map to a tap, or null when the tap is far outside. */
export function cellAt(g: MapInfo, x: number, y: number): number | null {
  let best: number | null = null, far = 2.5;
  for (const c of g.outline) {
    const away = Math.hypot(c % g.cols + 0.5 - x, Math.floor(c / g.cols) + 0.5 - y);
    if (away < far) [best, far] = [c, away];
  }
  return best;
}
export const cellOfPlace = (g: MapInfo, place: number) => cellAt(g, g.places[place].col, g.places[place].row);
