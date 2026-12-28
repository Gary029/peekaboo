// The practice bots. Abilities come from one real player's chosen matches: which one, where and when.
// In the published files small numbers are hidden (see HIDE), and the gaps are filled with what players of that agent usually do.
// Walking comes from all players of the agent, because alone a player's past walks did not describe their next match any better
// (npm run check:bots). Only rounds that a user adds also bring their own walks.
// It never aims and nobody wins: the data does not say enough about fights to pretend otherwise.
import type { MapInfo } from './data.ts';

export const STEP = 5, STEPS = 9, LENGTH = STEP * (STEPS - 1); // a choice every 5 s, for 40 s
/** One player in one match, as counts only. `walk`: step, from place (-1 = not known), to place, rounds. `spots`: place, cell, times.
 * `uses`: ability, step (-1 = before the round), place, rounds. With `hidden`, walks and small numbers were taken out, and the step is
 * the start of a part of the round. */
export type Log = { agent: string; rounds: number; walk: number[]; spots: number[]; uses: number[]; hidden?: true };
export type OwnSample = { round: string; player: string; agent: string; uses: Use[] };
export type BotMatch = {
  id: string;
  date: string;
  foe: string;
  rounds: number;
  players: Record<string, Log>;
  samples?: OwnSample[]
};
export type BotTeam = {
  team: string;
  map: string;
  side: 'attack' | 'defend';
  abilities: string[];
  matches: BotMatch[];
  /** Only for a team without rounds: who walks. */ line?: string[];
  name?: string
};
/** One player's round as squares at 0, 5, 10 ... s. Null when there is no position, or after they were out. */
export type Walk = (number | null)[];
export type Use = { ability: string; step: number; cell: number };
/** Everyone together, by agent, for one map and side. */
export type League = Record<string, Log>;
/** How everyone uses each agent's abilities on one map and side. For a bot whose agent was changed to one the player never played. */
export type Typical = { abilities: string[]; uses: Record<string, number[]> };
/** `typical` means the agent was picked by hand and the player has no rounds with it, so nothing here is the player's own. */
export type Bot = {
  player: string;
  agent: string;
  rounds: number;
  typical?: boolean;
  at: Map<number, number>[];
  next: Map<string, Map<number, number>>;
  spots: Map<number, Map<number, number>>;
  uses: [step: number, place: number, rounds: number][][];
  abilities: string[]
};
export type Call = { t: number; ability: string; place: number; cell: number; boo?: boolean };
/** Where a bot is every half second, and what it uses. */
export type Run = { player: string; agent: string; path: number[]; places: number[]; calls: Call[] };

const bump = <K>(m: Map<K, number>, k: K, n: number) => m.set(k, (m.get(k) ?? 0) + n);
const into = <K>(m: Map<K, Map<number, number>>, k: K) => {
  let v = m.get(k);
  if (!v) m.set(k, (v = new Map()));
  return v;
};
const sum = (m: Map<number, number>) => {
  let n = 0;
  for (const v of m.values()) n += v;
  return n;
};

/** One player's rounds as counts. Which round a count came from is not kept. */
export function toLog(
  rounds: { agent: string; walk: Walk; uses: Use[] }[],
  near: number[],
  ability: (a: string) => number
): Log {
  const walks = new Map<string, number>(), spots = new Map<string, number>(), uses = new Map<string, number>();
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1),
    flat = (m: Map<string, number>) => [...m].flatMap(([k, n]) => [...k.split('|').map(Number), n]);
  for (const r of rounds) {
    r.walk.forEach((c, s) => {
      if (c === null) return;
      const from = s ? r.walk[s - 1] : null;
      bump(walks, `${s}|${from === null ? -1 : near[from]}|${near[c]}`);
      bump(spots, `${near[c]}|${c}`);
    });
    const once = new Set<string>(); // the first use of each ability is the one that shows the plan
    for (const u of r.uses) if (!once.has(u.ability)) {
      once.add(u.ability);
      bump(uses, `${ability(u.ability)}|${u.step}|${near[u.cell]}`);
    }
  }
  return { agent: rounds[0].agent, rounds: rounds.length, walk: flat(walks), spots: flat(spots), uses: flat(uses) };
}

