// The ways teams take into a site, and where defenders stand early, from the positions in the match files.
import { cellOf, turn } from './map-counts.ts';
import type { PistolMap as Named } from './pistol.ts';
import { SAME } from '../src/site-choice.ts';
import type { Round } from './types.ts';
import type { FoeWays, Way, WaysFile } from './ways-types.ts';

export const TOGETHER = 3, EARLY = 20, FEWEST = 5;
export type WayMap = Named & { outline: number[] };
type Track = number[];
export type WayRound = { r: Round; tracks: Record<string, Track>; attackers: string[]; defenders: string[] };
type Stop = { t: number; cell: number };

const col = (c: number, m: WayMap) => c % m.cols + 0.5, row = (c: number, m: WayMap) => Math.floor(c / m.cols) + 0.5;
const middle = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1];
const label = (c: number, m: WayMap) => m.near[c];

/** The squares of each site: where the spike was planted three times or more. Name labels can lie a few squares beside the site. */
export function siteCells(rounds: Round[], m: WayMap): Record<string, Set<number>> {
  const sites = m.places.filter((p) => p.kind === 'site'), n = new Map<string, Map<number, number>>(sites.map((s) => [s.name, new Map()]));
  for (const r of rounds) {
    const c = r.plant && Number.isFinite(r.plant.x) ? cellOf(turn(r.plant), m) : null;
    if (c === null) continue;
    const far = (s: (typeof sites)[number]) => Math.hypot(s.col - col(c, m), s.row - row(c, m)), s = [...sites].sort((a, b) => far(a) - far(b))[0], at = n.get(s.name)!;
    at.set(c, (at.get(c) ?? 0) + 1);
  }
  return Object.fromEntries([...n].map(([s, cells]) => [s, new Set([...cells].filter(([, k]) => k >= 3).map(([c]) => c))]));
}

/** Where a living player was, until second `until`. */
function stops({ r, tracks }: WayRound, p: string, m: WayMap, until: number): Stop[] {
  const a = tracks[p] ?? [], dead = r.kills.find((k) => k.victim === p && k.t >= 0)?.t ?? Infinity, out: Stop[] = [];
  for (let i = 0; i < a.length && a[i] <= Math.min(dead, until); i += 3) {
    const cell = cellOf(turn({ x: a[i + 1], y: a[i + 2] }), m);
    if (cell !== null && label(cell, m) >= 0) out.push({ t: a[i], cell });
  }
  return out;
}

type Entry = { lane: number; t: number; before: Stop[]; cell: number };
/** How each attacker came to a site, for rounds in which three or more came. The lane is the last named place before the site itself. */
export function entries(x: WayRound, m: WayMap, site: Set<number>, part: Set<number>): Map<string, Entry> {
  const out = new Map<string, Entry>();
  for (const p of x.attackers) {
    const l = stops(x, p, m, x.r.plant?.t ?? 60), i = l.findIndex((s) => site.has(s.cell));
    if (i < 1) continue;
    const before = l.slice(0, i), lane = before.findLast((s) => !part.has(label(s.cell, m)));
    if (lane) out.set(p, { lane: label(lane.cell, m), t: l[i].t, before, cell: l[i].cell });
  }
  return out.size >= TOGETHER ? out : new Map();
}
/** Labels that lie on the site: their own site label, spawns, and places with a quarter of their squares on it. */
export function partOf(m: WayMap, site: Set<number>): Set<number> {
  return new Set(m.places.flatMap((p, i) => {
    const own = m.outline.filter((c) => label(c, m) === i);
    return p.kind !== 'area' || own.filter((c) => site.has(c)).length >= Math.max(1, own.length / 4) ? [i] : [];
  }));
}

