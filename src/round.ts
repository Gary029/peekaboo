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
  sight,
  SPEED,
  TICK,
  TYPICAL,
  type Bot,
  type BotMatch,
  type BotTeam,
  type League,
  type Meet,
  type Run,
  type Typical
} from './bots.ts';
import { nice } from './cards.ts';
import { typeOf, TYPES } from './agent-types.ts';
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

const ANY = 'any-';
/** Five bots for a team that we have no rounds of here: the most played Duelists, Initiator, Controller and Sentinel, and the agents that our calls are about. They carry no player's name. */
export function typicalTeam(map: string, side: Side, typical: Typical, league: League, must: string[] = []): BotTeam {
  const l = Object.keys(typical.uses).filter((a) => league[a]).sort((a, b) => league[b].rounds - league[a].rounds), five = [...new Set(must.filter((a) => l.includes(a)))].slice(0, 5);
  for (const type of [...TYPES, 'Duelist'] as const) { const have = five.filter((a) => typeOf(a) === type).length, want = type === 'Duelist' ? 2 : 1, a = have < want ? l.find((x) => typeOf(x) === type && !five.includes(x)) : undefined; if (a && five.length < 5) five.push(a); }
  for (const a of l) if (five.length < 5 && !five.includes(a)) five.push(a);
  return { team: TYPICAL, map, side, abilities: [], matches: [], line: five.map((a) => `${ANY}${a}`) };
}
export const typicalId = (agent: string) => `${ANY}${agent}`;

/** The latest line-up first, then whoever played the newest chosen match. */
export function botsFor(
  d: MapData,
  t: BotTeam,
  on: BotMatch[],
  league: League,
  typical: Typical,
  picks: Picks = {}
): Bot[] {
  if (t.team === TYPICAL) return makeBots(t, on, t.line ?? [], league, Object.fromEntries((t.line ?? []).map((p) => [p, picks[p]?.agent ?? p.slice(ANY.length)])), typical);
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
  look: { site: string; at: string; cell: number } | null; /** For "Look at B Site first": who looks, from where, and what they look for. */ peek: Peek | null; casts: OurCast[]; /** Our defence call: who holds which site, and the ability it is about. */ hold?: { sites: string[]; foe: string; ability: string | null; place: number; /** Whose job names no site. */ unsure?: string[] } };
