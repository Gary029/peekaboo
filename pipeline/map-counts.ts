// Counts per grid cell for the map view. Pure functions, so tests can feed made-up rounds.
// Counts keep a reference to each round behind them; only `summarise` output (totals) may be published.
import type { Point, Round } from './types.ts';

export type Grid = { x0: number; y0: number; cell: number; cols: number; rows: number };
export type SideName = 'attack' | 'defend';
/** Operator time bands: 0 is 0-20 s, 1 is 20-40 s, 2 is later. Buy-phase samples (before 0 s) are left out. */
export const opBand = (t: number): number | null => (t < 0 ? null : t < 20 ? 0 : t < 40 ? 1 : 2);
export const OP_BANDS = ['0-20 s', '20-40 s', 'later'] as const;

/** Square cells covering the middle of the given points; a few stray points fall outside and are dropped. */
export function makeGrid(points: Point[], cell: number, trim = 0.002): Grid {
  if (!points.length) return { x0: 0, y0: 0, cell, cols: 1, rows: 1 };
  const xs = points.map((p) => p.x).sort((a, b) => a - b), ys = points.map((p) => p.y).sort((a, b) => a - b);
  const q = (a: number[], f: number) => a[Math.min(a.length - 1, Math.max(0, Math.floor(f * (a.length - 1))))];
  const x0 = Math.floor(q(xs, trim) / cell) * cell, y0 = Math.floor(q(ys, trim) / cell) * cell;
  return {
    x0,
    y0,
    cell,
    cols: Math.floor((q(xs, 1 - trim) - x0) / cell) + 1,
    rows: Math.floor((q(ys, 1 - trim) - y0) / cell) + 1
  };
}

/** Cell index, row-major from the top-left (high y at the top), or null outside the grid. */
export function cellOf(p: Point, g: Grid): number | null {
  const col = Math.floor((p.x - g.x0) / g.cell), rowUp = Math.floor((p.y - g.y0) / g.cell);
  if (col < 0 || col >= g.cols || rowUp < 0 || rowUp >= g.rows) return null;
  return (g.rows - 1 - rowUp) * g.cols + col;
}

/** Cells holding at least `min` kill positions and casts across all teams: the map's shape, without artwork. */
export function outline(rounds: Round[], g: Grid, min: number): number[] {
  const n = new Map<number, number>();
  const add = (p: Point | null) => {
    if (!p) return;
    const c = cellOf(p, g);
    if (c !== null) n.set(c, (n.get(c) ?? 0) + 1);
  };
  for (const r of rounds) {
    for (const k of r.kills) {
      add(k.at);
      add(k.from);
    }
    for (const c of r.casts) add(c);
  }
  return [...n].filter(([, v]) => v >= min).map(([c]) => c).sort((a, b) => a - b);
}

/** The game's own minimap has the y axis running left to right and high x at the top. Turning points this way makes our map match it. */
export const turn = <P extends Point>(p: P): P => ({ ...p, x: p.y, y: p.x });
export const MAPS: string[] = ['lotus', 'haven', 'split', 'pearl'];

/** Riot rebuilt Lotus in 12.05 and Pearl in 11.08, so earlier rounds are separate maps. */
export function mapVersion(map: string, patch: string): string {
  const [major, minor] = patch.split('.').map(Number);
  if (!Number.isInteger(major) || !Number.isInteger(minor)) throw new Error(`Unknown patch "${patch}" on ${map}`);
  const version = major * 100 + minor;
  if (map === 'lotus' && version < 1205) return 'lotus-before-12.05';
  if (map === 'pearl' && version < 1108) return 'pearl-before-11.08';
  return map;
}

