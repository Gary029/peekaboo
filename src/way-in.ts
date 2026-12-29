// The way into the site for each of our attack calls: the one teams take most, until the coach chooses another.
// The counts say what is usual. They do not say what is best.
import type { LiveData } from '../pipeline/live.ts';
import type { Way, WaysFile } from '../pipeline/ways-types.ts';
import { nice, type Card } from './cards.ts';
import type { MapData, UsualPerson } from './data.ts';
import { moveText } from './live-logic.ts';
import { coverFor, onlyOn, OURS, ownTool, splitDo, weAttack, type Cover, type Ours, inCast, type Cast } from './match-plan.ts';
import { holders } from './operator.ts';
import { siteIn, siteOfPlace } from './sites.ts';
import { lastNote, usualTitle } from './usual.ts';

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
/** The data leaves out places seen in fewer rounds than this (pipeline/ways.ts), so a missing count is not a zero. */
const HIDDEN = 5;
/** Where one of their players was seen most with the Operator on this side. */
export const operatorSpot = (d: MapData, team: string, map: string, x: UsualPerson): number | null => operatorSeen(d, team, map, x)?.place ?? null;
/** The same place with its counts: seen there in `at` of the `n` rounds with an Operator in that part of the round, on the agent they play. */
export function operatorSeen(d: MapData, team: string, map: string, x: UsualPerson): { place: number; at: number; n: number; when: string } | null {
  const [b] = holders(d, `${team}|${map}|${x.side}`, d.bands.length, 1).filter((y) => y.player === x.player && y.agent === x.agent)
    .flatMap((y) => y.bands.map((z, i) => ({ ...z, when: d.bands[i] }))).sort((p, r) => r.at - p.at);
  return b && b.at >= 3 ? b : null;
}
/** Somebody there early in half of the rounds, or the Operator: then one of us hides or blinds the place first. */
function dangerAt(d: MapData, ways: WaysFile | null, people: UsualPerson[], team: string, map: string, w: WayIn) {
  const early = ways?.foes[`${team}|${map}`]?.early, was = (i: number) => early?.places.find(([k]) => k === i)?.[1] ?? 0, n = was(w.place), all = early?.rounds ?? 0;
  return { was, n, all, crowded: all > 0 && n >= all / 2,
    op: people.find((x) => { const i = x.kind === 'op' && x.side === 'defend' ? operatorSpot(d, team, map, x) : null; return i !== null && w.names.includes(placeCalled(d, map, i)); }) };
}
/** "gia smokes A Long first": what the coach wrote about our own smokes, flashes and walls, when that player has one and the place exists. */
function saidCovers(d: MapData, map: string, c: Card, five: Ours[], w: WayIn): Cover[] {
  const entry = coverFor(d, map, five, c, w.from)?.entry;
  return !entry ? [] : [...splitDo(c.detail)[0].matchAll(/([^\s.,]+) (smokes|flashes|blinds) ([A-Z][\w' ]*?)(?= first\b| before\b| and\b| then\b|[.,;!]|$)/g)].flatMap(([, who, does, place]) => {
    const p = five.find((x) => x.name.toLowerCase() === who.toLowerCase()), smoke = does === 'smokes', ability = p && ownTool(d, map, p, smoke);
    return p && ability && d.maps[map].places.some((x) => x.name === place) ? [{ player: p.player, name: p.name, ability, smoke, place, entry, own: p.name === entry }] : [];
  });
}
/** For each call: who smokes or flashes which place first. A call that names a view to hide decides the place. */
export function coversFor(d: MapData, ways: WaysFile | null, people: UsualPerson[], team: string, map: string, at: (WayIn | null)[], calls: Card[], five: Ours[]): Cover[][] {
  return at.map((w, i) => {
    if (!w) return [];
    const said = saidCovers(d, map, calls[i], five, w), named = splitDo(calls[i].detail)[0].match(/(?:Do not cross the view at|holds the Operator at) ([^.:]+)[.:]/)?.[1],
      // Only a place on our way in, or at the site we go to: a smoke on the other side of the map helps nobody.
      spot = d.maps[map].places.findIndex((p) => p.name === named), view = named && (w.names.includes(named) || (spot >= 0 && siteOfPlace(d, map, spot) === w.site)) ? named : undefined, { crowded, op } = dangerAt(d, ways, people, team, map, w);
    // Who stays to watch another site cannot smoke or flash our way in.
    const l: Cover[] = [...said], watcher = five.find((p) => splitDo(calls[i].detail)[0].includes(`${p.name} watches `))?.player;
    for (const place of new Set([view, (crowded || op) && w.from])) { const c = place && coverFor(d, map, five, calls[i], place, [...l.map((x) => x.player), ...(watcher ? [watcher] : [])]); if (c) l.push(c); }
    return l;
  });
}
/** A smoke for the Operator on our way in, when one of us has one and nobody smokes there yet. The coach decides: it is an offer, not a part of the call. */
export function smokeIdea(d: MapData, ways: WaysFile | null, people: UsualPerson[], team: string, map: string, w: WayIn, c: Card, five: Ours[], covers: Cover[]): string | null {
  const { op } = dangerAt(d, ways, people, team, map, w), entry = coverFor(d, map, five, c, w.from)?.entry, i = op ? operatorSpot(d, team, map, op) : null;
  if (!op || !entry || i === null || covers.some((x) => x.smoke)) return null;
  const place = d.maps[map].places[i].name, p = five.find((x) => x.name !== entry && !covers.some((y) => y.player === x.player) && ownTool(d, map, x, true));
  return p ? `${p.name} smokes ${place} first.` : null;
}
/** Their busiest site early by a clear gap (15 points), when we go there: the count, the next site, and what to do when it is full. */
function busiest(d: MapData, map: string, w: WayIn, was: (i: number) => number, all: number, other: WayIn | null | undefined, short: boolean): string {
  const sites = d.maps[map].places.flatMap((p, i) => (p.kind === 'site' ? [{ site: p.name, n: was(i) }] : [])).sort((a, b) => b.n - a.n), [top, next] = sites;
  if (all < 20 || !next || top.site !== w.site || top.n < all / 2 || top.n - next.n < 0.15 * all) return '';
  const switchTo = other && other.call > w.call && other.site !== w.site;
  if (short) return `Of all sites, they stand here most often early.${switchTo ? ` Full? Go to ${other.site}.` : ' Look first.'}`;
  return `Early, they stand at ${w.site} most often: ${top.n} of ${all} rounds, ${next.site} ${next.n || `fewer than ${HIDDEN}`}. ${
    switchTo ? `If it is full, switch to call ${other.call + 1}, ${other.site}.` : 'Look before you go in.'}`;
}
/** The danger on the way that belongs on the call itself: somebody there early in half of the rounds, the Operator, or an ability they nearly always use there.
 * `said`: the words of the call, so that nothing is said twice. `short`: what to do, without the counts, for the call itself. Empty when we counted nothing like that. */
export function careful(d: MapData, live: LiveData, ways: WaysFile | null, people: UsualPerson[], team: string, map: string, w: WayIn, said: string, covers: Cover[] = [], other?: WayIn | null, short = false, cast?: Cast): string {
  const { was, n, all, crowded, op } = dangerAt(d, ways, people.filter((x) => inCast(cast, x)), team, map, w),
    /** A way is as busy as its busiest place. */ busy = (l: number[]) => Math.max(...l.map(was)),
    used = (live.moves[`${team}|${map}|defend`] ?? []).filter((m) => inCast(cast, m) && w.steps.includes(m.place) && m.n >= m.rounds / 2 && m.n >= 5 && !(said.includes(d.players[m.player] ?? m.player) && said.includes(nice(m.ability)))).sort((a, b) => b.n / b.rounds - a.n / a.rounds).slice(0, 2),
    calm = waysTo(d, ways, map, w.site).filter((x) => x.place !== w.place && !x.steps.includes(w.place) && !w.steps.includes(x.place) && all >= 20 && busy(x.steps) <= n - all / 5).sort((a, b) => busy(a.steps) - busy(b.steps))[0];
  /** The agent, for a player who also plays another one here. */ const on = (m: typeof used[0]) => onlyOn(d, `${team}|${map}|defend`, m.player, m.agent),
    sure = used.filter((m) => !on(m));
  // Two helpers for one place get an order, so nobody reads two times "first".
  const [one, two] = covers, cover = one && two && one.place === two.place && !one.own && !two.own
      ? [`${one.name} uses ${one.ability} at ${one.place}, then ${two.name} uses ${two.ability} there. After that ${one.entry} goes in.`]
      : covers.map((c) => `${c.name} uses ${c.ability} at ${c.place} before ${c.own ? 'going' : `${c.entry} goes`} in.`),
    alone = (crowded || op) && !covers.some((c) => c.place === w.from) && `None of us has a smoke or a flash for ${w.from}, so do not cross it alone.`;
  if (short) return [busiest(d, map, w, was, all, other, true), op ? `${d.players[op.player] ?? op.player} may have the Operator at ${placeCalled(d, map, operatorSpot(d, team, map, op)!)}${lastNote(op)}.` : crowded && `Often somebody at ${w.from} early.`,
    sure.length > 0 && `Expect ${sure.map((m) => moveText(d, map, m)).join(', and ')}.`,
    ...used.filter(on).map((m) => `If ${d.players[m.player] ?? m.player} is on ${nice(m.agent)}, expect ${moveText(d, map, m).split("'s ").slice(1).join("'s ")}.`), ...cover, alone].filter(Boolean).join(' ');
  return [busiest(d, map, w, was, all, other, false), crowded && `One of them was at ${w.from} early in ${n} of ${all} rounds.`,
    op && `${usualTitle(d, op).replace(': ', ' ')}, seen most at ${placeCalled(d, map, operatorSpot(d, team, map, op)!)}${lastNote(op)}.`,
    used.length > 0 && `Expect ${used.map((m) => `${moveText(d, map, m)}, ${m.n} of ${m.rounds} rounds${on(m) ? ` on ${nice(m.agent)}` : ''}`).join(', and ')}.`,
    ...cover, alone,
    (crowded || op || used.length > 0) && calm && `The way through ${calm.from} was emptier early: somebody at its busiest place in ${busy(calm.steps) || `fewer than ${HIDDEN}`} of ${all} rounds.${w.chosen ? '' : ` We name ${w.from} because most attacks on ${w.site} went in there. The coach can choose the other way under Change the plan.`}`].filter(Boolean).join(' ');
}
