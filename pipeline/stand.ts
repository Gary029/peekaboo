// How many attackers stand near each site at a second, from the positions in the match files.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { standKey } from '../src/site-model.ts';
import { AT, OPEN, SEEN, TOGETHER, type LookCount, type OpenCount, type SiteCount } from '../src/site-choice.ts';
import { ASKED } from '../src/live-logic.ts';
import { cellOf, turn } from './map-counts.ts';
import { letterOf, lettersOf, liveRound, type Signs } from './live.ts';
import { DERIVED_DIR } from './paths.ts';
import type { PistolInput, PistolMap } from './pistol.ts';
import type { Tracks } from './read-routes.ts';
import type { Round } from './types.ts';

const keyOf = (r: { game: string; session: number; round: number }) => `${r.game}|${r.session}|${r.round}`;
/** The attackers near each site at second t. A dead player and a place between the sites count for no site. */
export type Near = (r: Round, t: number) => number[];

export function nearSites(
  tracks: Record<string, number[]>,
  five: string[],
  r: Round,
  m: PistolMap,
  t: number
): number[] {
  const letters = lettersOf(m), n = letters.map(() => 0);
  for (const p of five) {
    const a = tracks[p];
    if (!a || r.kills.some((k) => k.victim === p && k.t >= 0 && k.t <= t)) continue;
    let i = -1;
    for (let k = 0; k < a.length && a[k] <= t; k += 3) i = k;
    if (i < 0) continue;
    const cell = cellOf(turn({ x: a[i + 1], y: a[i + 2] } as never), m),
      letter = cell === null || m.near[cell] < 0 ? null : letterOf(m.places[m.near[cell]].name, letters);
    if (letter) n[letters.indexOf(letter)]++;
  }
  return n;
}

function loadTracks(input: PistolInput): Map<string, Tracks['tracks']> {
  const dir = join(DERIVED_DIR, 'routes');
  if (!existsSync(dir)) throw new Error('Run npm run extract:routes first.');
  const want = new Set(input.current.filter((r) => r.map in input.maps).map(keyOf)),
    all = new Map<string, Tracks['tracks']>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) for (const r of
    JSON.parse(readFileSync(join(dir, f), 'utf8')) as Tracks[]) if (want.has(keyOf(r))) all.set(keyOf(r), r.tracks);
  return all;
}
export function loadNear(input: PistolInput, side: 'attack' | 'defend' = 'attack'): Near {
  const all = loadTracks(input);
  return (r, t) => nearSites(
    all.get(keyOf(r)) ?? {},
    [...(input.fives.get(`${r.game}|${r[side].team}`)?.keys() ?? [])],
    r,
    input.maps[r.map],
    t
  );
}

/** The second at which we look whether somebody stands behind a wall or a smoke. */
export const BEHIND = 20;
/** The name of the place where each living player of one side stands. */
export type Standing = (r: Round, t: number) => string[];
export function loadStanding(input: PistolInput, side: 'attack' | 'defend'): Standing {
  const all = loadTracks(input);
  return (r, t) => {
    const m = input.maps[r.map], tracks = all.get(keyOf(r)) ?? {};
    return [...(input.fives.get(`${r.game}|${r[side].team}`)?.keys() ?? [])].flatMap((p) => {
      const a = tracks[p];
      if (!a || r.kills.some((k) => k.victim === p && k.t >= 0 && k.t <= t)) return [];
      let i = -1;
      for (let k = 0; k < a.length && a[k] <= t; k += 3) i = k;
      const cell = i < 0 ? null : cellOf(turn({ x: a[i + 1], y: a[i + 2] } as never), m);
      return cell === null || m.near[cell] < 0 ? [] : [m.places[m.near[cell]].name];
    });
  };
}
/** Of the rounds with this ability at this place: how many had none of them there at second 20. Null when a part is under five, so no single round shows. */
export function countAlone(rounds: Round[], m: PistolMap, player: string, ability: string, place: number, standing: Standing): number | null {
  const with_ = rounds.filter((r) => r.casts.some((c) => { const k = c.player === player && c.ability === ability && (r.end === null || c.t <= r.end) ? cellOf(turn(c), m) : null;
    return k !== null && m.near[k] === place; })), n = with_.filter((r) => !standing(r, BEHIND).includes(m.places[place].name)).length;
  return n < 5 || with_.length - n < 5 ? null : n;
}

/** Where they stood at second 20 with this ability at this place, and in their other rounds: living defenders near each site, added up.
 *  Null under ten rounds on either side, and when they sometimes use it only after that second: then "with it" would mean nothing (found by Junie). */
