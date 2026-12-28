// One practice round, from the published counts. The website, the MCP server and the chat all use this, so they always talk about the same round.
import {
  dice,
  Floor,
  follow,
  LENGTH,
  makeBots,
  meetings,
  play,
  SPEED,
  TICK,
  type Bot,
  type BotMatch,
  type BotTeam,
  type League,
  type Meet,
  type Run,
  type Typical
} from './bots.ts';
import { nice } from './cards.ts';
import { CLOUD9_GC, type MapData, type MapInfo, type WatchData, type WatchRound } from './data.ts';

export type Side = 'attack' | 'defend';
export const sideName = (s: string) => (s === 'attack' ? 'attack' : 'defence'),
  other = (s: Side): Side => (s === 'attack' ? 'defend' : 'attack');

/** Play styles are our own settings, not something found in the match data. They only change where a bot tends to walk. */
export const STYLES = {
  normal: 'As in the data',
  aggressive: 'Aggressive: moves up early',
  careful: 'Careful: stays back',
  support: 'Support: stays near a teammate',
  lurker: 'Lurker: stays away from teammates'
};
export type Style = keyof typeof STYLES;
export type Picks = Record<string, { agent?: string; style?: Style }>;
/** An agent can be picked for anyone when at least this many rounds, all teams together, show how it is played here. */
export const ENOUGH = 100;

export type Files = { theirs: BotTeam; ours: BotTeam; leagues: Record<Side, League>; typical: Record<Side, Typical> };

/** The latest line-up first, then whoever played the newest chosen match. */
export function botsFor(
  d: MapData,
  t: BotTeam,
  on: BotMatch[],
  league: League,
  typical: Typical,
  picks: Picks = {}
): Bot[] {
  const newest = Object.entries(on[0]?.players ?? {}).sort((a, b) => b[1].rounds - a[1].rounds).map(([p]) => p),
    line = d.lineup[t.team] ?? [];
  const agents = Object.fromEntries(Object.entries(picks).flatMap(([p, x]) => (x.agent ? [[p, x.agent]] : [])));
  return makeBots(
    t,
    on,
    [...new Set(on[0]?.id.startsWith('own|') ? [...newest, ...line] : [...line, ...newest])],
    league,
    agents,
    typical
  ).slice(0, 5);
}

const middle = (g: MapInfo, floor: Floor, i: number) => floor.snap(Math.floor(g.places[i].row) * g.cols
  + Math.floor(g.places[i].col));
export const spawn = (g: MapInfo, floor: Floor, side: string) => middle(
  g,
  floor,
  g.places.findIndex((p) => p.name === (side === 'attack' ? 'Attacker spawn' : 'Defender spawn'))
);
export const sites = (g: MapInfo) => g.places.flatMap((p, i) => (p.kind === 'site' ? [i] : []));
export const siteCell = (g: MapInfo, floor: Floor, i: number) => middle(g, floor, i);

type Rare = Pick<WatchRound, 'player' | 'place' | 't' | 'ability'>;
/** Bots drift towards one site. Our own setting for "what if", like the play styles. */
export type Focus = number | undefined;

/** Five bots, one round. Support and lurker bots go last, because they need to know where the others are. */
export function squad(
  bots: Bot[],
  picks: Picks,
  g: MapInfo,
  floor: Floor,
  side: Side,
  roll: () => number,
  rare?: Rare | null,
  focus?: Focus
): Run[] {
  const out: Run[] = Array(bots.length),
    style = (b: Bot) => picks[b.player]?.style ?? 'normal',
    late = (b: Bot) => style(b) === 'support' || style(b) === 'lurker',
    enemy = spawn(g, floor, other(side));
  const far = (a: number, b: number) => Math.min(60, floor.apart(a, b));
  for (const i of [...bots.keys()].sort((a, b) => Number(late(bots[a])) - Number(late(bots[b])) || a - b)) {
    const b = bots[i], s = style(b), mates = out.filter(Boolean).map((r) => r.path);
    const near = (cell: number, step: number) => Math.min(...mates.map((p) => far(
      cell,
      p[Math.min(p.length - 1, (step * 5) / TICK)]
    )));
    const lean = s === 'aggressive' || s === 'careful' ? (place: number) => Math.exp(((s === 'careful' ? 1 : -1) * far(
        middle(g, floor, place),
        enemy
      )) / 5)
      : late(b) && mates.length ? (place: number, step: number) => Math.exp(((s === 'lurker' ? 1 : -1) * near(middle(
        g,
        floor,
        place
      ), step)) / 4) : undefined;
    const pull = focus === undefined ? lean : (place: number, step: number) => (lean?.(place, step) ?? 1)
      * Math.exp(-far(middle(g, floor, place), middle(g, floor, focus)) / 5);
    out[i] = play(b, floor, g.near, roll, rare?.player === b.player ? rare : undefined, pull);
  }
  return out;
}

