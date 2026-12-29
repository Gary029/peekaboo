// Eka's match plan: what happened last time, at most three calls, and one short job for each side for each of our players.
// Everything about the opponent is a count. What we do about it is our own suggestion, and the coach can change every word.
import type { LiveData, Meeting, Move } from '../pipeline/live.ts';
import { typeOf, type AgentType } from './agent-types.ts';
import { DEFENCE_ONLY, draft, findHabits, nice, ownSpawn, proof, type Card, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualData, type UsualPerson } from './data.ts';
import { abilityKind, listed, type AbilityKind } from './ability-kinds.ts';
import { few, type LastMatch } from './last-match.ts';
import { holders } from './operator.ts';
import { anywhere, counterOf, holding, onTheWay, opening } from './counters.ts';
import { posts, siteIn, siteOfPlace } from './sites.ts';
import { lookProof, rankSites, siteProof, type Choice } from './site-choice.ts';
import { isMany, manyDo, manyProof } from './thin.ts';
import { howOften, lastNote, usualCard, usualTitle, worth } from './usual.ts';

export const CALLS = 3, DETAIL = 440, WE = 300;
/** Our own first text stops here, so the coach can still add an answer to it. */
const FIRST = 225;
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

export const SMOKES = new Set(['dark-cover', 'sky-smoke', 'poison-cloud', 'toxic-screen', 'cove', 'nebula', 'nebula-dissipate', 'ruse']);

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
function tool(d: MapData, map: string, who: Ours | null, kinds: AbilityKind[], only?: Set<string>): string | null {
  const n = new Map<string, number>();
  if (who) for (const r of d.abilities) if (r[0] === CLOUD9_GC && r[1] === map && r[3] === who.player && r[4]
    === who.agent && kinds.includes(abilityKind(r[5])) && (!only || only.has(r[5]))) for (let i = 1; i < r[7].length; i += 3) n.set(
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

/** What a call can lean on besides the habit: all teams' results per site, this opponent's lines, and sites that other calls already go to. */
/** One player has one agent in a match: the plan keeps to the agents of its calls. */
export type Cast = Map<string, string>;
export const inCast = (cast: Cast | undefined, x: { player: string; agent: string }) => !cast?.has(x.player) || cast.get(x.player) === x.agent;
/** The line-up that a plan's calls expect. */
export const castOf = (calls: Pick<Card, 'habit'>[]): Cast => new Map(calls.flatMap((c) => { const h = habitParts(c.habit); return h && !h.player.startsWith('any-') ? [[h.player, h.agent] as [string, string]] : []; }));
export type Around = { live?: LiveData; usual?: UsualData | null; used?: Set<string>; /** The agent each of their players has in this plan. */ cast?: Cast;
  /** Sites of later calls: this call stays the first one, and takes another site. */ later?: Set<string> };
/** Sentences in order of weight, as many as fit in the box on the page. */
const fit = (parts: (string | false | null | undefined)[]) => parts.flatMap((p) => (p ? p.split(/ (?=Also expect |If \S+ is on )/) : [])).reduce<string>((all, p) => (!p || all.length + p.length + 1 > FIRST
  ? all : `${all}${all && ' '}${p}`), '');
const nameOf = (d: MapData, p: string) => d.players[p] ?? p;
/** The place where a player of `usual.json` starts, or where they were seen most with the Operator. -1 when we do not know. */
function spotOf(d: MapData, team: string, map: string, p: UsualPerson): number {
  return p.kind === 'stand' ? d.maps[map].places.findIndex((x) => x.name === p.what) : p.kind === 'op'
    // Seen there at least three times on that agent. Two times is no place to plan around.
    ? holders(d, `${team}|${map}|${p.side}`, d.bands.length, 1).filter((x) => x.player === p.player && x.agent === p.agent)
      .flatMap((x) => x.bands).filter((x) => x.at >= 3).sort((a, b) => b.at - a.at)[0]?.place ?? -1 : -1;
}

/** The agent to name with an ability: only for a player who also played another one here, in a quarter of the rounds or more.
 * One player has one agent in a match, so abilities of two agents never come together. Empty when there is nothing to add. */
export function onlyOn(d: MapData, key: string, player: string, agent: string): string {
  const l = Object.entries(d.playerRounds).flatMap(([k, [n]]) => { const x = k.split('|'); return k.startsWith(`${key}|${player}|`) && x[4] ? [[x[4], n] as const] : []; }),
    all = l.reduce((a, [, n]) => a + n, 0), here = l.find(([a]) => a === agent)?.[1] ?? 0;
  return all > 0 && here / all <= 0.75 ? agent : '';
}

/** Everything else we know about a site when they defend, so a call does not send us into the next trap or player. */
export function alsoThere(d: MapData, live: LiveData | null | undefined, team: string, map: string, site: string, not?: Pick<Habit, 'player' | 'ability'>,
  usual?: UsualData | null, cast?: Cast): string {
  const all = [...findHabits(d, team, map), ...live ? seenSoFar(d, live, team, map) : []].filter((x) => x.side === 'defend' && inCast(cast, x)
    && !SMOKES.has(x.ability) && siteOfPlace(d, map, x.place) === site && !(x.player === not?.player && x.ability === not.ability))
    .sort((a, b) => b.n / b.rounds - a.n / a.rounds);
  const list = [...new Map(all.map((x) => [`${x.player}|${x.ability}`, x])).values()].slice(0, 3),
    people = (usual?.[`${team}|${map}`]?.people ?? []).filter((x) => x.side === 'defend' && x.kind !== 'first' && inCast(cast, x) && !(x.player === not?.player && x.kind === not.ability))
      .filter((x) => { const at = spotOf(d, team, map, x); return at >= 0 && siteOfPlace(d, map, at) === site; })
      .map((x) => `${nameOf(d, x.player)} ${howOften(x)} ${x.kind === 'op' ? 'holds the Operator' : 'starts'} there${lastNote(x)}.`);
  const on = (x: Habit) => onlyOn(d, `${team}|${map}|defend`, x.player, x.agent), sure = list.filter((x) => !on(x)), may = list.filter(on),
    both = (l: Habit[]) => l.map((x) => nice(x.ability)).join(' and ');
  return [people[0], sure.length && `Also expect ${sure.map((x, i) => (i && x.player === sure[0].player ? '' : `${nameOf(d, x.player)}'s `)
    + nice(x.ability)).join(' and ')} there.`, ...[...new Set(may.map((x) => `${x.player}|${x.agent}`))].map((k) => {
    const l = may.filter((x) => `${x.player}|${x.agent}` === k);
    return `If ${nameOf(d, l[0].player)} is on ${nice(l[0].agent)}, expect ${both(l)} there.`;
  })].filter(Boolean).join(' ');
}

/** The site for a call on our attack. The first call is where we start, the second is the switch, so they never compete.
 * `not` is the site where their habit is: the first call uses it up there and finishes somewhere else. */
function goTo(ranked: Choice[], used: Set<string>, not?: string | null, later: Set<string> = new Set()): { site: string; other: string; first: boolean } {
  const free = ranked.filter((s) => !used.has(s.site) && !later.has(s.site)), { site } = (used.size ? free[0] : free.find((s) => s.site !== not)) ?? ranked[0],
    first = !used.size, other = first ? [...later].find((s) => s !== site) ?? ranked.find((s) => s.site !== site)!.site : [...used][0];
  used.add(site);
  return { site, other, first };
}
type Going = ReturnType<typeof goTo>;
const LOOK = 'Look first, then go to';
const plainStart = (g: Going) => `${LOOK} ${g.site}. Three or more there early? Switch to ${g.other}.`;
const theSwitch = (g: Going) => `Go to ${g.site} when ${g.other} is full, or after they stop us there twice.`;
const SWITCH_BY = 'Switch with 35 seconds left.';
/** The site they plant at most, when it is clear. Plant sites partly come back in later matches (docs/RESULTS.md). */
function mostPlanted(usual: UsualData | null | undefined, team: string, map: string): string | null {
  const [a, b] = [...usual?.[`${team}|${map}`]?.sites ?? []].sort((x, y) => y.n - x.n);
  return a && a.rounds >= 20 && a.n / a.rounds >= 0.5 && a.n >= 1.25 * (b?.n ?? 0) ? a.what : null;
}
const plantsMost = (usual: UsualData | null | undefined, team: string, map: string) => { const at = mostPlanted(usual, team, map); return at ? `They plant most at ${at}, so be ready to help there.` : ''; };

export function callFor(d: MapData, h: Habit, five: Ours[], busy?: Set<string>, { live, usual, used = new Set(), later, cast }: Around = {}): Card {
  const who = leader(five, h, busy), next = second(d, h), c = draft(d, 'stop', h), what = nice(h.ability),
    where = d.maps[h.map].places[h.place].name, smoke = SMOKES.has(h.ability), home = siteOfPlace(d, h.map, h.place);
  const card = (we: string, no: string): Card => ({
    ...c, detail: joinDo(joinLead(who, we), no).slice(0, DETAIL)
  });
  // They also play another agent here: then the call is only for the matches with this one.
  // Another player of theirs did the same on that agent: then it belongs to the agent, whoever plays it.
  const same = [...new Set([...findHabits(d, h.team, h.map), ...(live ? seenSoFar(d, live, h.team, h.map) : [])].filter((x) => x.player !== h.player && x.agent === h.agent && x.ability === h.ability && x.side === h.side).map((x) => nameOf(d, x.player)))];
  const on = !isMany(h) && onlyOn(d, `${h.team}|${h.map}|${h.side}`, h.player, h.agent), check = on && (same.length ? `${nameOf(d, h.player)} or ${same[0]}, whoever is on ${nice(on)}: check their agents first.` : `Only when ${nameOf(d, h.player)} is on ${nice(on)}: check their agents first.`);
  if (h.side === 'attack') return card(
    fit([inMost(h) && !isMany(h) ? `${EXPECT}, so it does not tell us the site.` : `Say it when you see it at ${where}.`,
      holding(h.ability), check, plantsMost(usual, h.team, h.map)]),
    next ? `say "no ${what}". It may come from ${next.place}. Hold your sites.` : `say "no ${what}", hold your sites and wait for the first players.`
  );
  const g = goTo(rankSites(d, live, h.map), used, smoke ? null : home, later), also = alsoThere(d, live, h.team, h.map, g.site, h, usual, cast),
    flash = five.some((p) => tool(d, h.map, p, ['flash'])) ? 'flash before you go in' : 'go in pairs';
  // Their other place for it is left out: "look at C Site too" sends us away from the site we go to.
  const alone = standsAlone(d, live, h, five, who);
  // The time to switch always fits: with one more job in the call it comes before what else is there.
  if (!g.first) return card(fit([theSwitch(g), onTheWay(h.ability, what, home === g.site ? null : home, alone), SWITCH_BY, check, also]),
    `say "no ${what}". They can still use it, so ${flash}.`);
  return card(
    fit([...opening(h.ability, what, where, g.site), check, also, 'Go with 50 seconds left at the latest.']),
    smoke || counterOf(h.ability)?.how === 'hide' ? `say "no ${what}". They still have it, so ${flash} at ${g.site}.`
      : `say "no ${what}". One defender or nobody at ${home}? Go in there together.`
  );
}

/** With little data, the screen and the printed page say so first. */
export const fewRounds = (rounds: number) => (rounds ? `We only have ${rounds} of their rounds here. Treat everything below as a first idea.`
  : 'We have none of their rounds here. So the calls below come from all teams, not from this one.');
/** From this share on, a wall or a smoke does the work of a player: one of us is enough there. Other teams leave such a place empty often too, so it is a reason to send four, not a weakness of theirs. */
const ALONE = 0.75, ALONE_ROUNDS = 20;
/** Whoever stays behind to watch: a Sentinel, else the last one to go in. Never the leader or the first one in. */
function watcherOf(five: Ours[], lead: Ours | null): Ours | undefined {
  const { entry, order } = entryOf(five, lead), free = order.filter((p) => p !== entry && p !== lead);
  return free.find((p) => p.type === 'Sentinel') ?? free.at(-1);
}
const aloneOf = (d: MapData, live: LiveData | undefined, h: Pick<Habit, 'team' | 'map' | 'side' | 'player' | 'agent' | 'ability' | 'place'>) => {
  const m = live?.moves[`${h.team}|${h.map}|${h.side}`]?.find((x) => x.player === h.player && x.agent === h.agent && x.ability === h.ability && x.place === h.place);
  return m?.alone !== undefined && m.n >= ALONE_ROUNDS && m.alone / m.n >= ALONE ? { at: d.maps[h.map].places[h.place].name, n: m.alone, rounds: m.n } : null;
};
/** Less than this many players of difference at every site: they stand the same way. */
const SAME_POSTS = 0.3;
/** The count behind "usually stands alone". */
export function aloneProof(d: MapData, live: LiveData, h: Habit | null | undefined): string {
  const a = h && aloneOf(d, live, h);
  const at = h && live.moves[`${h.team}|${h.map}|${h.side}`]?.find((x) => x.player === h.player && x.agent === h.agent && x.ability === h.ability && x.place === h.place)?.posts,
    site = (l: number[], n: number) => l.map((x, i) => `${'ABC'[i]} ${(x / n).toFixed(1)}`).join(', ');
  const same = at && at.up.every((x, i) => Math.abs(x / at.rounds[0] - at.down[i] / at.rounds[1]) < SAME_POSTS);
  return a ? `With ${nice(h.ability)} up, none of them stood at ${a.at} 20 seconds in, in ${a.n} of ${a.rounds} rounds.${same ? ` But at that second they stood about the same with it (average ${site(at.up, at.rounds[0])}) and without it (${
    site(at.down, at.rounds[1])}, ${at.rounds[1]} rounds). So it warns about ${a.at}. It does not show which site is better.` : ''}` : '';
}
function standsAlone(d: MapData, live: LiveData | undefined, h: Habit, five: Ours[], lead: Ours | null) {
  const a = aloneOf(d, live, h), w = a && watcherOf(five, lead);
  return a && w ? { at: a.at, watcher: w.name } : undefined;
}

/** How much we know behind a call, in a few words for its card. `seen`: a habit in less than half of their rounds is real, but "clear" is too strong. */
export const sureness = (habit: string, seen?: Pick<Habit, 'n' | 'rounds'> | null): { weak: boolean; text: string } | null => (!habit || /^(?:round|time|gun)\|/.test(habit) ? null
  : habit.startsWith(PLAIN) ? { weak: true, text: 'First idea, from all teams' } : habit.startsWith('seen|') ? { weak: true, text: 'Seen so far, not proven' }
    : habit.startsWith('many|') ? { weak: true, text: 'Common for this agent, not only for them' } : { weak: false, text: seen && seen.n / seen.rounds < 0.5 ? 'More than others' : 'Clear habit' });
/** When nothing they do stands out on one side: a call from all teams' rounds, or from where they plant. */
export const PLAIN = 'plan|';
export function plainCall(d: MapData, team: string, map: string, five: Ours[], busy: Set<string>, { live, usual, used = new Set(), later, cast }: Around): Card {
  const g = goTo(rankSites(d, live, map), used, null, later);
  return { kind: 'stop', habit: [PLAIN.slice(0, -1), team, map, g.site].join('|'), title: `Our attack: ${g.site} ${g.first ? 'first' : 'as the switch'} (they defend)`,
    detail: joinDo(joinLead(leader(five, { side: 'defend' }, busy), fit([g.first ? plainStart(g) : theSwitch(g), alsoThere(d, live, team, map, g.site, undefined, usual, cast), !g.first && SWITCH_BY])), '') };
}
export function plainDefence(team: string, map: string, five: Ours[], busy: Set<string>, usual?: UsualData | null): Card {
  return { kind: 'stop', habit: [PLAIN.slice(0, -1), team, map, 'defence'].join('|'), title: 'Our defence: move together (they attack)',
    detail: joinDo(joinLead(leader(five, { side: 'attack' }, busy), fit(['Stay on your sites. Three of them at one site, or the spike? Say it, and meet before you go in.',
      'One ability is not enough to move.', plantsMost(usual, team, map)])), '') };
}

export function callForPerson(
  d: MapData, team: string, map: string, p: UsualPerson, five: Ours[], busy?: Set<string>, { live, usual, used = new Set(), later, cast }: Around = {}
): Card {
  // Whoever holds that site looks there, so nobody leaves their own site for it.
  const lookAt = p.side === 'attack' ? spotOf(d, team, map, p) : -1, held = lookAt >= 0 ? posts(d, map, five, mostPlanted(usual, team, map)) : null,
    near = held ? five.filter((x) => held[x.player] === siteOfPlace(d, map, lookAt)) : [];
  const who = leader(near.some((x) => x.type === 'Sentinel' || x.type === 'Controller') ? near : five, p, busy), c = usualCard(d, team, map, p), name = nameOf(d, p.player), places = d.maps[map].places,
    spot = spotOf(d, team, map, p), at = spot >= 0 ? places[spot].name : '', gone = p.last && !p.last.back && `${name} did it less in their last match, so check first.`;
  // They also play another agent here: then the call is only for the matches with this one.
  const on = onlyOn(d, `${team}|${map}|${p.side}`, p.player, p.agent), check = on && `Only when ${name} is on ${nice(on)}: check their agents first.`;
  let we: (string | false | null | undefined)[], no = 'say so early and play our normal plan.';
  if (p.side === 'defend' && spot >= 0) {
    const g = goTo(rankSites(d, live, map), used, siteOfPlace(d, map, spot), later), also = alsoThere(d, live, team, map, g.site, { player: p.player, ability: p.kind }, usual, cast),
      close = siteOfPlace(d, map, spot) === g.site;
    we = !g.first ? [theSwitch(g), !close ? `${name} is ${howOften(p)} at ${at}, not there.` : p.kind === 'op' ? `${name} ${howOften(p)} holds the Operator at ${at}: smoke or flash it first.`
      : `${name} is ${howOften(p)} at ${at}, so look there before you cross.`, check, SWITCH_BY, also, gone]
      : p.kind === 'op' ? [close ? `Do not cross the view at ${at}. Smoke or flash it, then go to ${g.site} together.`
        : `Stay out of the view at ${at}. Go to ${g.site} together.`, check, also, gone, 'They need money for an Operator, so do not expect it after a lost pistol.']
        : [`Look at ${at} first. ${name} there? ${watcherOf(five, who)?.name ?? 'One of us'} watches ${at} while the others go to ${g.site} together.`, check, also, gone];
    no = `ask where ${name} is, and do not cross an open view alone.`;
  } else if (p.side === 'defend') {
    // We do not know the place, but a call for our attack still says where we go.
    const g = goTo(rankSites(d, live, map), used, null, later), also = alsoThere(d, live, team, map, g.site, { player: p.player, ability: p.kind }, usual, cast),
      say = p.kind === 'op' ? `${name} ${howOften(p)} holds the Operator, not at one fixed place: smoke or flash before you cross a long view.` : `${name} ${howOften(p)} takes the first fight: go in two at a time.`;
    we = [g.first ? `Go to ${g.site} together.` : theSwitch(g), say, check, !g.first && SWITCH_BY, also, gone];
    no = 'say so early, and still go in together.';
  } else we = [p.kind === 'op' ? `Do not look down the same long view twice. Say where ${name} is.`
    : spot >= 0 ? `Look at ${at} early. ${name} there is one player, not the team. Stay on your sites until you see three of them or the spike.` : c.detail.replace(/ Keep a second route ready.*$/, ''),
    check, gone, p.side === 'attack' && plantsMost(usual, team, map)];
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
  last: Record<string, LastMatch> = {}
): Card[] {
  const busy = new Set<string>(), around: Around = { live, usual, used: new Set() }, habits = findHabits(d, team, map);
  // They played another agent in the matches we had against them, so a habit on this one weighs less.
  const other = (h: Habit) => (live.moves[`${team}|${map}|${h.side}`] ?? []).some((x) => x.player === h.player && x.agent !== h.agent && x.vs[1] > 0)
    && !(live.moves[`${team}|${map}|${h.side}`] ?? []).some((x) => x.player === h.player && x.agent === h.agent && x.vs[1] > 0);
  type Pick = { at?: string; /** Its answer works on the way to every site. */ anywhere?: boolean; agent: string; player: string; side: string; worth: number; share: number; card: () => Card };
  const proven: Pick[] = [
    ...habits.map((h) => ({
      agent: h.agent,
      player: h.player,
      side: h.side,
      at: SMOKES.has(h.ability) ? undefined : siteOfPlace(d, map, h.place),
      anywhere: anywhere(h.ability),
      worth: worth(h, last[h.id]) * (other(h) ? 0.5 : 1),
      share: h.n / h.rounds,
      card: () => callFor(d, h, five, busy, around)
    })),
    ...(usual[`${team}|${map}`]?.people ?? []).map((p) => ({
      agent: p.agent,
      player: p.player,
      side: p.side,
      worth: worth(p, p.last),
      share: p.n / p.rounds,
      card: () => callForPerson(d, team, map, p, five, busy, around)
    }))
  ].sort((a, b) => b.worth - a.worth);
  // With few matches there are no proven habits. Then show what they did so far, and say that it is only that.
  const soFar: Pick[] = seenSoFar(d, live, team, map).sort((a, b) => Number(other(a)) - Number(other(b))).filter((h) => !habits.some((x) => x.player === h.player
    && x.side === h.side && x.agent === h.agent && x.ability === h.ability && x.place === h.place)).map((h) => ({
    agent: h.agent,
    player: h.player,
    side: h.side,
    at: SMOKES.has(h.ability) ? undefined : siteOfPlace(d, map, h.place),
      anywhere: anywhere(h.ability),
    worth: 0,
    share: h.n / h.rounds,
    card: () => callFor(d, h, five, busy, around)
  }));
  const chosen: Pick[] = [], has = (x: Pick) => chosen.filter((y) => y.player === x.player).length,
    // One player has one agent in a match and an agent has one player, so two such calls could never both come.
    clash = (x: Pick) => chosen.some((y) => (y.player === x.player) !== (y.agent === x.agent));
  for (const [list, max] of [[proven, 2], [proven, CALLS], [soFar, 1], [soFar, 2]] as const) for (const x of list) {
    if (chosen.length < CALLS && !chosen.includes(x) && !clash(x) && has(x) < max && chosen.filter((y) => y.side === x.side).length < (x.side === 'defend' ? 2 : 1)) chosen.push(x);
  }
  // Still room on a side without a call: what most players of their agents do here. The page says that it is not about this team.
  for (const h of manyDo(d, team, map)) if (h.side === 'attack' && h.n / h.rounds >= MANY && !chosen.some((x) => x.side === h.side)) chosen.push({
    agent: h.agent, player: h.player, side: h.side, worth: 0, share: 0, card: () => callFor(d, h, five, busy, around)
  });
  // Our attack comes first: where we start, then the switch. The better order is the one where the switch meets the habit of its own site.
  around.cast = new Map(chosen.filter((x) => !x.player.startsWith('any-')).map((x) => [x.player, x.agent]));
  const ranked = rankSites(d, live, map).map((x) => x.site), hold = chosen.filter((x) => x.side === 'attack'),
    [a, b] = chosen.filter((x) => x.side === 'defend'),
    meets = (x: Pick, y: Pick) => { const to = ranked.find((s) => s !== x.at); return Number(!!y.anywhere || y.at === ranked.find((s) => s !== to)); },
    ours = b ? meets(b, a) > meets(a, b) ? [b, a] : [a, b] : a ? [a] : [];
  const cards = ours.map((x) => x.card());
  // With nothing about them, one attack call is enough: it names the switch itself. A call about something they do gets the switch as a second call.
  if (cards.length < 2) cards.push(plainCall(d, team, map, five, busy, around));
  // A match has two halves, so there is always a call for our defence.
  return [...cards, hold[0]?.card() ?? plainDefence(team, map, five, busy, usual)];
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

/** Who hides or blinds one place before the first of us goes in there. `own`: the first player does it alone. */
export type Cover = { player: string; name: string; ability: string; smoke: boolean; place: string; entry: string; own: boolean };
const TRADES: (AgentType | null)[] = ['Duelist', 'Initiator', 'Sentinel', 'Controller', null];
/** More than this for one side is too much to remember in a match. */
export const JOB_WORDS = 30;
/** A player must always know which calls they lead, so that may take a few words more. */
export const LEAD_WORDS = 40;
export const SIDES = ['On attack', 'On defence'] as const;
export const NO_CALL = 'no call yet';
/** "melya: Toxic screen from Garage (they defend)" is about the Toxic screen. */
const about = (title: string) => title.match(/^[^:]+: ([^:]+?) from /)?.[1];
/** The line of a job for one side, or all of it when the coach wrote it another way. */
export const jobFor = (text: string, side: (typeof SIDES)[number]) => text.split('\n').find((l) => l.startsWith(side)) ?? text;
export const weAttack = (title: string) => !/\(they attack\)|on attack$/.test(title);
/** The words of a title without the side. The side is chosen apart from the words, so a coach can write any words. */
export const titleWords = (title: string) => title.replace(/ ?\(they (?:defend|attack)\)$/, '');
/** On our page "attack" is ours, so a habit of theirs says who attacks. */
export const signWords = (title: string) => titleWords(title).replace(/ on (attack|defence)$/, (_, s) => ` when they ${s === 'attack' ? 'attack' : 'defend'}`);
export const withSide = (words: string, attack: boolean): string => {
  const w = titleWords(words).slice(0, 80);
  return !w.trim() || new RegExp(`on ${attack ? 'defence' : 'attack'}$`).test(w) ? w : `${w} (they ${attack ? 'defend' : 'attack'})`;
};
/** How every first version of a call begins. Anything else is a coach's own text, and then their words are the job. */
export const OURS = /^(?:Expect it in most rounds|Say it when you see it|(?:Go to|Take) [A-C] Site|Look first, then go to|The switch\. |Look at .+ (?:first|early)\. |Show two early|Shoot the first |Do not cross the view|Stay out of the view|Stay on your sites|Do not look down the same|Do not meet .+ alone at the start|Agree who checks|Ask early where)/;
/** The way in, "from C Long", is a place name and not one more thing to do, so it does not push out the next call. */
export const words = (s: string) => s.replace(/ from [A-Z][^.,]*(?=[.,]|$)/g, '').split(' ').length;
/** The part of a coach's text that names a player: "marceline opens B and gia smokes Heaven" has one for each. */
function named(text: string, name: string, all: string[]): string | null {
  const cut = new RegExp(`[.!?;\\n]+|,? and (?=(?:${all.join('|')})\\b)|, (?=(?:${all.join('|')})\\b)`);
  return text.split(cut).map((x) => x?.trim()).find((x) => x && new RegExp(`\\b${name}\\b`, 'i').test(x)) ?? null;
}

/** What the first player does before they go in, out of our own first sentence. */
const startOf = (rest: string) => { const at = rest.match(/^Look at (.+?) first\./)?.[1]; return at ? `look at ${at} first, then ` : /^Show two early/.test(rest) ? 'show early, wait, then ' : ''; };
/** What tells us that somebody comes from behind. A Razorvine or a Nanoswarm says nothing. */
const WATCHES = new Set(['trapwire', 'spycam', 'alarmbot', 'turret', 'trademark', 'sonic-sensor']);
type Role = { text: string; trade: string; kind: string; /** Another place than the site. */ at?: string };
/** Whoever is made for it goes in first. A leader who smokes or watches still leads, but from behind. */
function entryOf(five: Ours[], who: Ours | null): { entry: Ours; order: Ours[] } {
  const order = [...five].sort((a, b) => TRADES.indexOf(a.type) - TRADES.indexOf(b.type));
  return { order, entry: who && (who.type === 'Duelist' || !order.some((p) => p.type === 'Duelist')) ? who : order[0] };
}
/** Prowler only follows a trail and Storm surge is slow, so a real flash or a smoke comes before them. */
const WEAK = new Set(['prowler', 'storm-surge']);
/** One of us who can hide or blind a place, by name: a flash from behind first, then a smoke, a wall, and last the first player's own flash. */
export function coverFor(d: MapData, map: string, five: Ours[], c: Card, place: string, not: string[] = []): Cover | null {
  const { entry, order } = entryOf(five, splitLead(five, splitDo(c.detail)[0])[0]), others = order.filter((p) => p !== entry),
    flash = new Set([...listed].filter((a) => abilityKind(a) === 'flash' && !WEAK.has(a))),
    // The player who smokes the site keeps that job when somebody else has a flash.
    helpers = [...others].sort((a, b) => Number(b.type === 'Initiator') - Number(a.type === 'Initiator') || Number(a.type === 'Controller') - Number(b.type === 'Controller'));
  const find = (l: Ours[], kinds: AbilityKind[], only?: Set<string>): Cover | null => {
    for (const p of l) if (!not.includes(p.player)) { const ability = tool(d, map, p, kinds, only);
      if (ability) return { player: p.player, name: p.name, ability, smoke: kinds[0] === 'smoke', place, entry: entry.name, own: p === entry }; }
    return null;
  };
  return find(helpers.filter((p) => p.type !== 'Controller'), ['flash'], flash) ?? find(others, ['smoke'], SMOKES) ?? find(others, ['flash'], flash)
    ?? find(others, ['wall']) ?? find([entry], ['flash'], flash) ?? find(others, ['flash']);
}
/** The smoke or the flash that one of our players uses on this map. */
export const ownTool = (d: MapData, map: string, p: Ours, smoke: boolean): string | null => (smoke ? tool(d, map, p, ['smoke'], SMOKES)
  : tool(d, map, p, ['flash'], new Set([...listed].filter((a) => abilityKind(a) === 'flash' && !WEAK.has(a)))));
/** Viper throws this wall once and cannot move it, so a switch needs something else. */
export const ONCE = 'Toxic screen';
/** What one player does when all five of us go to a site. */
function attackRole(d: MapData, map: string, p: Ours, entry: Ours, trade: Ours | undefined, site: string | null, breaks: string | null, start: string, from = '', covers: Cover[] = [], /** It is used up by the call before. */ gone = false): Role {
  const cover = covers.find((c) => c.player === p.player);
  if (cover && !cover.own) return {
    kind: cover.smoke ? `smoke ${cover.place}` : 'cover', at: cover.smoke ? undefined : cover.place, trade: p === trade ? ` Trade ${entry.name}.${start.startsWith('show early') ? ' Show early with them.' : ''}` : '',
    text: cover.smoke ? `smoke ${cover.place}${site ? `, then ${site},` : ''} with ${cover.ability}.` : `use ${cover.ability} at ${cover.place} before ${entry.name} goes in.`
  };
  if (cover?.own && p === entry) start += `use ${cover.ability} at ${cover.place}, then `;
  const at = site ? ` at ${site}` : '', our = (...k: AbilityKind[]) => tool(d, map, p, k);
  if (p === entry) return {
    kind: 'first', trade: trade ? ` ${trade.name} trades you.` : '',
    text: breaks ? `break the ${breaks}${at}, then go in${from}.` : `${start}go in first${at || ' when we choose a site'}${from}.`
  };
  // Two show themselves: the first one in and the one who trades them.
  const back = p === trade ? ` Trade ${entry.name}.${start.startsWith('show early') ? ' Show early with them.' : ''}` : '', scout = p.type === 'Initiator' ? our('scout', 'flash') : null,
    first = p.type === 'Controller' ? our('smoke', 'wall') : null, smoke = gone && first === ONCE ? tool(d, map, p, ['smoke'], new Set(['poison-cloud'])) : first, trap = p.type === 'Sentinel' ? tool(d, map, p, ['trap', 'scout'], WATCHES) : null;
  return {
    trade: back, kind: scout ? 'scout' : smoke ? 'smoke' : trap ? 'trap' : 'in',
    text: scout ? `use ${scout}${at} before ${entry.name} goes in.` : smoke ? `smoke ${site ?? 'the way in'} with ${smoke}.`
      : trap ? `watch our back with ${trap}${site ? ` on the way to ${site}` : ''}.` : p.type === 'Sentinel' ? `go in last${at} and look back.` : `go in right behind ${entry.name}${at}.`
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

/** Two short lines for each of our players: what they do when we attack and when we defend, where, and who trades whom.
 * `from` is the last place before the site, for each call: only the first one in hears it, the others follow. */
export function jobsFor(d: MapData, live: LiveData, team: string, map: string, calls: Card[], five: Ours[], from: (string | null)[] = [], covers: Cover[][] = []): Job[] {
  void live; void team;
  const tells = findHabits(d, CLOUD9_GC, map).sort((a, b) => b.gap - a.gap), names = five.map((p) => p.name),
    // The site they plant at most gets two of us, as the call says.
    at = posts(d, map, five, calls.map((c) => splitDo(c.detail)[0].match(/They plant most at ([A-C] Site)/)?.[1]).find(Boolean)), { order } = entryOf(five, null);
  const list = calls.flatMap((c, i) => {
    if (!c.title.trim()) return [];
    const [who, rest] = splitLead(five, splitDo(c.detail)[0]), attack = weAttack(c.title), own = !OURS.test(rest);
    const { entry } = entryOf(five, who);
    return [{ i, who, rest, attack, own, entry, trade: order.find((p) => p !== entry), site: attack ? siteIn(rest) : null,
      what: about(c.title), breaks: attack && rest.includes(`${about(c.title)} is usually there: shoot`) ? about(c.title)! : null, start: attack ? startOf(rest) : '' }];
  });
  return five.map((p) => {
    const tell = tells.find((h) => h.player === p.player), attack = list.filter((x) => x.attack), defend = list.filter((x) => !x.attack);
    const own = (x: (typeof list)[number]) => {
      const mine = named(x.rest, p.name, names);
      // "gia smokes A Long first" is a part of the job: the site still gets its smoke, and the job tells both.
      if (mine && x.attack && covers[x.i]?.some((c) => c.player === p.player) && /^\S+ (?:smokes?|flash(?:es)?|blinds?) /.test(mine)) return null;
      const stay = x.rest.match(new RegExp(`first\\. (\\S+) there\\? ${p.name} watches (.+?) while the others go`));
      if (stay) return `if ${stay[1]} is at ${stay[2]}, keep them busy. If not, go along.`;
      if (mine) return `${mine.replace(new RegExp(`^${p.name} watches (.+) while the others go$`), 'watch $1 alone, so the others can go')}.`;
      // The leader reads the coach's first sentence as it was written.
      const first = x.own && x.who === p && x.rest.trim() ? x.rest.trim().match(/^.*?[.!?](?= |$)|^.+/s)![0].replace(/([^.!?])$/, '$1.') : null;
      // A sentence about a teammate is theirs to do. The leader says it.
      return first && names.some((n) => n !== p.name && new RegExp(`\\b${n}\\b`, 'i').test(first)) ? `say it to the team: ${first}` : first;
    };
    const head = (side: string, x: (typeof list)[number]) => `${side}, ${x.who === p ? 'lead ' : ''}call ${x.i + 1}${x.who === p && x.what
      ? ` (their ${x.what})` : ''}: `;
    const way = (i: number) => (from[i] ? ` from ${from[i]}` : '');
    const role = (x: (typeof list)[number], gone = false) => attackRole(d, map, p, x.entry, x.trade, x.site, x.breaks, x.start, way(x.i), covers[x.i], gone);
    let a: string;
    const [x, ...more] = attack;
    if (!x) {
      const r = attackRole(d, map, p, order[0], order[1], null, null, '');
      a = `${SIDES[0]}, ${NO_CALL}: ${r.text}${r.trade}`;
    } else {
      const r = role(x);
      a = `${head(SIDES[0], x)}${own(x) ?? `${r.text}${r.trade}`}`;
      // The call they lead comes before the others, so it is never the one that does not fit.
      for (const y of [...more].sort((m, n) => Number(n.who === p) - Number(m.who === p))) {
        const s = role(y, r.text.includes(ONCE)), text = own(y) ?? (!own(x) && s.kind === r.kind && !r.text.includes(ONCE) && (r.kind === 'first' ? !y.breaks && !x.start : r.kind !== 'in' || y.entry === x.entry) ? `the same${s.at ?? y.site ? ` at ${s.at ?? y.site}` : ''}${r.kind === 'first' ? way(y.i) : ''}.` : s.text);
        const line = ` Call ${y.i + 1}${y.who === p ? ', you lead' : ''}: ${text}`;
        // Too long: a short line is better than a call the player does not know about.
        const short = ` Call ${y.i + 1}${y.who === p ? ', you lead' : ''}: go to ${y.site ?? 'the site we choose'}.`;
        const behind = y.entry === p ? short : ` Call ${y.i + 1}${y.who === p ? ', you lead' : ''}: follow ${y.entry.name} to ${y.site ?? 'the site'}.`;
        if (words(a + line) <= JOB_WORDS + (y.who === p || y.entry === p ? 16 : covers[y.i]?.some((c) => c.player === p.player) ? 8 : 0)) a += line; else if (words(a + behind) <= JOB_WORDS + (y.who === p ? 6 : 0)) a += behind; else if (words(a + short) <= JOB_WORDS + (y.who === p ? 6 : 0)) a += short;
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

/** The player and the agent that a call is about. */
export function habitParts(habit = ''): { player: string; agent: string } | null {
  const l = habit.replace(/^(?:seen|many)\|/, '').split('|');
  return l.length !== 7 ? null : l[0] === 'usual' ? { player: l[5], agent: l[6] } : { player: l[3], agent: l[4] };
}
/** The site a job names for our defence, also in a coach's own words: "play B Site", "anchor B Site". */
export const holdOf = (text: string | undefined): string | null => text?.split('\n').find((l) => l.startsWith('On defence'))?.match(/\b(?:hold|play|anchor|guard|watch|stay (?:at|on)|be at|go to) ([A-C] Site)/)?.[1] ?? null;

/** What a coach's own words for a job say that the calls no longer say: another site, or somebody else who leads. Empty when they agree. */
export function jobDrift(text: string, name: string, calls: Card[], five: Ours[]): string {
  for (const part of text.split(/(?=\bcall \d)/i)) {
    const n = Number(part.match(/^call (\d)/i)?.[1]), c = calls[n - 1];
    if (!n || !c?.title.trim()) continue;
    const [lead, we] = splitLead(five, splitDo(c.detail)[0]), site = weAttack(c.title) ? siteIn(we) : null, said = [...part.matchAll(/\b([A-C]) Site\b/g)].map((m) => `${m[1]} Site`);
    // The one who watches the other site while we go is where the plan wants them.
    if (site && said.length && !said.includes(site) && !we.includes(`${name} watches `)) return `These words say ${said[0]} for call ${n}, but call ${n} goes to ${site}.`;
    const leads = /you lead/i.test(part) || new RegExp(`\\blead call ${n}\\b`, 'i').test(text);
    if (lead && leads && lead.name !== name) return `These words say that ${name} leads call ${n}, but ${lead.name} leads it now.`;
    if (lead?.name === name && !leads) return `${name} leads call ${n} now, and these words do not say it.`;
  }
  return '';
}

/** The numbers behind the site in a call. They are looked up, never saved with the plan. */
export function siteText(live: LiveData, map: string, c: Card): string {
  const site = weAttack(c.title) && siteIn(splitDo(c.detail)[0]);
  return site ? [siteProof(live, map, site), lookProof(live)].filter(Boolean).join(' ') : '';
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
