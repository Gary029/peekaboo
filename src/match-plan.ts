// Eka's match plan: what happened last time, at most three calls, and one job for each of our players.
// Everything about the opponent is a count. What we do about it is our own suggestion, and the coach can change every word.
import type { LiveData, Meeting, Move } from '../pipeline/live.ts';
import { typeOf, type AgentType } from './agent-types.ts';
import { DEFENCE_ONLY, draft, findHabits, nice, proof, type Card, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualData, type UsualPerson } from './data.ts';
import { abilityKind, type AbilityKind } from './ability-kinds.ts';
import { few, type LastMatch } from './last-match.ts';
import { usualCard, usualTitle, worth } from './usual.ts';

export const CALLS = 3, DETAIL = 400, WE = 240;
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

const SMOKES = new Set(['dark-cover', 'sky-smoke', 'poison-cloud', 'toxic-screen', 'cove', 'nebula', 'ruse']),
  EYES = new Set(['recon-bolt', 'haunt', 'spycam']);

/** Who on our side leads the answer, from what their agent is made for. */
export function leader(
  five: Ours[],
  h: Pick<Habit, 'side' | 'ability'> | Pick<UsualPerson, 'side' | 'kind'>,
  busy: Set<string> = new Set()
): Ours | null {
  const want: AgentType[] = 'ability' in h ? (h.side === 'attack' ? ['Sentinel', 'Controller'] : SMOKES.has(h.ability)
      ? ['Controller', 'Initiator']
      : EYES.has(h.ability) ? ['Initiator', 'Duelist'] : ['Duelist', 'Initiator'])
    : h.kind === 'op' ? ['Controller', 'Initiator'] : ['Initiator', 'Duelist'];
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

/** The sites, nearest to a place first. */
const sitesFrom = (d: MapData, map: string, place: number) => {
  const p = d.maps[map].places, far = (x: { col: number; row: number }) => Math.hypot(
    x.col - p[place].col,
    x.row - p[place].row
  );
  return p.filter((x) => x.kind === 'site').sort((a, b) => far(a) - far(b)).map((x) => x.name);
};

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

export function callFor(d: MapData, h: Habit, five: Ours[], busy?: Set<string>): Card {
  const who = leader(five, h, busy),
    next = second(d, h),
    c = draft(d, 'stop', h),
    what = nice(h.ability),
    where = d.maps[h.map].places[h.place].name;
  // We know where a player stood, not where a smoke landed, so the advice names sites and not the smoked spot.
  const order = sitesFrom(d, h.map, h.place), kind = abilityKind(h.ability), our = tool(d, h.map, who, ['scout', 'burn']);
  const job = h.side === 'attack'
    ? `Say it when you see it at ${where}. The nearest site is ${order[0]}. The others hold their places until there is a second sign there.`
    : SMOKES.has(h.ability)
      ? `When you see it, stop and stay together. Go in when it ends. If time runs short, go to ${order.at(-1)}.`
      : `${c.detail.replace(/ Keep a second route ready.*$/, '')}${our && (kind === 'trap' || h.ability === 'spycam')
        ? ` Try ${our} first.`
        : ''} If it costs too much time, go to ${order.at(-1)}.`;
  return {
    ...c,
    title: `${c.title} (they ${h.side})`.slice(0, 80),
    detail: joinDo(
      joinLead(who, job),
      next
        ? `look for the ${what} at ${next.place}, then play our normal plan.`
        : `say "no ${what}" and play our normal plan.`
    ).slice(0, DETAIL)
  };
}

export function callForPerson(
  d: MapData,
  team: string,
  map: string,
  p: UsualPerson,
  five: Ours[],
  busy?: Set<string>
): Card {
  const who = leader(five, p, busy), c = usualCard(d, team, map, p),
    our = p.kind === 'first' ? null : tool(d, map, who, p.kind === 'op' ? ['smoke', 'flash', 'wall'] : ['scout', 'flash']),
    job = our
      ? p.kind === 'op'
        ? `Ask early where ${d.players[p.player] ?? p.player} is. Use ${our} before we cross a long line of sight.`
        : `Check ${p.what} first with ${our}, and do not walk in alone.`
      : c.detail.replace(/ Keep a second route ready.*$/, '');
  return {
    ...c,
    title: usualTitle(d, p).slice(0, 80),
    detail: joinDo(
      joinLead(who, job),
      `say so early and play our normal plan.`
    ).slice(0, DETAIL)
  };
}

/** Set-ups they used in at least half of their rounds, without the proof that a habit needs. Movement and damage abilities say too little. */
export function seenSoFar(d: MapData, live: LiveData, team: string, map: string): Habit[] {
  const placed = new Set(d.placed);
  return (['defend', 'attack'] as const).flatMap((side) => (live.moves[`${team}|${map}|${side}`]
    ?? []).filter((m) => (placed.has(m.ability) || (side === 'defend' && DEFENCE_ONLY.has(m.ability))) && m.n >= 5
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

export const seenProof = (h: Habit) => `Seen in ${h.n} of ${h.rounds} rounds. Too little to call it a habit: many teams may do this.`;

/** The habits most likely to matter in the next match, at most two for one player. */
export function pickCalls(
  d: MapData,
  usual: UsualData,
  live: LiveData,
  team: string,
  map: string,
  five: Ours[],
  last: Record<string, LastMatch> = {}
): Card[] {
  const busy = new Set<string>();
  const all = [
    ...findHabits(d, team, map).map((h) => ({
      player: h.player,
      worth: worth(h, last[h.id]),
      card: () => callFor(d, h, five, busy)
    })),
    ...(usual[`${team}|${map}`]?.people ?? []).map((p) => ({
      player: p.player,
      worth: worth(p),
      card: () => callForPerson(d, team, map, p, five, busy)
    }))
  ].sort((a, b) => b.worth - a.worth);
  const times = new Map<string, number>(), rest: typeof all = [], first = all.filter((x) => {
    const n = (times.get(x.player) ?? 0) + 1;
    times.set(x.player, n);
    return n <= 2 || !rest.push(x);
  });
  const chosen = [...first, ...rest].slice(0, CALLS), seen = new Set(chosen.map((x) => x.player)),
    best = chosen.map((x) => x.card());
  // With few matches there are no proven habits. Then show what they did so far, and say that it is only that.
  if (best.length < CALLS) for (const h of seenSoFar(d, live, team, map)) {
    if (best.length >= CALLS) break;
    if (seen.has(h.player)) continue;
    seen.add(h.player);
    best.push(callFor(d, h, five, busy));
  }
  return best;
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
  /** The call they lead or back up, from 0. */ call: number | null
};

/** One short job for each of our players: the call they lead, or who they back up, and what others can read about them. */
export function jobsFor(d: MapData, live: LiveData, team: string, map: string, calls: Card[], five: Ours[]): Job[] {
  const real = calls.filter((c) => c.title.trim()), tells = findHabits(d, CLOUD9_GC, map).sort((a, b) => b.gap - a.gap);
  let spare = 0;
  const leads = new Map(five.map((p) => [
    p.player,
    real.flatMap((c, i) => (splitLead(five, c.detail)[0] === p ? [i] : []))
  ]));
  return five.map((p) => {
    const mine = leads.get(p.player)!, tell = tells.find((h) => h.player === p.player), parts: string[] = [];
    let call: number | null = mine[0] ?? null;
    if (mine.length) parts.push(...mine.map((i) => `Lead call ${i + 1}: ${real[i].title}.`));
    else if (real.length) {
      const led = real.map((c, i) => ({
        i,
        who: splitLead(five, c.detail)[0]
      })).filter((x) => x.who), x = led[spare++ % Math.max(1, led.length)];
      call = x?.i ?? null;
      parts.push(x
        ? `Back up ${x.who!.name} on call ${x.i + 1}. Stay close enough to trade.`
        : 'Know the calls and say what you see.');
    }
    if (tell) parts.push(`They can read your ${nice(tell.ability)} at ${d.maps[map].places[tell.place].name} on ${tell.side
    === 'attack' ? 'attack' : 'defence'}. Prepare a second spot.`);
    if (!parts.length) parts.push(
      'We have no clear habit to warn you about. Play your normal game and tell us what you see early.');
    return {
      player: p.player,
      name: p.name,
      agent: p.agent,
      text: parts.join(' '),
      why: tell ? proof(d, tell) : '',
      call
    };
  });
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
