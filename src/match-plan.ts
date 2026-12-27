// Eka's match plan: what happened last time, at most three calls, and one short job for each side for each of our players.
// Everything about the opponent is a count. What we do about it is our own suggestion, and the coach can change every word.
import type { LiveData, Meeting, Move } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { typeOf, type AgentType } from './agent-types.ts';
import { DEFENCE_ONLY, draft, findHabits, nice, ownSpawn, proof, type Card, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualData, type UsualPerson } from './data.ts';
import { abilityKind, type AbilityKind } from './ability-kinds.ts';
import { few, type LastMatch } from './last-match.ts';
import { holders } from './operator.ts';
import { factText, posts, siteFacts, siteIn, siteOfPlace } from './sites.ts';
import { rankSites, siteProof, type Choice } from './site-choice.ts';
import { isMany, manyDo, manyProof } from './thin.ts';
import { usualCard, usualTitle, worth } from './usual.ts';

export const CALLS = 3, DETAIL = 400, WE = 240;
/** Our own first text stops here, so the coach can still add an answer to it. */
const FIRST = 170;
const IF_NOT = '\nIf not: ';
/** One text on the server, two boxes on the page. */
export const joinDo = (we: string, ifNot: string) => (ifNot.trim() ? `${we}${IF_NOT}${ifNot}` : we);
export const splitDo = (detail: string): [we: string, ifNot: string] => {
  const i = detail.lastIndexOf(IF_NOT);
  return i < 0 ? [detail, ''] : [detail.slice(0, i), detail.slice(i + IF_NOT.length)];
};

export type Ours = { player: string; name: string; agent: string | null; type: AgentType | null; here: boolean };

/** Our five and the agent each one has played most on this map, or on any map when there is nothing here. */
export function ourFive(d: MapData, live: LiveData, map: string): Ours[] {
  return (d.lineup[CLOUD9_GC] ?? []).map((player) => {
    const n = new Map<string, number>();
    for (const [k, [rounds]] of Object.entries(d.playerRounds)) {
      const [t, m, , p, a] = k.split('|');
      if (t === CLOUD9_GC && m === map && p === player && a) n.set(a, (n.get(a) ?? 0) + rounds);
    }
    const here = [...n].sort((a, b) => b[1] - a[1])[0]?.[0], agent = here ?? live.agents[player]?.[0]?.[0] ?? null;
    return { player, name: d.players[player] ?? player, agent, type: agent ? typeOf(agent) : null, here: !!here };
  });
}

export const SMOKES = new Set(['dark-cover', 'sky-smoke', 'poison-cloud', 'toxic-screen', 'cove', 'nebula', 'ruse']);

/** Who on our side leads the answer, from what their agent is made for. */
export function leader(
  five: Ours[],
  h: Pick<Habit, 'side'> | Pick<UsualPerson, 'side' | 'kind'>,
  busy: Set<string> = new Set()
): Ours | null {
  // The one who leads our attack goes in first, so it is a duelist. An early Operator needs a smoke more than that.
  const want: AgentType[] = h.side === 'attack' ? ['Sentinel', 'Controller']
    : 'kind' in h && h.kind === 'op' ? ['Controller', 'Initiator'] : ['Duelist', 'Initiator'];
  // One player should not lead everything, so somebody free comes first.
  for (const free of [true, false]) for (const t of want) {
    const x = five.find((p) => p.type === t && (!free || !busy.has(p.player)));
    if (x) {
      busy.add(x.player);
      return x;
    }
  }
  return null;
}

const called = (x: Ours) => `${x.name}${x.agent ? ` (${nice(x.agent)})` : ''}`;

/** The leader is one of our five, named at the start of the text. The page shows a menu for it, so rewriting a call cannot lose them. */
export function splitLead(five: Ours[], detail: string): [lead: Ours | null, rest: string] {
  for (const p of five) if (detail.startsWith(`${p.name} `)) {
    const m = detail.slice(p.name.length).match(/^(?: \([^)]*\))? leads\.? ?/);
    if (m) return [p, detail.slice(p.name.length + m[0].length)];
  }
  return [null, detail];
}
export const joinLead = (lead: Ours | null | undefined, rest: string) => (lead ? `${called(lead)} leads. ` : '') + rest;

