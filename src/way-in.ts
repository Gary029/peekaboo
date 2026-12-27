// The way into the site for each of our attack calls: the one teams take most, until the coach chooses another.
// The counts say what is usual. They do not say what is best.
import type { LiveData } from '../pipeline/live.ts';
import type { Way, WaysFile } from '../pipeline/ways-types.ts';
import type { Card } from './cards.ts';
import type { MapData } from './data.ts';
import { moveText } from './live-logic.ts';
import { OURS, splitDo, weAttack } from './match-plan.ts';
import { siteIn } from './sites.ts';

/** `call` counts from 0. `from` is the last place before the site. */
export type WayIn = { call: number; site: string; place: number; from: string; names: string[]; steps: number[]; line: Way['line']; share: number; rounds: number; t: number; chosen: boolean };
/** Pearl's labels lie a few squares beside the real places, so there we name only the last one. */
const LOOSE = new Set(['pearl']);
/** C Cubby is a corner on C Long. Its label is the nearest one, but everybody calls that way C Long. */
const CALLED: Record<string, string> = { 'haven|C Cubby': 'C Long' };
export const placeCalled = (d: MapData, map: string, i: number): string => { const n = d.maps[map].places[i]?.name ?? ''; return CALLED[`${map}|${n}`] ?? n; };
export const NO_WAY = 'none';

export function waysTo(d: MapData, ways: WaysFile | null, map: string, site: string): Omit<WayIn, 'call' | 'chosen'>[] {
  const s = ways?.sites[`${map}|${site}`], p = d.maps[map]?.places;
  return !s || !p ? [] : s.ways.flatMap((w) => {
    const names = w.steps.map((i) => placeCalled(d, map, i)).filter(Boolean);
    return names.length ? [{ site, place: w.steps.at(-1)!, from: names.at(-1)!, names: LOOSE.has(map) ? names.slice(-1) : names, steps: w.steps, line: w.line, share: w.share, rounds: s.rounds, t: w.t }] : [];
  });
}
/** The site of a call in which we attack. The leader's name does not matter here. */
export const siteOfCall = (c: Card): string | null => (c.title.trim() && weAttack(c.title) ? siteIn(splitDo(c.detail)[0]) : null);
const pathCard = (cards: Card[], call: number, site: string) => cards.find((c) => c.kind === 'spot' && c.habit.startsWith(`path|${call}|${site}|`))?.habit.split('|')[3];

/** A coach's own words get no way from us: they may already name one. */
export function wayOf(d: MapData, ways: WaysFile | null, map: string, calls: Card[], cards: Card[], call: number): WayIn | null {
  const c = calls[call], site = c && siteOfCall(c);
  if (!site) return null;
  const all = waysTo(d, ways, map, site), chosen = pathCard(cards, call, site),
    ours = OURS.test(splitDo(c.detail)[0].replace(/^.{1,40}? leads\. /, ''));
  const way = chosen === undefined ? (ours ? all[0] : undefined) : all.find((w) => String(w.place) === chosen);
  return way ? { ...way, call, chosen: chosen !== undefined } : null;
}
export const wayCard = (d: MapData, map: string, call: number, site: string, place: number | null): Card => ({
  kind: 'spot', title: place === null ? `Call ${call + 1}: no way named` : `Call ${call + 1}: in from ${placeCalled(d, map, place)}`, detail: '',
  habit: ['path', call, site, place ?? NO_WAY].join('|')
});
export const isWayCard = (c: Card, call: number) => c.kind === 'spot' && c.habit.startsWith(`path|${call}|`);

/** "C Lobby, then C Cubby, onto C Site". */
export const wayText = (w: Pick<WayIn, 'names' | 'site'>) => `${w.names.join(', then ')}, onto ${w.site}`;
export const wayProof = (w: WayIn) => `${w.chosen ? 'Your coach chose this way. ' : ''}${Math.round(100 * w.share)}% of attackers came this way, in ${w.rounds.toLocaleString('en-GB')} rounds in which three or more reached ${w.site} (all teams). It is the ${
  w.chosen ? 'share' : 'usual way'}, not a tested best one.`;
/** What we counted of theirs along the way: an ability first, else somebody standing there early. */
export function onWay(d: MapData, live: LiveData, ways: WaysFile | null, team: string, map: string, w: WayIn): string {
  const [m] = (live.moves[`${team}|${map}|defend`] ?? []).filter((x) => w.steps.includes(x.place) && x.n >= 5).sort((a, b) => b.n / b.rounds - a.n / a.rounds),
    early = ways?.foes[`${team}|${map}`]?.early, [at] = (early?.places ?? []).filter(([i]) => i === w.place);
  return [m && `On this way: ${moveText(d, map, m)}, ${m.n} of ${m.rounds} rounds.`,
    at && early && `One of them was at ${placeCalled(d, map, at[0])} early in ${at[1]} of ${early.rounds} rounds.`].filter(Boolean).join(' ');
}