export const rarePlays = (
  watch: WatchData,
  team: string,
  map: string,
  side: Side,
  bots: Bot[]
) => (watch.lists[`${team}|${map}`] ?? []).filter((r) => r.side === side && bots.some((b) => !b.typical && b.player
  === r.player && b.agent === r.agent));

/** Walks each drawn player from their spawn through their stops. */
export function walkPlan(plan: number[][], home: number, floor: Floor): number[][] {
  return plan.map((stops) => {
    let at = 0, from = home;
    const goals = stops.map((cell) => {
      const o = { t: at, cell };
      at += Math.min(LENGTH, floor.apart(from, cell)) / SPEED + 0.5;
      from = cell;
      return o;
    });
    return follow(floor, home, goals);
  });
}

/** One of our attack calls as five routes: everybody takes the way in of the call, except the one who watches a wall or a smoke. */
export type CallRun = { call: number; site: string; place: number; names: string[]; agents: (string | undefined)[]; first: number; watcher: { i: number; at: string } | null; stops: number[][] };
export function runOfCall(g: MapInfo, floor: Floor, o: { calls: { detail: string }[]; jobs: { name: string; agent: string | null; first: number[] }[] }, w: { call: number; site: string; line: [number, number][] }): CallRun | null {
  const place = g.places.findIndex((p) => p.name === w.site), first = o.jobs.findIndex((j) => j.first.includes(w.call));
  if (place < 0 || first < 0) return null;
  const said = o.calls[w.call]?.detail.match(/(\S+) watches (.+?) while the others go/), i = said ? o.jobs.findIndex((j) => j.name === said[1]) : -1,
    at = said ? g.places.findIndex((p) => p.name === said[2]) : -1, way = [...w.line.map(([c, r]) => floor.snap(Math.floor(r) * g.cols + Math.floor(c))), siteCell(g, floor, place)];
  return { call: w.call, site: w.site, place, names: o.jobs.map((j) => j.name), agents: o.jobs.map((j) => j.agent ?? undefined), first, watcher: i >= 0 && at >= 0 ? { i, at: said![2] } : null,
    stops: o.jobs.map((_, k) => (k === i && at >= 0 ? [siteCell(g, floor, at)] : way)) };
}
/** What came out of it: who reached the site and when, and the first enemy each of them would meet. Nobody shoots, so it names no winner. */
export function resultOf(g: MapInfo, c: CallRun, round: Pick<Round, 'ourPaths' | 'theirs' | 'meets'>, name: (p: string) => string, covers: { name: string; ability: string; place: string }[] = []): string[] {
  const came = c.names.flatMap((n, i) => { const k = i === c.watcher?.i ? -1 : round.ourPaths[i].findIndex((x) => g.near[x] === c.place); return k < 0 ? [] : [{ n, t: k * TICK }]; }).sort((a, b) => a.t - b.t),
    going = c.names.length - (c.watcher ? 1 : 0), [met] = round.meets.filter((m) => m.ours !== c.watcher?.i).sort((a, b) => a.t - b.t), w = c.watcher && round.meets.filter((m) => m.ours === c.watcher!.i).sort((a, b) => a.t - b.t)[0];
  const where = met && g.places[g.near[met.cell]].name, cover = covers.find((x) => x.place === where);
  return [`${came.length} of ${going} reached ${c.site}${came.length ? `, the first after ${Math.round(came[0].t)} seconds` : ''}.`,
    met ? `First enemy on the way: ${name(round.theirs[met.theirs].player)} near ${where}, after ${Math.round(met.t)} seconds. ${cover ? `The plan has ${cover.name}'s ${cover.ability} for that place: use it first.` : 'Who hides or blinds that place?'}` : 'Nobody on the way in.',
    ...(c.watcher ? [w ? `${c.names[c.watcher.i]} met ${name(round.theirs[w.theirs].player)} while watching ${c.watcher.at}.` : `${c.names[c.watcher.i]} watched ${c.watcher.at} and met nobody.`] : [])];
}

export type Setup = {
  d: MapData;
  g: MapInfo;
  floor: Floor;
  side: Side;
  theirs: Bot[];
  ours: Bot[];
  plan: number[][] | null;
  picks: Picks;
  rare: Rare[];
  focus?: Focus;
  /** Who walks the drawn routes, when it is one of our calls. */ names?: string[]
};
export type Line = {
  t: number;
  foe: boolean | null;
  boo: boolean;
  cell: number;
  who: string;
  text: string;
  ability?: string;
  /** like foe0 or us3 */ about?: string[]
};
export type Round = { theirs: Run[]; ours: Run[]; ourPaths: number[][]; meets: Meet[]; log: Line[] };