/** The ability of one kind that this player uses most here with this agent, so a call can name something they have. */
function tool(d: MapData, map: string, who: Ours | null, kinds: AbilityKind[]): string | null {
  const n = new Map<string, number>();
  if (who) for (const r of d.abilities) if (r[0] === CLOUD9_GC && r[1] === map && r[3] === who.player && r[4]
    === who.agent && kinds.includes(abilityKind(r[5]))) for (let i = 1; i < r[7].length; i += 3) n.set(
    r[5],
    (n.get(r[5]) ?? 0) + r[7][i]
  );
  const best = [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  return best ? nice(best.replace('nebula-dissipate', 'nebula')) : null; // the game shows both as Nebula
}

/** The next most common place for the same ability, so nobody is lost when the habit does not come. */
function second(d: MapData, h: Habit): { place: string; n: number } | null {
  const row = d.abilities.find((r) => h.id.startsWith(r.slice(0, 6).join('|')) && r[0] === h.team && r[1] === h.map
    && r[2] === h.side && r[3] === h.player && r[4] === h.agent && r[5] === h.ability);
  if (!row) return null;
  let best: { place: string; n: number } | null = null;
  for (let i = 0; i < row[7].length; i += 3) if (row[7][i] !== h.place && row[7][i + 1] >= 5 && row[7][i + 1] > (best?.n
    ?? 0)) best = { place: d.maps[h.map].places[row[7][i]].name, n: row[7][i + 1] };
  return best;
}

/** Something they do in most rounds is no signal to wait for: it is where the plan starts. */
export const MOST_ROUNDS = 0.7;
/** How such a call begins, so the page and Boo say "we expect" and not "if we see". */
export const EXPECT = 'Expect it in most rounds';
export const inMost = (h: Pick<Habit, 'n' | 'rounds'>) => h.n / h.rounds >= MOST_ROUNDS;

/** What a call can lean on besides the habit: sites that other calls already go to, and the results after a plant. */
export type Around = { live?: LiveData; spike?: SpikeData | null; used?: Set<string> };
/** Sentences in order of weight, as many as fit in the box on the page. */
const fit = (parts: (string | false | null | undefined)[]) => parts.reduce<string>((all, p) => (!p || all.length + p.length + 1 > FIRST
  ? all : `${all}${all && ' '}${p}`), '');
const nameOf = (d: MapData, p: string) => d.players[p] ?? p;

/** Their other set-ups at a site when they defend, so a call does not send us into the next trap. */
export function alsoThere(d: MapData, live: LiveData | null | undefined, team: string, map: string, site: string, not?: Habit): string {
  const all = [...findHabits(d, team, map), ...live ? seenSoFar(d, live, team, map) : []].filter((x) => x.side === 'defend'
    && !SMOKES.has(x.ability) && siteOfPlace(d, map, x.place) === site && !(x.player === not?.player && x.ability === not.ability))
    .sort((a, b) => b.n / b.rounds - a.n / a.rounds);
  const list = [...new Map(all.map((x) => [`${x.player}|${x.ability}`, x])).values()].slice(0, 2);
  return list.length ? `Also expect ${list.map((x, i) => (i && x.player === list[0].player ? '' : `${nameOf(d, x.player)}'s `)
    + nice(x.ability)).join(' and ')} there.` : '';
}

/** The site for a call on our attack. The first call is where we start, the second is the switch, so they never compete. */
function goTo(ranked: Choice[], used: Set<string>): { site: string; other: string; first: boolean } {
  const i = Math.max(0, ranked.findIndex((s) => !used.has(s.site))), { site } = ranked[i];
  used.add(site);
  return { site, other: ranked[i ? 0 : 1].site, first: !i };
}
/** One decision for our attack: look, then this site or the other one. */
const start = (g: ReturnType<typeof goTo>) => g.first ? `Look first, then go to ${g.site}. Three or more there early? Switch to ${g.other}.`
  : `The switch. Go to ${g.site} when ${g.other} is full, or after they stop us there twice.`;
const retakeNote = (spike: Around['spike'], team: string, map: string, site: string) => {
  const f = siteFacts(spike, team, map, 'defend').find((x) => x.site === site);
  return f && (f.strong ? 'After the plant, stay together: they often win it back there.' : 'Get the plant: they rarely win it back there.');
};
/** On defence: where to fight early, and where the retake is worth it. */
const holdNote = (spike: Around['spike'], team: string, map: string) => {
  const f = siteFacts(spike, team, map, 'attack'), strong = f.find((x) => x.strong), weak = f.find((x) => !x.strong);
  return [weak && `If they plant at ${weak.site}, go for the retake: they often lose there.`,
    strong && `Do not lose ${strong.site}: after a plant there they mostly win.`];
};

export function callFor(d: MapData, h: Habit, five: Ours[], busy?: Set<string>, { live, spike, used = new Set() }: Around = {}): Card {
  const who = leader(five, h, busy), next = second(d, h), c = draft(d, 'stop', h), what = nice(h.ability),
    where = d.maps[h.map].places[h.place].name, smoke = SMOKES.has(h.ability), most = inMost(h) && !isMany(h),
    home = siteOfPlace(d, h.map, h.place);
  const card = (we: string, no: string): Card => ({
    ...c, title: `${c.title} (they ${h.side})`.slice(0, 80), detail: joinDo(joinLead(who, we), no).slice(0, DETAIL)
  });
  if (h.side === 'attack') return card(
    fit(most
      ? [`${EXPECT}, so it does not tell us the site.`, ...holdNote(spike, h.team, h.map), 'Hold your sites until you see players.']
      : [`Say it when you see it at ${where}.`, `The nearest site is ${home}.`, ...holdNote(spike, h.team, h.map),
        'The others hold until there is a second sign.']),
    next ? `say "no ${what}". It may come from ${next.place}. Hold your sites.` : `say "no ${what}", hold your sites and wait for the first players.`
  );
  const g = goTo(rankSites(d, live, spike, h.team, h.map), used), here = !smoke && home === g.site;
  return card(
    fit([start(g), retakeNote(spike, h.team, h.map, g.site), here ? `${what} is usually there. ${c.detail.split(/(?<=\.) /)[0]}`
      : !isMany(h) && (home === g.site ? `${nameOf(d, h.player)} is often near ${home}, so do not go in alone.` : `${nameOf(d, h.player)} is often nearer ${home} early.`),
      alsoThere(d, live, h.team, h.map, g.site, h)]),
    next ? `say "no ${what}". It may be at ${next.place}, so look there too.` : `say "no ${what}" and keep to the same plan. It can be anywhere.`
  );
}

/** Our attack when nothing they do stands out: only the site, from all teams' rounds. */
export const PLAIN = 'plan|';
export function plainCall(d: MapData, team: string, map: string, five: Ours[], busy: Set<string>, { live, spike, used = new Set() }: Around): Card {
  const g = goTo(rankSites(d, live, spike, team, map), used);
  return { kind: 'stop', habit: [PLAIN.slice(0, -1), team, map, g.site].join('|'), title: `Our attack: ${g.site} ${g.first ? 'first' : 'as the switch'} (they defend)`,
    detail: joinDo(joinLead(leader(five, { side: 'defend' }, busy), fit([start(g), retakeNote(spike, team, map, g.site), alsoThere(d, live, team, map, g.site)])),
      `say what you see and go to ${g.other} together.`) };
}

export function callForPerson(
  d: MapData, team: string, map: string, p: UsualPerson, five: Ours[], busy?: Set<string>, { live, spike, used = new Set() }: Around = {}
): Card {
  const who = leader(five, p, busy), c = usualCard(d, team, map, p), name = nameOf(d, p.player), places = d.maps[map].places;
  // Where they start, or where they were seen most with the Operator.
  const spot = p.kind === 'stand' ? places.findIndex((x) => x.name === p.what) : p.kind === 'op'
    ? holders(d, `${team}|${map}|${p.side}`, d.bands.length, 1).filter((x) => x.player === p.player)
      .flatMap((x) => x.bands).sort((a, b) => b.at - a.at)[0]?.place ?? -1 : -1;
  const at = spot >= 0 ? places[spot].name : '', gone = p.last && !p.last.back && 'It was missing in their last match, so check first.';
  let we: (string | false | null | undefined)[], no = 'say so early and play our normal plan.';
  if (p.side === 'defend' && spot >= 0) {
    const g = goTo(rankSites(d, live, spike, team, map), used);
    we = [start(g), retakeNote(spike, team, map, g.site), p.kind === 'op' ? `${name} often holds the Operator at ${at}: smoke or flash it first.`
      : `${name} is often at ${at}, so look there before you cross.`, gone, alsoThere(d, live, team, map, g.site)];
    no = `ask where ${name} is, and do not cross an open view alone.`;
  } else we = [p.kind === 'op' && p.side === 'attack' ? `Do not look down the same long view twice. Say where ${name} is.`
    : spot >= 0 ? `Look at ${at} early. The nearest site is ${siteOfPlace(d, map, spot)}.` : c.detail.replace(/ Keep a second route ready.*$/, ''),
    gone, ...p.side === 'attack' ? holdNote(spike, team, map) : []];
  return { ...c, title: usualTitle(d, p).slice(0, 80), detail: joinDo(joinLead(who, fit(we)), no).slice(0, DETAIL) };
}

/** Set-ups they used in at least half of their rounds, without the proof that a habit needs. Movement and damage abilities say too little. */
export function seenSoFar(d: MapData, live: LiveData, team: string, map: string): Habit[] {
  const placed = new Set(d.placed);
  return (['defend', 'attack'] as const).flatMap((side) => (live.moves[`${team}|${map}|${side}`]
    ?? []).filter((m) => (placed.has(m.ability) || DEFENCE_ONLY.has(m.ability)) && !ownSpawn(side, d.maps[map].places[m.place].name)
    && m.n >= 5
    && m.n / m.rounds >= 0.5)
    .map((m) => ({
      id: ['seen', team, map, side, m.player, m.agent, m.ability, m.place].join('|'),
      team,
      map,
      side,
      player: m.player,
      agent: m.agent,
      ability: m.ability,
      place: m.place,
      n: m.n,
      rounds: m.rounds,
      games: 0,
      played: 0,
      usual: 0,
      others: 0,
      gap: 0
    }))).sort((a, b) => b.n / b.rounds - a.n / a.rounds);
}

export const seenProof = (d: MapData, h: Habit) => isMany(h) ? manyProof(d, h) : `Seen in ${h.n} of ${h.rounds} rounds. Other teams may do the same, so it is not a proven habit of theirs.`;

/** What players of an agent must do this often before a call uses it. */
const MANY = 0.4;
/** The habits most likely to matter in the next match, at most two for one player, and one for each side when we know one. */
export function pickCalls(
  d: MapData,
  usual: UsualData,
  live: LiveData,
  team: string,
  map: string,
  five: Ours[],
  last: Record<string, LastMatch> = {},
  spike: SpikeData | null = null
): Card[] {
  const busy = new Set<string>(), around: Around = { live, spike, used: new Set() }, habits = findHabits(d, team, map);
  type Pick = { at?: string; player: string; side: string; worth: number; share: number; card: () => Card };
  const proven: Pick[] = [
    ...habits.map((h) => ({
      player: h.player,
      side: h.side,
      at: SMOKES.has(h.ability) ? undefined : siteOfPlace(d, map, h.place),
      worth: worth(h, last[h.id]),
      share: h.n / h.rounds,
      card: () => callFor(d, h, five, busy, around)
    })),
    ...(usual[`${team}|${map}`]?.people ?? []).map((p) => ({
      player: p.player,
      side: p.side,
      worth: worth(p, p.last),
      share: p.n / p.rounds,
      card: () => callForPerson(d, team, map, p, five, busy, around)
    }))
  ].sort((a, b) => b.worth - a.worth);
  // With few matches there are no proven habits. Then show what they did so far, and say that it is only that.
  const soFar: Pick[] = seenSoFar(d, live, team, map).filter((h) => !habits.some((x) => x.player === h.player
    && x.side === h.side && x.agent === h.agent && x.ability === h.ability && x.place === h.place)).map((h) => ({
    player: h.player,
    side: h.side,
    at: SMOKES.has(h.ability) ? undefined : siteOfPlace(d, map, h.place),
    worth: 0,
    share: h.n / h.rounds,
    card: () => callFor(d, h, five, busy, around)
  }));
  const chosen: Pick[] = [], has = (x: Pick) => chosen.filter((y) => y.player === x.player).length;
  for (const [list, max] of [[proven, 2], [proven, CALLS], [soFar, 1], [soFar, 2]] as const) for (const x of list) {
    if (chosen.length < CALLS && !chosen.includes(x) && has(x) < max && chosen.filter((y) => y.side === x.side).length < 2) chosen.push(x);
  }
  // Still room on a side without a call: what most players of their agents do here. The page says that it is not about this team.
  for (const h of manyDo(d, team, map)) if (h.side === 'attack' && h.n / h.rounds >= MANY && !chosen.some((x) => x.side === h.side)) chosen.push({
    player: h.player, side: h.side, worth: 0, share: 0, card: () => callFor(d, h, five, busy, around)
  });
  // Our attack comes first: where we start, then the switch. A set-up at the first site belongs to the first call.
  const [first] = rankSites(d, live, spike, team, map), ours = chosen.filter((x) => x.side === 'defend')
    .sort((a, b) => Number(b.at === first.site) - Number(a.at === first.site)), hold = chosen.filter((x) => x.side === 'attack');
  const cards = ours.map((x) => x.card());
  while (cards.length < Math.min(2, CALLS - hold.length)) cards.push(plainCall(d, team, map, five, busy, around));
  return [...cards, ...hold.map((x) => x.card())];
}

/** What the same habit looked like in our own past games against them. */
export function againstUs(live: LiveData, h: Habit): string {
  const m = live.moves[`${h.team}|${h.map}|${h.side}`]?.find((x) => x.player === h.player && x.agent === h.agent
    && x.ability === h.ability && x.place === h.place);
  if (!m) return '';
  return m.vs[1]
    ? `Against us: ${few(m.vs[0])} of ${m.vs[1]} rounds.`
    : 'We have not met this player on this agent here, so they may bring something else.';
}

export const timing = (
  live: LiveData,
  h: Habit
) => {
  const m = live.moves[`${h.team}|${h.map}|${h.side}`]?.find((x) => x.player === h.player && x.agent === h.agent
    && x.ability === h.ability && x.place === h.place);
  return m ? (m.t[2] <= 3 ? 'Usually at the start of the round.' : `Usually ${m.t[0]} to ${m.t[2]} seconds in.`) : '';
};

export type Job = {
  player: string;
  name: string;
  agent: string | null;
  text: string;
  why: string;
  /** What others can read about them. Not part of the job, so the job stays short. */ tell: string;
  /** The call they lead, or the first one they play. From 0. */ call: number | null;
  /** The site they hold on defence. */ post: string | null;
  /** The calls where they go in first. From 0. */ first: number[]
};

const TRADES: (AgentType | null)[] = ['Duelist', 'Initiator', 'Sentinel', 'Controller', null];
/** More than this for one side is too much to remember in a match. */
export const JOB_WORDS = 28;
/** A player must always know which calls they lead, so that may take a few words more. */
export const LEAD_WORDS = 40;
export const SIDES = ['On attack', 'On defence'] as const;
export const NO_CALL = 'no call yet';
/** "melya: Toxic screen from Garage (they defend)" is about the Toxic screen. */
const about = (title: string) => title.match(/^[^:]+: ([^:]+?) from /)?.[1];
/** The line of a job for one side, or all of it when the coach wrote it another way. */
export const jobFor = (text: string, side: (typeof SIDES)[number]) => text.split('\n').find((l) => l.startsWith(side)) ?? text;
export const weAttack = (title: string) => !/\(they attack\)|on attack$/.test(title);
/** How every first version of a call begins. Anything else is a coach's own text, and then their words are the job. */
export const OURS = /^(?:Expect it in most rounds|When you see it, do not wait|Say it when you see it|(?:Go to|Take) [A-C] Site|Look first, then go to|The switch\. |Look at .+ early\. The nearest|Do not look down the same|Do not meet .+ alone at the start|Agree who checks|Ask early where)/;
const words = (s: string) => s.split(' ').length;
/** The part of a coach's text that names a player: "marceline opens B and gia smokes Heaven" has one for each. */
function named(text: string, name: string, all: string[]): string | null {
  const cut = new RegExp(`[.!?;\\n]+|,? and (?=(?:${all.join('|')})\\b)|, (?=(?:${all.join('|')})\\b)`);
  return text.split(cut).map((x) => x?.trim()).find((x) => x && new RegExp(`\\b${name}\\b`, 'i').test(x)) ?? null;
}

type Role = { text: string; trade: string; kind: string };
/** What one player does when all five of us go to a site. */
function attackRole(d: MapData, map: string, p: Ours, entry: Ours, trade: Ours | undefined, site: string | null, breaks: string | null): Role {
  const at = site ? ` at ${site}` : '', our = (...k: AbilityKind[]) => tool(d, map, p, k);
  if (p === entry) return {
    kind: 'first', trade: trade ? ` ${trade.name} trades you.` : '',
    text: breaks ? `break the ${breaks}${at}, then go in.` : `go in first${at || ' when we choose a site'}.`
  };
  const back = p === trade ? ` Trade ${entry.name}.` : '', scout = p.type === 'Initiator' ? our('scout', 'flash') : null,
    smoke = p.type === 'Controller' ? our('smoke', 'wall') : null, trap = p.type === 'Sentinel' ? our('trap', 'scout') : null;
  return {
    trade: back, kind: scout ? 'scout' : smoke ? 'smoke' : trap ? 'trap' : 'in',
    text: scout ? `use ${scout}${at} before ${entry.name} goes in.` : smoke ? `smoke ${site ?? 'the way in'} with ${smoke}.`
      : trap ? `watch our back with ${trap}${site ? ` on the way to ${site}` : ''}.` : `go in right behind ${entry.name}${at}.`
  };
}
/** What one player does on the site they hold. */
function defendRole(d: MapData, map: string, p: Ours, site: string, with_: Ours[]): string {
  const our = (...k: AbilityKind[]) => tool(d, map, p, k), x = p.type === 'Sentinel' ? our('trap', 'scout')
    : p.type === 'Controller' ? our('smoke', 'wall') : p.type === 'Initiator' ? our('scout', 'flash') : null;
  const does = p.type === 'Sentinel' && x ? `hold ${site} with ${x}.` : `hold ${site}.${p.type === 'Duelist'
    ? ' Take one early look, then fall back.' : !x ? '' : p.type === 'Controller' ? ` Keep ${x} until they choose a site.` : ` Use ${x} when they come.`}`;
  const [a, b] = with_;
  return `${does}${!b ? ' You are alone, so stay alive and call for help.' : p === a ? ` ${b.name} trades you.` : p === b ? ` Trade ${a.name}.`
    : ` Stay near ${a.name}.`}`;
}

/** Two short lines for each of our players: what they do when we attack and when we defend, where, and who trades whom. */
export function jobsFor(d: MapData, live: LiveData, team: string, map: string, calls: Card[], five: Ours[]): Job[] {
  void live; void team;
  const tells = findHabits(d, CLOUD9_GC, map).sort((a, b) => b.gap - a.gap), names = five.map((p) => p.name),
    at = posts(d, map, five), order = [...five].sort((a, b) => TRADES.indexOf(a.type) - TRADES.indexOf(b.type));
  const list = calls.flatMap((c, i) => {
    if (!c.title.trim()) return [];
    const [who, rest] = splitLead(five, splitDo(c.detail)[0]), attack = weAttack(c.title), own = !OURS.test(rest);
    // Whoever is made for it goes in first. A leader who smokes or watches still leads, but from behind.
    const entry = who && (who.type === 'Duelist' || !order.some((p) => p.type === 'Duelist')) ? who : order[0];
    return [{ i, who, rest, attack, own, entry, trade: order.find((p) => p !== entry), site: attack ? siteIn(rest) : null,
      what: about(c.title), breaks: attack && about(c.title) && rest.includes(`${about(c.title)} is usually there`) ? about(c.title)! : null }];
  });
  return five.map((p) => {
    const tell = tells.find((h) => h.player === p.player), attack = list.filter((x) => x.attack), defend = list.filter((x) => !x.attack);
    const own = (x: (typeof list)[number]) => {
      const mine = named(x.rest, p.name, names);
      if (mine) return `${mine}.`;
      // The leader reads the coach's first sentence as it was written.
      return x.own && x.who === p && x.rest.trim() ? x.rest.trim().match(/^.*?[.!?](?= |$)|^.+/s)![0].replace(/([^.!?])$/, '$1.') : null;
    };
    const head = (side: string, x: (typeof list)[number]) => `${side}, ${x.who === p ? 'lead ' : ''}call ${x.i + 1}${x.who === p && x.what
      ? ` (${x.what})` : ''}: `;
    const role = (x: (typeof list)[number]) => attackRole(d, map, p, x.entry, x.trade, x.site, x.breaks);
    let a: string;
    const [x, ...more] = attack;
    if (!x) {
      const r = attackRole(d, map, p, order[0], order[1], null, null);
      a = `${SIDES[0]}, ${NO_CALL}: ${r.text}${r.trade}`;
    } else {
      const r = role(x);
      a = `${head(SIDES[0], x)}${own(x) ?? `${r.text}${r.trade}`}`;
      // The call they lead comes before the others, so it is never the one that does not fit.
      for (const y of [...more].sort((m, n) => Number(n.who === p) - Number(m.who === p))) {
        const s = role(y), text = own(y) ?? (!own(x) && s.kind === r.kind && (r.kind === 'first' ? !y.breaks : r.kind !== 'in' || y.entry === x.entry) ? `the same${y.site ? ` at ${y.site}` : ''}.` : s.text);
        const line = ` Call ${y.i + 1}${y.who === p ? ', you lead' : ''}: ${text}`;
        // Too long: a short line is better than a call the player does not know about.
        const short = ` Call ${y.i + 1}${y.who === p ? ', you lead' : ''}: go to ${y.site ?? 'the site we choose'}.`;
        if (words(a + line) <= JOB_WORDS) a += line; else if (words(a + short) <= JOB_WORDS + (y.who === p ? 6 : 0)) a += short;
        else if (y.who === p) a += ` You lead call ${y.i + 1} too.`;
      }
    }
    const site = at[p.player], group = order.filter((o) => at[o.player] === site), y = defend.find((o) => o.who === p) ?? defend[0],
      hold = defendRole(d, map, p, site, group), text = y && own(y);
    const b = `${y ? head(SIDES[1], y) : `${SIDES[1]}, ${NO_CALL}: `}${text ?? hold}`;
    return {
      player: p.player, name: p.name, agent: p.agent, text: `${a}\n${b}`,
      why: tell ? proof(d, tell) : '',
      tell: tell ? `They can read your ${nice(tell.ability)} at ${d.maps[map].places[tell.place].name} on ${tell.side === 'attack'
        ? 'attack' : 'defence'}. Prepare a second spot.` : '',
      call: list.find((o) => o.who === p)?.i ?? x?.i ?? y?.i ?? null,
      post: (text && siteIn(text)) ?? site, first: list.filter((o) => o.attack && o.entry === p).map((o) => o.i)
    };
  });
}

/** The numbers behind the site in a call. They are looked up, never saved with the plan. */
export function siteText(live: LiveData, spike: SpikeData | null, team: string, map: string, c: Card): string {
  const side = weAttack(c.title) ? 'defend' : 'attack', text = splitDo(c.detail)[0];
  const site = siteIn(text);
  return [side === 'defend' && site && siteProof(live, map, site), ...siteFacts(spike, team, map, side).filter((f) => (side === 'attack'
    ? text.includes(f.site) : site === f.site)).map((f) => factText(f, side))].filter(Boolean).join(' ');
}

export type Last = { here: Meeting[]; other: Meeting[]; did: Move[] };

/** Our past games, this map first, and what they repeated against us here. */
export function lastTime(live: LiveData, team: string, map: string): Last {
  const all = live.meetings[team] ?? [],
    did = (['attack', 'defend'] as const).flatMap((s) => (live.moves[`${team}|${map}|${s}`] ?? []).filter((m) => m.vs[1]
      >= 5 && m.vs[0] !== null && m.vs[0] / m.vs[1] >= 0.5));
  return {
    here: all.filter((m) => m.map === map),
    other: all.filter((m) => m.map !== map),
    did: did.sort((a, b) => b.vs[0]! / b.vs[1] - a.vs[0]! / a.vs[1]).slice(0, 4)
  };
}