/** `wait`: seconds that a wall or a slow stands before we go. `ability` is null when the call is about where a player stands. */
export type Peek = { at: string; place: number; cell: number; who: number[]; foe: string; ability: string | null; wait: number };
/** The player, agent and ability that a call is about, out of its habit. Their bots must play that agent, or the call answers nothing. */
export function aboutOf(habit = ''): { player: string; agent: string; ability: string } | null {
  const l = habit.replace(/^(?:seen|many)\|/, '').split('|');
  return l.length === 7 && /^(?:attack|defend)$/.test(l[2]) ? { player: l[3], agent: l[4], ability: l[5] } : null;
}
/** A call about their player with the Operator: that player, on the agent we saw it with. */
export function operatorOf(habit = ''): { player: string; agent: string; ability: string } | null {
  const l = habit.split('|');
  return l.length === 7 && l[0] === 'usual' && l[3] === 'op' ? { player: l[5], agent: l[6], ability: 'operator' } : null;
}
/** The same calls against stand-in bots: "their Viper" is then the bot that plays Viper. */
export const forTypical = <O extends CallOrders>(o: O): O => ({ ...o, calls: o.calls.map((c) => { const a = aboutOf(c.habit); return a ? { ...c, habit: c.habit!.replace(`|${a.player}|${a.agent}|`, `|${typicalId(a.agent)}|${a.agent}|`) } : c; }) });
type CallCover = { player: string; ability: string; place: string; smoke: boolean };
export type CallOrders = { calls: { detail: string; title?: string; habit?: string }[]; jobs: { player: string; name: string; agent: string | null; first: number[]; text?: string }[]; covers?: CallCover[][]; ways?: { site: string; names: string[]; line: [number, number][] }[] };
export function runOfCall(g: MapInfo, floor: Floor, o: CallOrders, w: { call: number; site: string; line: [number, number][] }): CallRun | null {
  const spotOf = (n?: string) => g.places.findIndex((p) => p.name === n), place = spotOf(w.site), first = o.jobs.findIndex((j) => j.first.includes(w.call));
  if (place < 0 || first < 0) return null;
  const words = o.calls[w.call]?.detail ?? '', said = words.match(/(\S+) watches (.+?) while the others go/), i = said ? o.jobs.findIndex((j) => j.name === said[1]) : -1,
    at = said ? spotOf(said[2]) : -1, way = [...w.line.map(([c, r]) => floor.snap(Math.floor(r) * g.cols + Math.floor(c))), siteCell(g, floor, place)];
  const full = words.match(/when ([A-C] Site) is full/)?.[1], before = full && full !== w.site ? o.ways?.find((x) => x.site === full) : undefined, door = spotOf(before?.names[0]);
  const peek = before ? null : peekOf(g, floor, o, w.call, first, i);
  return { call: w.call, site: w.site, place, names: o.jobs.map((j) => j.name), agents: o.jobs.map((j) => j.agent ?? undefined), first, watcher: i >= 0 && at >= 0 ? { i, at: said![2] } : null, peek,
    stops: o.jobs.map((_, k) => (k === i && at >= 0 ? [siteCell(g, floor, at)] : way)),
    look: before && door >= 0 ? { site: before.site, at: g.places[door].name, cell: siteCell(g, floor, door) } : null,
    // Every job is played: the smoke or flash for a dangerous place, and the site smokes that stand in the jobs.
    casts: [...(o.covers?.[w.call] ?? []).flatMap((c) => { const who = o.jobs.findIndex((j) => j.player === c.player), p = spotOf(c.place);
      return who < 0 || p < 0 ? [] : [{ who, name: o.jobs[who].name, ability: c.ability, place: c.place, cell: siteCell(g, floor, p), smoke: c.smoke,
        seconds: c.smoke ? counterOf(c.ability.toLowerCase().replace(/ /g, '-'))?.seconds ?? 15 : BLIND }]; }),
      ...siteSmokes(o, w.call, w.site, siteCell(g, floor, place)).filter((x) => x.who !== i && !(o.covers?.[w.call] ?? []).some((c) => c.player === o.jobs[x.who].player && c.ability === x.ability))] };
}
const attackLine = (j: CallOrders['jobs'][number]) => j.text?.split('\n').find((l) => l.startsWith('On attack')) ?? '';
/** A call that names no exact place for a smoke: then the ones whose job is to smoke that site do it there. */
const siteSmokes = (o: CallOrders, call: number, site: string, cell: number): OurCast[] => o.jobs.flatMap((j, who) => {
  const line = attackLine(j), part = line.split(/(?=\b[Cc]all \d)/).find((x) => new RegExp(`^call ${call + 1}\\b`, 'i').test(x)) ?? line, by = (x: string) => x.match(/smoke (?:[A-C] Site|the way in) with ([A-Z][a-z ]+)\./)?.[1],
    ability = by(part) ?? (/the same at/.test(part) ? by(line) : undefined);
  return ability && part.includes(site) ? [{ who, name: j.name, ability, place: site, cell, smoke: true, seconds: counterOf(ability.toLowerCase().replace(/ /g, '-'))?.seconds ?? 15 }] : [];
});
/** How close they go to look, in squares: they see the place and do not stand on it. */
const PEEK = 5;
function peekOf(g: MapInfo, floor: Floor, o: CallOrders, call: number, first: number, watcher: number): Peek | null {
  const { detail = '', title = '', habit } = o.calls[call] ?? {}, about = aboutOf(habit), show = /Show two early/.test(detail), at = detail.match(/Look at (.+?) first\./)?.[1] ?? (show ? title.match(/ from (.+?)(?: \(they|$)/)?.[1] : undefined),
    place = g.places.findIndex((p) => p.name === at), person = detail.match(/first\. (.+?) there\? \S+(?: of us)? watches /)?.[1];
  if (!at || place < 0 || (!about && !person)) return null;
  const goal = siteCell(g, floor, place), path = follow(floor, spawn(g, floor, 'attack'), [{ t: 0, cell: goal }]), cell = path.find((x) => sight(floor, x, goal, PEEK)) ?? goal,
    mate = o.jobs.findIndex((j, k) => k !== first && k !== watcher && attackLine(j).includes(`Trade ${o.jobs[first].name}.`));
  return { at, place, cell, who: [first, mate >= 0 ? mate : o.jobs.findIndex((_, k) => k !== first && k !== watcher)], foe: person ?? about!.player, ability: person ? null : about!.ability,
    wait: Number(detail.match(/(?:wait|lasts about) (\d+) seconds/)?.[1] ?? 0) };
}
/** Seconds of looking at the first site before we switch. Our own setting. */
export const LOOK = 2.5;
export type Acted = { paths: number[][]; switchAt: number | null; /** When the two who look are there, and when all go in. */ lookAt: number | null; goAt: number | null; casts: (OurCast & { t: number })[] };
/** The five walked routes, the second at which we switch, and when each of our abilities goes off: a smoke just before the first of us arrives, a flash as they walk in.
 * `up`: the second at which they use what the call waits for. */
export function pathsOfCall(c: CallRun, home: number, floor: Floor, near: number[], up: number | null = null): Acted {
  const half = (t: number) => Math.ceil(t * 2) / 2, switchAt = c.look ? half(floor.apart(home, c.look.cell) / SPEED + LOOK) : null;
  const long = (from: number, l: number[]) => l.reduce((n, x, k) => n + floor.apart(k ? l[k - 1] : from, x), 0);
  // Joins the way in where that is shortest, not back at our spawn. The last two places before the site always stay: they are what the call says.
  const doorOf = (stops: number[]) => stops.findLastIndex((x) => near[x] !== c.place), join = (from: number, stops: number[]) => stops.slice(0, Math.max(0, doorOf(stops) - 1) + 1).map((_, k) => stops.slice(k)).sort((a, b) => long(from, a) - long(from, b))[0];
  // Nobody crosses the site on the way back from a look: then they go back the way they came, as far as needed.
  const crosses = (l: number[]) => l.some((x, k) => { let at = l[k - 1]; if (!k) return false; for (let n = 0; at !== x && n < 200; n++) { at = floor.toward(at, x); if (at !== x && near[at] === c.place) return true; } return false; }),
    around = (cell: number, came: number[], stops: number[]) => { const plain = join(cell, stops); if (!crosses([cell, ...plain.slice(0, -1)])) return plain;
      const back = [...new Set(came)].reverse(), last = Math.max(0, stops.length - 2);
      for (const b of back) { const l = stops.slice(0, last + 1).map((_, k) => stops.slice(k)).filter((x) => !crosses([cell, b, ...x])).sort((p, q) => long(b, p) - long(b, q))[0]; if (l) return [b, ...l]; }
      return plain; };
  const walk = (from: number, t: number, l: number[]) => { let at = from; return l.map((cell) => { const o = { t, cell }; t += Math.min(LENGTH, floor.apart(at, cell)) / SPEED + 0.5; at = cell; return o; }); };
  let paths: number[][], goAt: number | null = null, lookAt: number | null = null;
  if (c.peek) {
    const { cell, who, wait } = c.peek, way = c.stops[c.first], door = doorOf(way), inside = way.slice(door + 1);
    lookAt = half(floor.apart(home, cell) / SPEED);
    // They look, or stay there until the wall or the slow is over.
    const off = Math.max(lookAt + LOOK, wait && up !== null ? up + wait : 0), looks = [{ t: 0, cell }, ...walk(cell, off, around(cell, follow(floor, home, [{ t: 0, cell }]), way.slice(0, door + 1)))];
    // Walked, not reckoned: corners cost a little more than the plain distance.
    const there = (l: { t: number; cell: number }[]) => { const last = l.at(-1)!, k = follow(floor, home, l, 2 * LENGTH).findIndex((x, n) => n * TICK >= last.t && x === last.cell); return k < 0 ? 2 * LENGTH : k * TICK; };
    // The others wait at the first place of the way in, not at the enemy's door, and leave so that all are at the last place together.
    const rest = way.slice(1, door + 1), start = floor.apart(home, way[0]) / SPEED + 0.5, takes = there([{ t: 0, cell: way[0] }, ...walk(way[0], 0, rest)]), waits = [{ t: 0, cell: way[0] }, ...walk(way[0], Math.max(start, there(looks) - (rest.length ? takes : 0)), rest)];
    goAt = half(Math.max(there(looks), rest.length ? there(waits) : start));
    paths = c.stops.map((stops, i) => (c.watcher?.i === i ? follow(floor, home, [{ t: 0, cell }, ...walk(cell, off, stops)]) : follow(floor, home, [...(who.includes(i) ? looks : waits), ...walk(way[door], goAt!, inside)])));
  } else paths = switchAt === null ? walkPlan(c.stops, home, floor)
    : c.stops.map((stops) => follow(floor, home, [{ t: 0, cell: c.look!.cell }, ...walk(c.look!.cell, switchAt, join(c.look!.cell, stops))]));
  const lead = paths[c.first], from = switchAt ?? goAt ?? 0; let last = -Infinity;
  const casts = c.casts.flatMap((x) => {
    const k = lead.findIndex((cell, n) => n * TICK >= from && floor.apart(cell, x.cell) <= (x.smoke ? 9 : 2));
    if (k < 0) return [];
    last = Math.max(k * TICK, last + 1);
    return [{ ...x, t: last }];
  });
  return { paths, switchAt, lookAt, goAt, casts };
}
/** The second at which the thing that the call looks for was there, or null. Their round never depends on ours, so it is known before we walk. */
export function cueOf(c: CallRun, theirs: Run[], near: number[], name: (p: string) => string, until = LENGTH): number | null {
  const p = c.peek ?? (c.hold?.foe ? c.hold : null);
  if (!p) return null;
  if (!p.ability) { const r = theirs.find((x) => name(x.player) === p.foe), k = r ? r.path.findIndex((cell, n) => n && near[cell] === p.place) : -1; return k >= 0 && k * TICK <= until ? k * TICK : null; }
  return theirs.find((r) => r.player === p.foe)?.calls.filter((x) => x.ability === p.ability && x.place === p.place && x.t <= until).sort((a, b) => a.t - b.t)[0]?.t ?? null;
}
/** How long the ones who look may wait for a wall or a slow. */
const PATIENT = 15;
const untilOf = (c: CallRun, a: Acted) => (c.peek?.wait ? PATIENT : (a.lookAt ?? 0) + LOOK);
/** Our five in one round of the call. Only a call that waits for something of theirs is different from round to round. */
export function actCall(s: Setup, c: CallRun, home: number, seed: number): Acted {
  const a = pathsOfCall(c, home, s.floor, s.g.near);
  if (!c.peek?.wait) return a;
  const up = cueOf(c, playRound({ ...s, plan: [], casts: undefined }, seed, false).theirs, s.g.near, (p) => s.d.players[p] ?? p, PATIENT);
  return up === null ? a : pathsOfCall(c, home, s.floor, s.g.near, up);
}
/** How many of them stood near a site at a second of the round. */
export const nearSite = (g: MapInfo, theirs: Pick<Run, 'path'>[], site: string, t: number) => theirs.filter((r) => g.places[g.near[r.path[Math.round(t / TICK)]]]?.name[0] === site[0]
  && /^[A-C] /.test(g.places[g.near[r.path[Math.round(t / TICK)]]].name)).length;
/** From three of them on, a site counts as full. */
export const FULL = 3;
/** How close to the middle of a site counts, in squares of about 4 m. Our own setting. A lobby next to their spawn is not the site yet. */
const CLOSE = 6;
/** The first second at which three of them are close to one site. */
export function fullAt(g: MapInfo, floor: Floor, theirs: Round['theirs']): { site: string; t: number } | null {
  const l = sites(g).map((i) => ({ site: g.places[i].name, cell: siteCell(g, floor, i) })), long = Math.min(...theirs.map((r) => r.path.length));
  for (let k = 1; k < long; k++) for (const { site, cell } of l) if (theirs.filter((r) => floor.apart(r.path[k], cell) <= CLOSE).length >= FULL) return { site, t: k * TICK };
  return null;
}
/** Is this a round for the call? The first site is full when we look, or what we look for is there, and nobody met us before. */
function suits(s: Setup, c: CallRun, a: Pick<Acted, 'switchAt' | 'lookAt' | 'goAt'>, r: Round): boolean {
  if (c.hold) return !c.hold.foe || cueOf(c, r.theirs, s.g.near, (p) => s.d.players[p] ?? p) !== null;
  if (c.look && a.switchAt !== null) return nearSite(s.g, r.theirs, c.look.site, a.switchAt) >= FULL && !r.meets.some((m) => m.t <= a.switchAt!);
  return !c.peek || cueOf(c, r.theirs, s.g.near, (p) => s.d.players[p] ?? p, untilOf(c, a as Acted)) !== null;
}
/** The next round in which this call is the right one. The seed itself when there is none. */
export function roundFor(s: Setup, c: CallRun, a: Acted, seed: number): number {
  if (!c.look && !c.peek && !c.hold) return seed;
  // Our defence call: best a round in which they come with three, because that is when we must move.
  if (c.hold) for (let k = seed; k < seed + 200; k++) { const r = playRound(s, k, false); if (suits(s, c, a, r) && fullAt(s.g, s.floor, r.theirs)) return k; }
  for (let k = seed; k < seed + 200; k++) if (suits(s, c, a, playRound(s, k, false))) return k;
  return seed;
}
/** True when the one who met them already stood on the site for a second: that is no meeting on the way in. */
export function afterSite(c: CallRun, round: Pick<Round, 'ourPaths'>, near: number[], m: Meet): boolean {
  const k = round.ourPaths[m.ours].findIndex((x) => near[x] === c.place);
  return k >= 0 && k * TICK < m.t - 1;
}
/** Words of a coach that the practice round does not play, in plain words. */
export function unplayed(words: string, c: CallRun): string[] {
  const now = words.split(' // ')[0];
  return [...(!c.look && !c.peek && /\bLook first\b/.test(now) ? ['looking first, and changing the site when three are there'] : []),
    ...(!c.watcher && !c.peek && /\b(?:stays?|holds?|watch(?:es)?)\b[^.]*\. (?:The )?(?:others|rest)\b|\b(?:stays?|holds?|watch(?:es)?)\b[^.]*\b(?:others|rest) (?:go|goes)\b/i.test(now) ? ['who stays behind'] : []),
    ...(/\bfake\b/i.test(now) ? ['the fake'] : []), ...(!c.peek?.wait && !c.look && /\bwait (?:for )?\d+ sec/i.test(now) ? ['the waiting time'] : [])];
}
/** What came out of it: whether the first site was full, who reached the site and when, and the first enemy each of them would meet. Nobody shoots, so it names no winner.
 * `plain`: the same round without our smokes and flashes, to compare. */
export function resultOf(g: MapInfo, c: CallRun, round: Pick<Round, 'ourPaths' | 'theirs' | 'meets'>, name: (p: string) => string, o: { switchAt?: number | null; lookAt?: number | null; goAt?: number | null; cue?: number | null; casts?: Pick<OurCast, 'name' | 'ability' | 'place'>[]; plain?: Meet[]; fell?: string } = {}): string[] {
  const came = c.names.flatMap((n, i) => { const k = i === c.watcher?.i ? -1 : round.ourPaths[i].findIndex((x) => g.near[x] === c.place); return k < 0 ? [] : [{ n, t: k * TICK }]; }).sort((a, b) => a.t - b.t),
    going = c.names.length - (c.watcher ? 1 : 0), firstOf = (l: Meet[]) => l.filter((m) => m.ours !== c.watcher?.i).sort((a, b) => a.t - b.t)[0], met = firstOf(round.meets), w = c.watcher && round.meets.filter((m) => m.ours === c.watcher!.i).sort((a, b) => a.t - b.t)[0];
  const tell = (m: Meet) => `${name(round.theirs[m.theirs].player)}${m.far ? ', whose Operator could see us' : ''} near ${g.places[g.near[m.cell]].name}, after ${Math.round(m.t)} seconds`, plain = o.plain && firstOf(o.plain), casts = o.casts ?? [];
  // A player marked as out has a shorter path.
  const out = (i: number) => (round.ourPaths[i].length < round.theirs[0].path.length ? (round.ourPaths[i].length - 1) * TICK : Infinity), reached = (i: number) => out(i) === Infinity || came.some((x) => x.n === c.names[i]);
  const seen = c.look && o.switchAt ? nearSite(g, round.theirs, c.look.site, o.switchAt) : 0;
  const p = c.peek, what = p && (p.ability ? `${name(p.foe)}'s ${nice(p.ability)}` : p.foe), two = p?.who.map((i) => c.names[i]).join(' and ');
  return [...(p && o.lookAt ? [`${two} looked at ${p.at} after ${Math.round(o.lookAt)} seconds. ${o.cue == null ? `No ${p.ability ? nice(p.ability) : p.foe} there this time: say so, and go on.`
    : !p.ability ? `${what} was there, so ${c.names[c.watcher?.i ?? p.who[1]]} stayed.` : p.wait ? `${what} came after ${Math.round(o.cue)} seconds and ${o.cue + p.wait <= o.lookAt ? 'was over by then' : `takes about ${p.wait}, so they waited for its end`}.` : `${what} was there: shoot it, while one of you covers.`}`] : []),
    ...(p && o.goAt ? [`${c.names.some((_, i) => out(i) <= o.goAt!) ? 'The others' : 'All'} went in together after ${Math.round(o.goAt)} seconds.`] : []),
    ...(c.look && o.switchAt ? [`After ${Math.round(o.switchAt)} seconds, ${seen} of them were near ${c.look.site}. ${seen >= FULL ? 'That is full, so we switched.' : 'That is not full: here call 1 was the better one.'}`] : []),
    ...(casts.length ? [`${casts.map((x, i) => `${i ? 'then ' : ''}${x.name}'s ${x.ability}${casts[i - 1]?.place === x.place ? '' : ` at ${x.place}`}`).join(', ')}${reached(c.first) ? `, then ${c.names[c.first]} went in` : ''}.`] : []),
    `${came.length} of ${going} reached ${c.site}${came.length ? `, the first after ${Math.round(came[0].t)} seconds` : ''}.`,
    met && afterSite(c, round, g.near, met) ? `Nobody met them on the way. First enemy at the site: ${tell(met)}.` : met ? `First enemy on the way: ${tell(met)}${met.blind ? ', blind from our flash' : ''}.${casts.length || met.blind ? '' : ' Who hides or blinds that place?'}` : 'Nobody met them on the way.',
    ...(o.plain && casts.length ? [plain && met && !met.blind && plain.t === met.t && plain.theirs === met.theirs ? 'The same round without our abilities: that meeting is the same.' : plain ? `The same round without our abilities: ${tell(plain)}, and nothing blinds them.` : 'The same round without our abilities: nobody either.'] : []),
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

/** For reading: several of ours who meet the same player in the same two seconds are one line. */
export function tidy(log: Line[]): Line[] {
  const out: (Line & { us: string[] })[] = [], cut = /^(.+?)( would meet .+)$|^(.+ could see )(.+?)( near .+)$/;
  for (const l of log) {
    const m = l.foe === null ? l.text.match(cut) : null, foe = l.about?.find((x) => x.startsWith('foe')), us = m?.[1] ?? m?.[4];
    const same = us && out.findLast((o) => o.us.length && o.about?.includes(foe!) && l.t - o.t <= 2 && o.text.includes(' could see ') === l.text.includes(' could see '));
    if (!same) { out.push({ ...l, us: us ? [us] : [] }); continue; }
    same.us.push(us);
    const k = same.text.match(cut)!, all = `${same.us.slice(0, -1).join(', ')} and ${us}`;
    same.text = k[1] ? `${all}${k[2]}` : `${k[3]}${all}${k[5]}`;
  }
  return out;
}

export const MANY = 100;

/** Many rounds of one of our calls, only those that suit it, each with and without our smokes and flashes.
 * `seen`: rounds in which their Operator sees one of us from far. `later`, `blind`, `same`: what our abilities did to the first enemy on the way. */
export function tryCallMany(s: Setup, c: CallRun, home: number, rounds = MANY) {
  const out = { rounds: 0, tried: 0, casts: 0, met: 0, metBare: 0, seen: 0, seenBare: 0, later: 0, blind: 0, same: 0, firsts: [] as Meet[], early: 0, quiet: 0 };
  const firstOf = (l: Meet[]) => l.filter((m) => m.ours !== c.watcher?.i).sort((x, y) => x.t - y.t)[0], fixed = c.peek?.wait ? null : pathsOfCall(c, home, s.floor, s.g.near);
  for (let seed = 1; out.rounds < rounds && out.tried < 8 * rounds; seed++) {
    const a = fixed ?? actCall(s, c, home, seed), r = playRound({ ...s, plan: a.paths, casts: a.casts }, seed, false);
    out.tried++;
    if (!suits(s, c, a, r)) { if (c.look && a.switchAt !== null && r.meets.some((m) => m.far && m.t <= a.switchAt!)) out.early++; continue; }
    const bare = a.casts.length ? playRound({ ...s, plan: a.paths, casts: undefined }, seed, false).meets : r.meets, x = firstOf(r.meets), y = firstOf(bare);
    out.rounds++; out.casts = Math.max(out.casts, a.casts.length);
    if (x) { out.met++; out.firsts.push(x); }
    if (y) out.metBare++;
    if (r.meets.some((m) => m.far)) out.seen++;
    if (bare.some((m) => m.far)) out.seenBare++;
    if (y && (!x || x.t > y.t)) out.later++; else if (x?.blind) out.blind++; else { out.same++; if (!x) out.quiet++; }
  }
  return out;
}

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
