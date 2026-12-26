// One play for each player, ability and round, and how expected its place was. Pure functions.
import { cellOf, forMap, makeGrid, nameCells, outline, turn, type Grid } from './map-counts.ts';
import { PLACES } from './places.ts';
import { PLACED } from './plays.ts';
import { DEFENCE_ONLY } from '../src/cards.ts';
import type { Round } from './types.ts';

export const K = 20;
/** `who` and `where` together say whose habit it is: the player, and the map version, side, agent and ability. */
export type Play = {
  who: string;
  where: string;
  place: number;
  cell: number;
  t: number;
  team: string;
  side: 'attack' | 'defend';
  player: string;
  agent: string;
  ability: string;
  round: Round
};
export type Named = { map: string; grid: Grid; near: number[]; rounds: Round[] };

/** Rounds by map version, turned and named the same way as the map view. */
export function nameMaps(rounds: Round[], patchOf: (r: Round) => string): Named[] {
  return Object.keys(PLACES).flatMap((map) => {
    const rs = rounds.filter((r) => r.map === map).map((r) => forMap(r, patchOf(r)));
    const grid = makeGrid(rs.flatMap((r) => [
      ...r.kills.flatMap((k) => [k.at, k.from].filter((p) => p !== null)),
      ...r.casts
    ]), 400), places = PLACES[map].map(turn);
    return [...Map.groupBy(rs, (r) => r.map)].map(([id, group]) => ({
      map: id,
      grid,
      rounds: group,
      near: nameCells(grid, outline(group, grid, 25), places).near
    }));
  });
}

/** The first use of each ability by each player, up to 20 s into the round, for the kinds of play the test showed are habits. */
export function playsIn(r: Round, m: Named): Play[] {
  const seen = new Set<string>(), out: Play[] = [];
  for (const c of [...r.casts].sort((a, b) => a.t - b.t)) {
    const side = c.team === r.attack.team ? 'attack' : 'defend', id = `${c.player}|${c.ability}`;
    if (c.t > 20 || seen.has(id) || !(PLACED.has(c.ability) || (side === 'defend'
      && DEFENCE_ONLY.has(c.ability)))) continue;
    seen.add(id);
    const cell = cellOf(c, m.grid);
    if (cell === null) continue;
    out.push({
      who: c.player,
      where: `${r.map}|${side}|${c.agent}|${c.ability}`,
      place: m.near[cell],
      cell,
      t: c.t,
      team: c.team,
      side,
      player: c.player,
      agent: c.agent,
      ability: c.ability,
      round: r
    });
  }
  return out;
}

/** The player's own share of a place, pulled towards everybody's share. `sized` spreads a little chance over places never used. */
export const chance = (own: number, ownAll: number, everyone: number, everyoneAll: number, places: number) =>
  (own + K * ((everyone + 0.5) / (everyoneAll + 0.5 * places))) / (ownAll + K);
export const surprise = (p: number) => -Math.log2(p);

/** Attack's chance of winning, by players alive and whether the spike is planted, counted over every round given. */
export type WinTable = Map<string, [won: number, seen: number]>;
type Moment = { t: number; attack: number; defend: number; planted: boolean };

export function moments(r: Round): Moment[] {
  const alive = { [r.attack.team]: 5, [r.defend.team]: 5 },
    out: Moment[] = [{ t: 0, attack: 5, defend: 5, planted: false }];
  const events = [
    ...r.kills.map((k) => ({ t: k.t, dead: k.victimTeam })),
    ...(r.plant ? [{ t: r.plant.t, dead: '' }] : [])
  ].filter((e) => e.t >= 0 && e.t <= (r.end ?? Infinity)).sort((a, b) => a.t - b.t);
  let planted = false;
  for (const e of events) {
    if (e.dead) alive[e.dead] = Math.max(0, (alive[e.dead] ?? 0) - 1); else planted = true;
    out.push({ t: e.t, attack: alive[r.attack.team], defend: alive[r.defend.team], planted });
  }
  return out;
}

const state = (m: Moment) => `${m.attack}|${m.defend}|${m.planted}`;

export function winTable(rounds: Round[]): WinTable {
  const out: WinTable = new Map();
  for (const r of rounds) if (r.winner) for (const s of new Set(moments(r).map(state))) {
    const v = out.get(s) ?? [
      0,
      0
    ];
    out.set(s, [v[0] + Number(r.winner === r.attack.team), v[1] + 1]);
  }
  return out;
}

/** One side's chance of winning through the round, as `[seconds, chance]`, ending on the result. */
export function winLine(r: Round, table: WinTable, side: 'attack' | 'defend'): [number, number][] {
  const line = moments(r).map((m): [number, number] => {
    const [w, n] = table.get(state(m)) ?? [0, 0],
      a = (w + 1) / (n + 2);
    return [Math.round(m.t), +(side === 'attack' ? a : 1 - a).toFixed(2)];
  });
  line.push([Math.round(Math.max(r.end ?? 0, line.at(-1)![0])), Number(r.winner === r[side].team)]);
  return line;
}

/** At most a few from each person, in the same order, so one busy player does not fill the list. */
export function fair<T>(list: T[], who: (x: T) => string, limit: number, each = 3): T[] {
  const n = new Map<string, number>(), out: T[] = [];
  for (const x of list) {
    const k = who(x), had = n.get(k) ?? 0;
    if (had >= each || out.length >= limit) continue;
    n.set(k, had + 1);
    out.push(x);
  }
  return out;
}