/** Published bot files never show a number under this one. A small number in one match can point to a single round. */
export const HIDE = 5;
/** Before the round, its first 20 seconds, and later. */
export const partOf = (step: number) => (step < 0 ? -1 : step < 4 ? 0 : 4);
/** The league entry for agents that too few people played to show on their own. */
export const ANYONE = '';

/** One match, safe to publish: only what a player did in at least HIDE rounds, by part of the round. No walks. */
export function hideSmall(l: Log): Log {
  const seen = new Map<string, number>();
  for (let i = 0; i < l.uses.length; i += 4) bump(
    seen,
    `${l.uses[i]}|${partOf(l.uses[i + 1])}|${l.uses[i + 2]}`,
    l.uses[i + 3]
  );
  return {
    agent: l.agent,
    rounds: l.rounds,
    walk: [],
    spots: [],
    uses: [...seen].flatMap(([k, n]) => (n >= HIDE ? [...k.split('|').map(Number), n] : [])),
    hidden: true
  };
}

/** Everyone together, without the small numbers. For abilities the rest grows a little, so that each is still used as often. */
export function thin(l: Log): Log {
  const rows = (v: number[], w: number) => Array.from({ length: v.length / w }, (_, i) => v.slice(i * w, i * w + w)),
    big = (v: number[], w: number) => rows(v, w).filter((r) => r[w - 1] >= HIDE);
  const all = new Map<number, number>(), kept = new Map<number, number>(), uses = big(l.uses, 4);
  for (const [a, , , n] of rows(l.uses, 4)) bump(all, a, n);
  for (const [a, , , n] of uses) bump(kept, a, n);
  return {
    ...l,
    walk: big(l.walk, 4).flat(),
    spots: big(l.spots, 3).flat(),
    uses: uses.flatMap(([a, s, p, n]) => [a, s, p, Math.round((n * all.get(a)!) / kept.get(a)!)])
  };
}

type Uses = Map<string, [step: number, place: number, rounds: number][]>;
const byName = (abilities: string[], uses: number[] = []): Uses => {
  const out: Uses = new Map();
  for (let i = 0; i < uses.length; i += 4) {
    const a = abilities[uses[i]];
    out.set(a, [...(out.get(a) ?? []), [uses[i + 1], uses[i + 2], uses[i + 3]]]);
  }
  return out;
};

/** Fills the hidden part of one match with what players of the agent usually do, `rounds` of them. Nothing here is a guess of the real number. */
function fill(own: Uses, l: Log, usual: Uses, rounds: number): Uses {
  const out: Uses = new Map();
  for (const a of new Set([...own.keys(), ...usual.keys()])) {
    const shown = own.get(a) ?? [], like = usual.get(a) ?? [],
      same = (s: number, p: number) => shown.some(([x, y]) => x === partOf(s) && y === p);
    // The seconds inside a part of the round are not published for one player, so they follow the others.
    const rows = shown.flatMap(([part, place, n]): [number, number, number][] => {
      const when = like.filter(([s, p]) => p === place && partOf(s) === part),
        sum = when.reduce((t, x) => t + x[2], 0);
      return sum ? when.map(([s, , m]) => [s, place, (n * m) / sum]) : [[part < 0 ? -1 : part + 1, place, n]];
    });
    const rest = like.filter(([s, p]) => !same(s, p)),
      left = l.rounds - shown.reduce((t, x) => t + x[2], 0),
      never = Math.max(0, rounds - like.reduce((t, x) => t + x[2], 0)),
      of = never + rest.reduce((t, x) => t + x[2], 0);
    if (left > 0 && of) rows.push(...rest.map(([s, p, m]): [number, number, number] => [s, p, (left * m) / of]));
    out.set(a, rows);
  }
  return out;
}

/** Other players of the agent count as much as this many rounds that a user added. */
export const OWN = 80;