export const baseMap = (version: string): string => version.split('-before-')[0];
/** Old Pearl is not part of the results or their checks. Old Lotus remains available separately. */
export const publishableMap = (version: string): boolean => version !== 'pearl-before-11.08';
/** The round as the map view counts it: turned like the minimap, on the right version of the map. */
export const forMap = (r: Round, patch: string): Round => ({
  ...r,
  map: mapVersion(r.map, patch),
  casts: r.casts.map(turn),
  operator: r.operator.map(turn),
  plant: r.plant && turn(r.plant),
  kills: r.kills.map((k) => ({ ...k, at: k.at && turn(k.at), from: k.from && turn(k.from) })),
});

/** Names every cell after the label that is the shortest walk away over the outline. `next` is a second name when the
 * two are almost equally near (within `unsure` cells), else -1, because labels are points and not borders. */
export function nameCells(g: Grid, floor: number[], places: Point[], unsure = 1): { near: number[]; next: number[] } {
  const size = g.cols * g.rows, open = new Set(floor), xy = (c: number) => [c % g.cols, Math.floor(c / g.cols)];
  const straight = (c: number, p: Point) => Math.hypot(
    (p.x - g.x0) / g.cell - 0.5 - xy(c)[0],
    g.rows - 0.5 - (p.y - g.y0) / g.cell - xy(c)[1]
  );
  const walks = places.map((p) => {
    const dist = new Array<number>(size).fill(Infinity), todo = new Set<number>();
    const start = floor.reduce((a, b) => (straight(b, p) < straight(a, p) ? b : a), floor[0]);
    if (start !== undefined) {
      dist[start] = straight(start, p);
      todo.add(start);
    }
    while (todo.size) {
      let c = -1;
      for (const v of todo) if (c < 0 || dist[v] < dist[c]) c = v;
      todo.delete(c);
      const [x, y] = xy(c);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const n = (y + dy) * g.cols + x + dx, d = dist[c] + Math.hypot(dx, dy);
        if (x + dx < 0 || x + dx >= g.cols || !open.has(n) || d >= dist[n]) continue;
        dist[n] = d;
        todo.add(n);
      }
    }
    return dist;
  });
  const near: number[] = [], next: number[] = [];
  for (let c = 0; c < size; c++) {
    const d = places.map((p, i) => [walks[i][c] < Infinity ? walks[i][c] : 1000 + straight(c, p), i]).sort((
      a,
      b
    ) => a[0] - b[0]);
    near.push(d[0]?.[1] ?? -1);
    next.push(d[1] && d[1][0] - d[0][0] < unsure ? d[1][1] : -1);
  }
  return { near, next };
}

export const ALL = '*';
/** One round behind a count, with the time of the first use there. Never published: see export-map.ts. */
export type Ref = { game: string; round: number; t: number };
export type Uses = Map<string, Map<number, Ref[]>>;
type Played = { rounds: number; games: Set<string> };
export type Counts = {
  /** Rounds and games played, by `team|map|side`, then also `|agent`, `|player` and `|player|agent`. */
  rounds: Map<string, Played>; agentRounds: Map<string, Played>; playerRounds: Map<string, Played>;
  /** By `team|map|side|player|agent|ability`, then cell: each round in which that player used it there, once. */
  abilities: Uses;
  /** By `team|map|side|player|agent|band`, then cell: each round in which that player held an Operator there in that band
   * (first sample in the band counts). Player and agent `*` count each round once for the whole team. */
  operator: Uses;
};
export const emptyCounts = (): Counts => ({
  rounds: new Map(),
  agentRounds: new Map(),
  playerRounds: new Map(),
  abilities: new Map(),
  operator: new Map()
});

const bump = (m: Map<string, Played>, k: string, game: string) => {
  let p = m.get(k);
  if (!p) m.set(k, (p = { rounds: 0, games: new Set() }));
  p.rounds++;
  p.games.add(game);
};
const note = (m: Uses, k: string, cell: number, ref: Ref) => {
  let cells = m.get(k);
  if (!cells) m.set(k, (cells = new Map()));
  const refs = cells.get(cell);
  if (refs) refs.push(ref); else cells.set(cell, [ref]);
};