/** One way: the places most players crossed, in order, and a line through the middle of where they walked. */
function wayOf(l: Entry[], all: number, m: WayMap, part: Set<number>): Way {
  const seen = new Map<number, { t: number[]; x: number[]; y: number[] }>();
  for (const e of l) {
    const first = new Map<number, Stop[]>();
    for (const s of e.before) if (!part.has(label(s.cell, m))) first.set(label(s.cell, m), [...first.get(label(s.cell, m)) ?? [], s]);
    for (const [i, s] of first) {
      const at = seen.get(i) ?? { t: [], x: [], y: [] }, last = s.at(-1)!;
      at.t.push(last.t); at.x.push(col(last.cell, m)); at.y.push(row(last.cell, m));
      seen.set(i, at);
    }
  }
  const steps = [...seen].filter(([i, s]) => i === l[0].lane || s.t.length / l.length >= 0.5).map(([i, s]) => ({ i, t: middle(s.t), x: middle(s.x), y: middle(s.y) }))
    .sort((a, b) => (a.i === l[0].lane ? 1 : b.i === l[0].lane ? -1 : a.t - b.t)).slice(-3);
  return { steps: steps.map((s) => s.i), line: [...steps.map((s) => [s.x, s.y] as [number, number]), [middle(l.map((e) => col(e.cell, m))), middle(l.map((e) => row(e.cell, m)))]],
    n: l.length, share: Number((l.length / all).toFixed(2)), t: Math.round(middle(l.map((e) => e.t))) };
}

/** Everything for one map. Small numbers are left out. */
export function countWays(list: WayRound[], m: WayMap, all: Round[], teams: string[], now: Record<string, string[]> = {}): Omit<WaysFile, 'about'> {
  const cells = siteCells(all, m), key = list[0]?.r.map ?? '', out: Omit<WaysFile, 'about'> = { sites: {}, foes: {} };
  /** Rounds with at least four of today's five. Without a line-up every round counts. */
  const today = (t: string, five: string[]) => !now[t] || now[t].filter((p) => five.includes(p)).length >= SAME;
  const foes = new Map<string, FoeWays>(), foe = (t: string) => { const k = `${t}|${key}`; if (!foes.has(k)) foes.set(k, { come: {}, early: { rounds: 0, places: [] } }); return foes.get(k)!; };
  for (const [site, zone] of Object.entries(cells)) {
    const part = partOf(m, zone), lanes = new Map<number, Entry[]>(), split = { one: [0, 0] as [number, number], more: [0, 0] as [number, number] }, theirs = new Map<string, Map<number, number>>();
    let rounds = 0;
    const theirRounds = new Map<string, number>();
    for (const x of list) {
      const e = entries(x, m, zone, part);
      if (!e.size) continue;
      rounds++;
      const team = x.r.attack.team, used = new Set([...e.values()].map((y) => y.lane)), s = used.size > 1 ? split.more : split.one;
      s[0]++; s[1] += Number(x.r.winner === team);
      const mine = today(team, x.attackers);
      if (mine) theirRounds.set(team, (theirRounds.get(team) ?? 0) + 1);
      for (const y of e.values()) {
        lanes.set(y.lane, [...lanes.get(y.lane) ?? [], y]);
        if (!mine) continue;
        const t = theirs.get(team) ?? new Map<number, number>(); t.set(y.lane, (t.get(y.lane) ?? 0) + 1); theirs.set(team, t);
      }
    }
    const n = [...lanes.values()].reduce((a, l) => a + l.length, 0);
    out.sites[`${key}|${site}`] = { rounds, ways: [...lanes.values()].filter((l) => l.length >= 20 && l.length / n >= 0.05).sort((a, b) => b.length - a.length).slice(0, 3).map((l) => wayOf(l, n, m, part)), split };
    for (const [t, l] of theirs) if (teams.includes(t) && theirRounds.get(t)! >= FEWEST) {
      const sum = [...l.values()].reduce((a, b) => a + b, 0);
      foe(t).come[site] = { rounds: theirRounds.get(t)!, players: sum, ways: [...l].filter(([, k]) => k >= FEWEST).sort((a, b) => b[1] - a[1]).slice(0, 3) };
    }
  }
  // Where somebody of the defending team stood in the first seconds: how many rounds, for each place.
  for (const x of list) if (teams.includes(x.r.defend.team) && today(x.r.defend.team, x.defenders)) {
    const f = foe(x.r.defend.team).early, here = new Set(x.defenders.flatMap((p) => stops(x, p, m, EARLY).filter((s) => s.t >= 5).map((s) => label(s.cell, m))));
    f.rounds++;
    for (const i of here) if (m.places[i].kind !== 'spawn') { const at = f.places.find(([k]) => k === i); if (at) at[1]++; else f.places.push([i, 1]); }
  }
  for (const [k, f] of foes) { f.early.places = f.early.places.filter(([, n]) => n >= FEWEST).sort((a, b) => b[1] - a[1]); out.foes[k] = f; }
  return out;
}