export function countPosts(rounds: Round[], m: PistolMap, player: string, ability: string, place: number, defenders: Near): { up: number[]; down: number[]; rounds: [number, number] } | null {
  const first = (r: Round) => Math.min(...r.casts.filter((c) => { const k = c.player === player && c.ability === ability && (r.end === null || c.t <= r.end) ? cellOf(turn(c), m) : null; return k !== null && m.near[k] === place; }).map((c) => c.t)),
    up = rounds.filter((r) => first(r) < Infinity), down = rounds.filter((r) => first(r) === Infinity), add = (l: Round[]) => l.reduce((n, r) => defenders(r, BEHIND).map((x, i) => x + n[i]), lettersOf(m).map(() => 0));
  return up.length < 10 || down.length < 10 || up.some((r) => first(r) > BEHIND) ? null : { up: add(up), down: add(down), rounds: [up.length, down.length] };
}

/** How attackers did at each site when three or more went there, split by how many defenders were there before. */
export function countSites(rounds: Round[], m: PistolMap, attackers: Near, defenders: Near): Record<string, SiteCount> {
  const letters = lettersOf(m), out: Record<string, SiteCount> = {};
  for (const r of rounds) {
    const { end } = liveRound(r, m);
    if (!r.winner || (end !== null && end <= AT)) continue;
    const i = attackers(r, AT).findIndex((n) => n >= TOGETHER);
    if (i < 0) continue;
    const s = (out[`${letters[i]} Site`] ??= { all: [0, 0], few: [0, 0], many: [0, 0] }), there = defenders(r, SEEN)[i],
      won = Number(r.winner === r.attack.team);
    for (const c of [s.all, there <= 1 ? s.few : there >= 3 ? s.many : null]) if (c) {
      c[0]++;
      c[1] += won;
    }
  }
  return out;
}

/** How often each site had one defender or nobody early. `mine`: rounds of one team, `others`: of all other teams. */
export function countOpen(mine: Round[], others: Round[], m: PistolMap, defenders: Near): OpenCount {
  const letters = lettersOf(m), alive = (r: Round) => { const { end } = liveRound(r, m); return end === null || end > AT; }, a = mine.filter(alive), b = others.filter(alive),
    open = (l: Round[]) => l.reduce((n, r) => { defenders(r, SEEN).forEach((k, i) => { n[i] += Number(k <= OPEN); }); return n; }, letters.map(() => 0)), x = open(a), y = open(b);
  // Small numbers on either side could point to a single round.
  return { rounds: a.length, sites: Object.fromEntries(letters.flatMap((l, i) => (x[i] >= 5 && a.length - x[i] >= 5 ? [[`${l} Site`, [x[i], Number((y[i] / b.length).toFixed(3))] as [number, number]]] : []))) };
}

/** For each asked second: "A3" (their biggest group is three near A) → site → planted rounds. `-` counts rounds without a plant. */
export function countStand(rounds: Round[], m: PistolMap, near: Near): Record<string, Signs> {
  const letters = lettersOf(m), live = rounds.map((r) => liveRound(r, m));
  return Object.fromEntries(ASKED.map((at) => {
    const out: Signs = {};
    rounds.forEach((r, i) => {
      const l = live[i];
      if ((l.plant !== null && l.plant <= at) || (l.end !== null && l.end <= at)) return;
      const k = standKey(near(r, at), letters);
      if (!k) return;
      const row = (out[k] ??= {}), s = l.site ?? '-';
      row[s] = (row[s] ?? 0) + 1;
    });
    return [at, out];
  }));
}

const SET_UP = new Set(['trademark', 'trapwire', 'sonic-sensor', 'alarmbot', 'turret', 'nanoswarm', 'chokehold', 'shear', 'razorvine', 'cyber-cage', 'spycam']);
/** How many kinds of set-up the defenders put at one site in the first seconds. */
export const setUpsAt = (r: Round, m: PistolMap, letters: string[], site: string): number => new Set(r.casts.filter((c) => c.team === r.defend.team && c.t <= SEEN && SET_UP.has(c.ability))
  .filter((c) => { const cell = cellOf(turn(c), m); return cell !== null && m.near[cell] >= 0 && letterOf(m.places[m.near[cell]].name, letters) === site; }).map((c) => c.ability)).size;
/** Rounds with one defender or nobody at the site three attackers went to, by the set-ups there: none, or two and more. */
export function countSetUps(rounds: Round[], m: PistolMap, attackers: Near, defenders: Near, out: LookCount): LookCount {
  const letters = lettersOf(m);
  for (const r of rounds) {
    const { end } = liveRound(r, m);
    if (!r.winner || (end !== null && end <= AT)) continue;
    const i = attackers(r, AT).findIndex((n) => n >= TOGETHER);
    if (i < 0 || defenders(r, SEEN)[i] > 1) continue;
    const there = setUpsAt(r, m, letters, letters[i]), c = there === 0 ? out.none : there >= 2 ? out.set : null;
    if (c) {
      c[0]++;
      c[1] += Number(r.winner === r.attack.team);
    }
  }
  return out;
}