/** Distinct rounds and distinct games in a list of uses. */
export const tally = (refs: Ref[]): [rounds: number, games: number] =>
  [new Set(refs.map((r) => `${r.game}|${r.round}`)).size, new Set(refs.map((r) => r.game)).size];

/** Flat lists `[id, rounds, games, ...]` by cell and by place, and the total. A round counts once per place, however many of its cells were used. */
export function summarise(cells: Map<number, Ref[]>, near: number[]) {
  const byPlace = new Map<number, Ref[]>();
  for (const [c, refs] of cells) byPlace.set(near[c], [...(byPlace.get(near[c]) ?? []), ...refs]);
  const flat = (m: Map<number, Ref[]>) => [...m].sort((a, b) => a[0] - b[0]).flatMap(([id, refs]) => [
    id,
    ...tally(refs)
  ]);
  return { cells: flat(cells), places: flat(byPlace), total: tally([...cells.values()].flat()) };
}

export type Lineups = Map<string, Map<string, string>>;

/** Who played each game and on which agent, by `game|team`. Read from the whole game, so quiet rounds still count as played. */
export function lineups(rounds: Round[]): Lineups {
  const out: Lineups = new Map();
  const add = (game: string, team: string | null, player: string | null, agent: string) => {
    if (!team || !player) return;
    const key = `${game}|${team}`;
    let who = out.get(key);
    if (!who) out.set(key, (who = new Map()));
    if (agent || !who.has(player)) who.set(player, agent);
  };
  for (const r of rounds) {
    for (const c of r.casts) add(r.game, c.team, c.player, c.agent);
    for (const o of r.operator) add(r.game, o.team, o.player, o.agent);
    for (const k of r.kills) {
      add(r.game, k.killerTeam, k.killer, '');
      add(r.game, k.victimTeam, k.victim, '');
    }
  }
  return out;
}

/** Adds one round for each wanted team that played it. */
export function addRound(out: Counts, r: Round, g: Grid, teams: Set<string>, played: Lineups): void {
  for (const side of ['attack', 'defend'] as const) {
    const team = r[side].team;
    if (!teams.has(team)) continue;
    const base = `${team}|${r.map}|${side}`;
    bump(out.rounds, base, r.game);
    for (const a of new Set(r[side].agents)) bump(out.agentRounds, `${base}|${a}`, r.game);

    for (const [p, agent] of played.get(`${r.game}|${team}`) ?? []) {
      bump(out.playerRounds, `${base}|${p}`, r.game);
      if (agent) bump(out.playerRounds, `${base}|${p}|${agent}`, r.game);
    }

    const used = new Set<string>();
    for (const c of [...r.casts].sort((a, b) => a.t - b.t)) {
      if (c.team !== team) continue;
      const cell = cellOf(c, g);
      if (cell === null) continue;
      const key = `${base}|${c.player}|${c.agent}|${c.ability}`;
      if (!used.has(`${key}|${cell}`)) {
        used.add(`${key}|${cell}`);
        note(out.abilities, key, cell, { game: r.game, round: r.round, t: c.t });
      }
    }

    const held = new Set<string>(), teamCells = new Set<string>();
    for (const o of [...r.operator].sort((a, b) => a.t - b.t)) {
      if (o.team !== team) continue;
      const band = opBand(o.t);
      if (band === null) continue;
      const who = `${o.player}|${band}`;
      if (held.has(who)) continue;
      held.add(who);
      const cell = cellOf(o, g);
      if (cell === null) continue;
      const ref = { game: r.game, round: r.round, t: o.t };
      note(out.operator, `${base}|${o.player}|${o.agent}|${band}`, cell, ref);
      if (!teamCells.has(`${band}|${cell}`)) {
        teamCells.add(`${band}|${cell}`);
        note(out.operator, `${base}|${ALL}|${ALL}|${band}`, cell, ref);
      }
    }
  }
}