/** `plan` holds the walked paths of a drawn plan, or null when our own bots play. */
export function playRound(s: Setup, seed: number, boo: boolean): Round {
  const { d, g, floor } = s, name = (p: string) => d.players[p] ?? p, place = (i: number) => g.places[i].name;
  const roll = dice(seed * 7919), rare = boo && s.rare.length ? s.rare[Math.floor(roll() * s.rare.length)] : null;
  const theirs = squad(s.theirs, s.picks, g, floor, s.side, roll, rare, s.focus),
    ours = s.plan ? [] : squad(s.ours, s.picks, g, floor, other(s.side), roll),
    ourPaths = s.plan ?? ours.map((r) => r.path);
  const meets = meetings(ourPaths, theirs.map((r) => r.path), floor),
    our = (i: number) => (s.plan ? s.names?.[i] ?? `Your player ${i + 1}` : name(ours[i].player));
  const calls = (runs: Run[], foe: boolean): Line[] => runs.flatMap((r, i) => r.calls.map((c) => ({
    t: c.t,
    foe,
    boo: !!c.boo,
    cell: c.cell,
    who: name(r.player),
    text: `${name(r.player)}: ${nice(c.ability)}, ${place(c.place)}`,
    ability: c.ability,
    about: [`${foe ? 'foe' : 'us'}${i}`]
  })));
  const log = [
    ...calls(theirs, true),
    ...calls(ours, false),
    ...meets.map((m): Line => ({
      t: m.t,
      foe: null,
      boo: false,
      cell: m.cell,
      who: '',
      text: `${our(m.ours)} would meet ${name(theirs[m.theirs].player)} near ${place(g.near[m.cell])}`,
      about: [`us${m.ours}`, `foe${m.theirs}`]
    }))
  ].sort((a, b) => a.t - b.t);
  return { theirs, ours, ourPaths, meets, log };
}

export const MANY = 100;

/** Many rounds without the surprise: where the bots usually are, and who would be met. It repeats the past and forecasts nothing. */
export function tryMany(s: Setup, rounds = MANY) {
  const at = sites(s.g).map(() => 0),
    met = new Map<string, number>(),
    first: number[] = [],
    where = new Map<number, number>(),
    step = 20 / TICK,
    name = (i: number) => s.g.places[i].name,
    bump = <K>(m: Map<K, number>, k: K) => m.set(k, (m.get(k) ?? 0) + 1);
  for (let n = 1; n <= rounds; n++) {
    const r = playRound(s, n + 1000, false), m = r.meets;
    for (const { path } of r.theirs) {
      const i = sites(s.g).findIndex((x) => name(s.g.near[path[step]]).startsWith(`${name(x)[0]} `));
      if (i >= 0) at[i]++;
    }
    for (const j of new Set(m.map((x) => x.theirs))) bump(met, s.d.players[r.theirs[j].player] ?? r.theirs[j].player);
    if (m[0]) {
      first.push(m[0].t);
      bump(where, s.g.near[m[0].cell]);
    }
  }
  return {
    at: at.map((v) => v / rounds),
    met: [...met].sort((a, b) => b[1] - a[1]),
    rounds: first.length,
    first: first.sort((a, b) => a - b)[first.length >> 1],
    where: [...where].sort((a, b) => b[1] - a[1])[0]
  };
}

/** Everything needed to play a round again elsewhere. It holds choices only: no names typed by a person, and never someone's own rounds. */
export type Spec = {
  team: string;
  map: string;
  side: Side;
  seed: number;
  surprise: boolean;
  matches?: string[];
  ourMatches?: string[];
  plan?: number[][];
  picks?: Picks;
  focus?: number
};

export function setUp(d: MapData, watch: WatchData, files: Files, spec: Spec): Setup {
  const g = d.maps[spec.map],
    floor = new Floor(g),
    picks = spec.picks ?? {},
    chosen = (t: BotTeam, ids?: string[]) => (ids ? t.matches.filter((m) => ids.includes(m.id)) : t.matches),
    us = other(spec.side);
  const theirs = botsFor(
    d,
    files.theirs,
    chosen(files.theirs, spec.matches),
    files.leagues[spec.side],
    files.typical[spec.side],
    picks
  );
  const ours = spec.plan ? [] : botsFor(
    d,
    files.ours,
    chosen(files.ours, spec.ourMatches),
    files.leagues[us],
    files.typical[us],
    picks
  );
  return {
    d,
    g,
    floor,
    side: spec.side,
    theirs,
    ours,
    plan: spec.plan ? walkPlan(spec.plan, spawn(g, floor, us), floor) : null,
    picks,
    rare: rarePlays(watch, spec.team, spec.map, spec.side, theirs),
    focus: spec.focus
  };
}

export const fileNames = (team: string, map: string, side: Side) => ({
  theirs: `${team}-${map}-${side}`,
  ours: `${CLOUD9_GC}-${map}-${other(side)}`
});
