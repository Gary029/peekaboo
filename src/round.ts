// One practice round, from the published counts. The website, the MCP server and the chat all use this, so they always talk about the same round.
import {
  BLIND,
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
import { counterOf } from './counters.ts';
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

/** One of our smokes or flashes in a call. `who`: the player's number in the five. `t`: null until the routes are known. */
export type OurCast = { who: number; name: string; ability: string; place: string; cell: number; smoke: boolean; seconds: number };
/** One of our attack calls as five routes: everybody takes the way in of the call, except the one who watches a wall or a smoke.
 * `look`: for a call that says "when C Site is full", all five first stand on the way to that site and look. */
export type CallRun = { call: number; site: string; place: number; names: string[]; agents: (string | undefined)[]; first: number; watcher: { i: number; at: string } | null; stops: number[][];
  look: { site: string; at: string; cell: number } | null; casts: OurCast[] };
type CallCover = { player: string; ability: string; place: string; smoke: boolean };
export type CallOrders = { calls: { detail: string }[]; jobs: { player: string; name: string; agent: string | null; first: number[] }[]; covers?: CallCover[][]; ways?: { site: string; names: string[]; line: [number, number][] }[] };
export function runOfCall(g: MapInfo, floor: Floor, o: CallOrders, w: { call: number; site: string; line: [number, number][] }): CallRun | null {
  const spotOf = (n?: string) => g.places.findIndex((p) => p.name === n), place = spotOf(w.site), first = o.jobs.findIndex((j) => j.first.includes(w.call));
  if (place < 0 || first < 0) return null;
  const words = o.calls[w.call]?.detail ?? '', said = words.match(/(\S+) watches (.+?) while the others go/), i = said ? o.jobs.findIndex((j) => j.name === said[1]) : -1,
    at = said ? spotOf(said[2]) : -1, way = [...w.line.map(([c, r]) => floor.snap(Math.floor(r) * g.cols + Math.floor(c))), siteCell(g, floor, place)];
  const full = words.match(/when ([A-C] Site) is full/)?.[1], before = full && full !== w.site ? o.ways?.find((x) => x.site === full) : undefined, door = spotOf(before?.names[0]);
  return { call: w.call, site: w.site, place, names: o.jobs.map((j) => j.name), agents: o.jobs.map((j) => j.agent ?? undefined), first, watcher: i >= 0 && at >= 0 ? { i, at: said![2] } : null,
    stops: o.jobs.map((_, k) => (k === i && at >= 0 ? [siteCell(g, floor, at)] : way)),
    look: before && door >= 0 ? { site: before.site, at: g.places[door].name, cell: siteCell(g, floor, door) } : null,
    casts: (o.covers?.[w.call] ?? []).flatMap((c) => { const who = o.jobs.findIndex((j) => j.player === c.player), p = spotOf(c.place);
      return who < 0 || p < 0 ? [] : [{ who, name: o.jobs[who].name, ability: c.ability, place: c.place, cell: siteCell(g, floor, p), smoke: c.smoke,
        seconds: c.smoke ? counterOf(c.ability.toLowerCase().replace(/ /g, '-'))?.seconds ?? 15 : BLIND }]; }) };
}
/** Seconds of looking at the first site before we switch. Our own setting. */
export const LOOK = 2.5;
/** The five walked routes, the second at which we switch, and when each of our abilities goes off: a smoke just before the first of us arrives, a flash as they walk in. */
export function pathsOfCall(c: CallRun, home: number, floor: Floor, near: number[]): { paths: number[][]; switchAt: number | null; casts: (OurCast & { t: number })[] } {
  const half = (t: number) => Math.ceil(t * 2) / 2, switchAt = c.look ? half(floor.apart(home, c.look.cell) / SPEED + LOOK) : null;
  const long = (from: number, l: number[]) => l.reduce((n, x, k) => n + floor.apart(k ? l[k - 1] : from, x), 0);
  const paths = switchAt === null ? walkPlan(c.stops, home, floor) : c.stops.map((stops) => {
    // From there we join the way in where that is shortest, not back at our spawn. The last two places before the site always stay: they are what the call says.
    const from = c.look!.cell, door = stops.findLastIndex((x) => near[x] !== c.place), rest = stops.slice(0, Math.max(0, door - 1) + 1).map((_, k) => stops.slice(k)).sort((a, b) => long(from, a) - long(from, b))[0];
    let t = switchAt, at = from;
    return follow(floor, home, [{ t: 0, cell: from }, ...rest.map((cell) => { const o = { t, cell }; t += Math.min(LENGTH, floor.apart(at, cell)) / SPEED + 0.5; at = cell; return o; })]);
  });
  const lead = paths[c.first]; let last = -Infinity;
  const casts = c.casts.flatMap((x) => {
    const k = lead.findIndex((cell, n) => n * TICK >= (switchAt ?? 0) && floor.apart(cell, x.cell) <= (x.smoke ? 9 : 2));
    if (k < 0) return [];
    last = Math.max(k * TICK, last + 1);
    return [{ ...x, t: last }];
  });
  return { paths, switchAt, casts };
}
/** How many of them stood near a site at a second of the round. */
export const nearSite = (g: MapInfo, theirs: Pick<Run, 'path'>[], site: string, t: number) => theirs.filter((r) => g.places[g.near[r.path[Math.round(t / TICK)]]]?.name[0] === site[0]
  && /^[A-C] /.test(g.places[g.near[r.path[Math.round(t / TICK)]]].name)).length;
/** From three of them on, a site counts as full. */
export const FULL = 3;
/** The next round in which this call is the right one: the first site is full when we look, and nobody met us before. The seed itself when there is none. */
export function roundFor(s: Setup, c: CallRun, switchAt: number | null, seed: number): number {
  if (!c.look || switchAt === null) return seed;
  for (let k = seed; k < seed + 200; k++) { const r = playRound(s, k, false); if (nearSite(s.g, r.theirs, c.look.site, switchAt) >= FULL && !r.meets.some((m) => m.t <= switchAt)) return k; }
  return seed;
}
/** What came out of it: whether the first site was full, who reached the site and when, and the first enemy each of them would meet. Nobody shoots, so it names no winner.
 * `plain`: the same round without our smokes and flashes, to compare. */
export function resultOf(g: MapInfo, c: CallRun, round: Pick<Round, 'ourPaths' | 'theirs' | 'meets'>, name: (p: string) => string, o: { switchAt?: number | null; casts?: Pick<OurCast, 'name' | 'ability' | 'place'>[]; plain?: Meet[]; fell?: string } = {}): string[] {
  const came = c.names.flatMap((n, i) => { const k = i === c.watcher?.i ? -1 : round.ourPaths[i].findIndex((x) => g.near[x] === c.place); return k < 0 ? [] : [{ n, t: k * TICK }]; }).sort((a, b) => a.t - b.t),
    going = c.names.length - (c.watcher ? 1 : 0), firstOf = (l: Meet[]) => l.filter((m) => m.ours !== c.watcher?.i).sort((a, b) => a.t - b.t)[0], met = firstOf(round.meets), w = c.watcher && round.meets.filter((m) => m.ours === c.watcher!.i).sort((a, b) => a.t - b.t)[0];
  const tell = (m: Meet) => `${name(round.theirs[m.theirs].player)}${m.far ? ', whose Operator could see us' : ''} near ${g.places[g.near[m.cell]].name}, after ${Math.round(m.t)} seconds`, plain = o.plain && firstOf(o.plain), casts = o.casts ?? [];
  const seen = c.look && o.switchAt ? nearSite(g, round.theirs, c.look.site, o.switchAt) : 0;
  return [...(c.look && o.switchAt ? [`After ${Math.round(o.switchAt)} seconds, ${seen} of them were near ${c.look.site}. ${seen >= FULL ? 'That is full, so we switched.' : 'That is not full: here call 1 was the better one.'}`] : []),
    ...(casts.length ? [`${casts.map((x, i) => `${i ? 'then ' : ''}${x.name}'s ${x.ability}${casts[i - 1]?.place === x.place ? '' : ` at ${x.place}`}`).join(', ')}, then ${c.names[c.first]} went in.`] : []),
    `${came.length} of ${going} reached ${c.site}${came.length ? `, the first after ${Math.round(came[0].t)} seconds` : ''}.`,
    met ? `First enemy on the way: ${tell(met)}${met.blind ? ', blind from our flash' : ''}.${casts.length || met.blind ? '' : ' Who hides or blinds that place?'}` : 'Nobody met them on the way.',
    ...(o.plain && casts.length ? [plain ? `The same round without our abilities: ${tell(plain)}, and nothing blinds them.` : 'The same round without our abilities: nobody either.'] : []),
    ...(c.watcher ? [`${o.fell ? `${o.fell} ` : ''}${w ? `${c.names[c.watcher.i]} met ${name(round.theirs[w.theirs].player)} while watching ${c.watcher.at}.` : `${c.names[c.watcher.i]} watched ${c.watcher.at} and met nobody.`}`] : [])];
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
  /** Who walks the drawn routes, when it is one of our calls. */ names?: string[];
  /** Our own smokes and flashes in that call. */ casts?: (OurCast & { t: number })[];
  /** One of theirs has the Operator, and waits at a place when we know one. */ op?: Holds | null
};
/** `cell` is null when the counts show no clear place: then they walk as usual. */
export type Holds = { player: string; place: number; cell: number | null };
/** The Operator round of one bot: they go to the place and wait. An ability they used somewhere else has no place in it. */
const waits = (r: Run, op: Holds, floor: Floor): Run => (op.cell === null ? r : { ...r, path: follow(floor, r.path[0], [{ t: 0, cell: op.cell }]),
  places: r.places.map(() => op.place), calls: r.calls.filter((c) => c.place === op.place) });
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
  const { op } = s, odd = op ? s.rare.filter((r) => r.player !== op.player) : s.rare;
  const roll = dice(seed * 7919), rare = boo && odd.length ? odd[Math.floor(roll() * odd.length)] : null;
  const theirs = squad(s.theirs, s.picks, g, floor, s.side, roll, rare, s.focus).map((r) => (r.player === op?.player ? waits(r, op, floor) : r)),
    ours = s.plan ? [] : squad(s.ours, s.picks, g, floor, other(s.side), roll),
    ourPaths = s.plan ?? ours.map((r) => r.path);
  const casts = s.plan ? s.casts ?? [] : [], meets = meetings(ourPaths, theirs.map((r) => r.path), floor, 3, casts, op ? theirs.findIndex((r) => r.player === op.player) : undefined),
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
    ...casts.map((c): Line => ({ t: c.t, foe: false, boo: false, cell: c.cell, who: c.name, text: `${c.name}: ${c.ability}, ${c.place}`, ability: c.ability.toLowerCase().replace(/ /g, '-'), about: [`us${c.who}`] })),
    ...meets.map((m): Line => ({
      t: m.t,
      foe: null,
      boo: false,
      cell: m.cell,
      who: '',
      text: `${m.far ? `${name(theirs[m.theirs].player)}'s Operator could see ${our(m.ours)}` : `${our(m.ours)} would meet ${name(theirs[m.theirs].player)}`} near ${place(g.near[m.cell])}${m.blind ? ', blind from our flash' : ''}`,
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
  focus?: number;
  /** Their player with the Operator, and where they wait. */ op?: { player: string; place: number | null }
};
export const holds = (g: MapInfo, floor: Floor, op?: Spec['op'] | null): Holds | null => (op
  ? { player: op.player, place: op.place ?? -1, cell: op.place === null ? null : siteCell(g, floor, op.place) } : null);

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
    focus: spec.focus,
    op: holds(g, floor, spec.op)
  };
}

export const fileNames = (team: string, map: string, side: Side) => ({
  theirs: `${team}-${map}-${side}`,
  ours: `${CLOUD9_GC}-${map}-${other(side)}`
});