/** Adds the chosen matches together. Each player gets the agent they played most in them. */
/** The name of a team that we have no rounds of here: five of the agents that are played most, as any player plays them. */
export const TYPICAL = 'typical';
export function makeBots(
  data: BotTeam,
  matches: BotMatch[],
  players: string[],
  league: League = {},
  want: Record<string, string> = {},
  typical?: Typical
): Bot[] {
  return players.flatMap((player) => {
    const logs = matches.flatMap((m) => m.players[player] ?? []), agents = new Map<string, number>();
    for (const l of logs) bump(agents, l.agent, l.rounds);
    let [agent, rounds] = [...agents].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    const pick = want[player];
    if (!rounds && !(data.team === TYPICAL && pick)) return [];
    const strange = !!pick && !agents.has(pick) && !!league[pick] && !!typical?.uses[pick];
    if (pick && (strange || agents.has(pick))) {
      agent = pick;
      rounds = agents.get(pick) ?? league[pick].rounds;
    }
    const usual = byName(typical?.abilities ?? [], typical?.uses[agent]), mine = logs.filter((l) => l.agent === agent),
      list = strange ? typical!.abilities : mine.some((l) => l.hidden) ? [...new Set([
        ...data.abilities,
        ...usual.keys()
      ])] : data.abilities,
      bot: Bot = {
        player,
        agent,
        rounds, ...(strange && { typical: true }),
        at: Array.from({ length: STEPS }, () => new Map()),
        next: new Map(),
        spots: new Map(),
        uses: list.map(() => []),
        abilities: list
      };
    const uses = (u: Uses) => { for (const [a, rows] of u) bot.uses[list.indexOf(a)].push(...rows); };
    const walks = (l: Log, w: number) => {
      for (let i = 0; i < l.walk.length; i += 4) {
        const [s, from, to, n] = l.walk.slice(i, i + 4);
        bump(bot.at[s], to, n * w);
        if (from >= 0) bump(into(bot.next, `${s}|${from}`), to, n * w);
      }
      for (let i = 0; i < l.spots.length; i += 3) bump(into(bot.spots, l.spots[i]), l.spots[i + 1], l.spots[i + 2] * w);
    };
    const all = league[agent] ?? league[ANYONE];
    if (all) walks(all, OWN / all.rounds);
    if (strange) uses(usual);
    else for (const l of mine) {
      const own = byName(data.abilities, l.uses);
      walks(l, 1);
      uses(l.hidden ? fill(own, l, usual, league[agent]?.rounds ?? 0) : own);
    }
    return bot.at[0].size ? [bot] : [];
  });
}

/** Walking on the map's squares. Distances are kept, because a hundred rounds ask for the same ones again. */
export class Floor {
  readonly open: Set<number>;
  private readonly far = new Map<number, Map<number, number>>();
  get cols() { return this.map.cols; }
  private readonly map: Pick<MapInfo, 'cols' | 'rows' | 'outline' | 'near'>;

  constructor(map: Pick<MapInfo, 'cols' | 'rows' | 'outline' | 'near'>) {
    this.map = map;
    this.open = new Set(map.outline);
  }

  /** The nearest walkable square. */
  snap(cell: number): number {
    if (this.open.has(cell)) return cell;
    const { cols } = this.map, x = cell % cols, y = Math.floor(cell / cols);
    let best = this.map.outline[0], d = Infinity;
    for (const c of this.map.outline) {
      const e = Math.hypot((c % cols) - x, Math.floor(c / cols) - y);
      if (e < d) {
        d = e;
        best = c;
      }
    }
    return best;
  }

  /** Walking distance from every square to `goal`, in squares. No cutting through closed corners. */
  to(goal: number): Map<number, number> {
    const known = this.far.get(goal);
    if (known) return known;
    const { cols, rows } = this.map, dist = new Map([[goal, 0]]), rings: number[][] = [[goal]];
    // Steps cost 1 or 1.4, so squares are handled in tenths of a square.
    for (let r = 0; r < rings.length; r++) for (const c of rings[r] ?? []) {
      if (Math.round(dist.get(c)! * 10) !== r) continue;
      const x = c % cols, y = Math.floor(c / cols);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const nx = x + dx, ny = y + dy, n = ny * cols + nx, d = dist.get(c)! + (dx && dy ? 1.4 : 1);
        if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= cols || ny >= rows || !this.open.has(n)) continue;
        if (dx && dy && !(this.open.has(y * cols + nx) && this.open.has(ny * cols + x))) continue;
        if (d < (dist.get(n) ?? Infinity) - 0.01) {
          dist.set(n, d);
          (rings[Math.round(d * 10)] ??= []).push(n);
        }
      }
    }
    this.far.set(goal, dist);
    return dist;
  }

  apart(a: number, b: number): number { return this.to(b).get(a) ?? Infinity; }

  /** One square closer to the goal. */
  toward(from: number, goal: number): number {
    const dist = this.to(goal), { cols } = this.map;
    let best = from, d = dist.get(from) ?? Infinity;
    if (d === Infinity) return goal;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const x = (from % cols) + dx, n = from + dy * cols + dx;
      if (x < 0 || x >= cols) continue;
      if (dx && dy && !(this.open.has(from + dx) && this.open.has(from + dy * cols))) continue;
      const e = (dist.get(n) ?? Infinity) + (dx && dy ? 1.4 : dx || dy ? 1 : 0);
      if (e < d + 1.41 && (dist.get(n) ?? Infinity) < (dist.get(best) ?? Infinity)) best = n;
    }
    return best;
  }
}

/** Repeatable chance, so a round can be played again exactly. */
export function dice(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(m: Map<number, number>, roll: () => number): number {
  let x = roll() * sum(m);
  for (const [k, n] of m) {
    x -= n;
    if (x < 0) return k;
  }
  return [...m.keys()].at(-1)!;
}

export const TICK = 0.5, SPEED = 1.7; // half seconds; 1.7 squares is 6.8 m a second, about a full run
/** Walks along the given squares, one after another, and waits at the last. */
export function follow(floor: Floor, start: number, goals: { t: number; cell: number }[], length = LENGTH): number[] {
  const path = [start];
  let at = start, left = 0, i = 0;
  for (let t = TICK; t <= length; t += TICK) {
    while (goals[i + 1] && goals[i + 1].t < t) i++;
    left = Math.min(left + SPEED * TICK, 1.9);
    const goal = goals[i]?.cell ?? at;
    if (goals[i] && goals[i].t < t && at !== goal && left >= 1) {
      const n = floor.toward(at, goal),
        slant = n % 1 === 0 && Math.abs(floor.apart(at, goal) - floor.apart(n, goal)) > 1.2;
      left -= slant ? 1.4 : 1;
      at = n;
    }
    path.push(at);
  }
  return path;
}

const REACH = STEP * SPEED + 2;

/** One round for one bot. `boo` sends it to a place where this player once did something unusual. `lean` makes some places more likely than in the data. */
export function play(
  bot: Bot,
  floor: Floor,
  near: number[],
  roll: () => number,
  boo?: { place: number; t: number; ability: string },
  lean?: (place: number, step: number) => number
): Run {
  const spot = (place: number, from?: number) => {
    let all = bot.spots.get(place);
    if (!all) all =
      new Map(near.flatMap((p, c) => (p === place && floor.open.has(c) ? [[c, 1] as [number, number]] : [])));
    if (!all.size) return floor.snap(Math.max(0, near.indexOf(place)));
    if (from === undefined) return floor.snap(pick(all, roll));
    const walk = floor.to(from), close = new Map<number, number>();
    for (const [c, n] of all) if ((walk.get(floor.snap(c)) ?? Infinity) <= REACH) close.set(c, n);
    return floor.snap(pick(close.size ? close : all, roll));
  };
  // Abilities first, as often as the player really used them. Then the bot walks so that it is there in time.
  const calls: Call[] = [], due = new Map<number, Call>();
  bot.abilities.forEach((ability, a) => {
    let x = roll() * bot.rounds;
    const hit = bot.uses[a].find(([, , n]) => {
      x -= n;
      return x < 0;
    });
    if (!hit || ability === boo?.ability) return;
    const [s, place] = hit,
      call: Call = {
        t: s < 0 ? 0 : Math.min(LENGTH, Math.round((s + roll()) * STEP)),
        ability,
        place,
        cell: spot(place)
      };
    calls.push(call);
    if (s >= 0 && !due.has(s)) due.set(s, call);
  });
  if (boo) {
    const s = Math.min(STEPS - 2, Math.max(1, Math.round(boo.t / STEP))),
      call: Call = { t: s * STEP + 2, ability: boo.ability, place: boo.place, cell: spot(boo.place), boo: true };
    calls.push(call);
    due.set(s, call);
  }
  const places: number[] = [], goals: { t: number; cell: number }[] = [];
  let place = pick(bot.at[0], roll), cell = spot(place);
  const start = cell;
  places.push(place);
  for (let s = 1; s < STEPS; s++) {
    const [f, call] = [...due].sort((a, b) => a[0] - b[0]).find(([k]) => k >= s) ?? [];
    const now = call && (f === s || floor.apart(cell, call.cell) > (f! - s + 1) * STEP * SPEED * 0.8),
      all = bot.next.get(`${s}|${place}`),
      seen = all && lean ? new Map([...all].map(([p, n]) => [p, n * lean(p, s)])) : all;
    const next = now ? call.place : seen ? pick(seen, roll) : place;
    if (now ? call.cell !== cell : next !== place) {
      place = next;
      cell = now ? call.cell : spot(place, cell);
      goals.push({ t: (s - 1) * STEP, cell });
    }
    places.push(place);
  }
  return {
    player: bot.player,
    agent: bot.agent,
    path: follow(floor, start, goals),
    places,
    calls: calls.sort((a, b) => a.t - b.t)
  };
}

export type Meet = { t: number; ours: number; theirs: number; cell: number; /** Our flash went off a moment before, close to them. */ blind?: true; /** Seen from far with the Operator, not met on foot. */ far?: true };
/** One of our own smokes or flashes: where, when and for how long. */
export type Screen = { t: number; cell: number; smoke: boolean; seconds: number };
/** Our own settings, not counted from matches: how far a smoke and a flash reach here, in squares of about 4 m. */
export const SMOKE_REACH = 2, FLASH_REACH = 5, BLIND = 2;
/** How far their Operator sees over open ground, in squares. Our own setting too. */
export const SCOPE = 8;
/** The squares between two squares, or null when something that is not floor lies between them. */
export function sight(floor: Floor, a: number, b: number, far = SCOPE): number[] | null {
  const [ax, ay, bx, by] = [a % floor.cols, Math.floor(a / floor.cols), b % floor.cols, Math.floor(b / floor.cols)], long = Math.hypot(bx - ax, by - ay);
  if (long > far) return null;
  const n = Math.max(1, Math.ceil(long * 2)), l = Array.from({ length: n + 1 }, (_, i) => Math.round(ay + ((by - ay) * i) / n) * floor.cols + Math.round(ax + ((bx - ax) * i) / n));
  return l.every((c) => floor.open.has(c)) ? l : null;
}

/** When one of ours and one of theirs first come within `close` squares, on foot. Inside our smoke they only see each other from one square away.
 * `scope`: which of theirs holds the Operator. That one also sees us from far, over open ground and not through a smoke. */
export function meetings(ours: number[][], theirs: number[][], floor: Floor, close = 3, screens: Screen[] = [], scope?: number): Meet[] {
  const out: Meet[] = [], on = (s: Screen, t: number) => t >= s.t && t <= s.t + s.seconds, smokes = screens.filter((s) => s.smoke), flashes = screens.filter((s) => !s.smoke);
  ours.forEach((a, i) => theirs.forEach((b, j) => {
    const hidden = (k: number) => smokes.some((s) => on(s, k * TICK) && (floor.apart(a[k], s.cell) <= SMOKE_REACH || floor.apart(b[k], s.cell) <= SMOKE_REACH));
    const near = (k: number) => { const d = floor.apart(a[k], b[k]); return d <= close && (d <= 1 || !hidden(k)); },
      seen = (k: number) => j === scope && !!sight(floor, a[k], b[k])?.every((c) => !smokes.some((s) => on(s, k * TICK) && floor.apart(c, s.cell) <= SMOKE_REACH));
    const n = a.findIndex((_, k) => k > 0 && b[k] !== undefined && (near(k) || seen(k)));
    if (n > 0) out.push({ t: n * TICK, ours: i, theirs: j, cell: a[n], ...(!near(n) && { far: true as const }),
      ...(flashes.some((s) => on(s, n * TICK) && floor.apart(b[Math.min(b.length - 1, Math.round(s.t / TICK))], s.cell) <= FLASH_REACH) && { blind: true as const }) });
  }));
  return out.sort((a, b) => a.t - b.t);
}
