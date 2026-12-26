// Eka's match plan: what happened last time, at most three calls, and one job for each of our players.
// Everything about the opponent is a count. What we do about it is our own suggestion, and the coach can change every word.
import type { LiveData, Meeting, Move } from '../pipeline/live.ts';
import { typeOf, type AgentType } from './agent-types.ts';
import { DEFENCE_ONLY, draft, findHabits, nice, proof, type Card, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualData, type UsualPerson } from './data.ts';
import { usualCard, usualId, usualProof, usualTitle } from './usual.ts';

export const CALLS = 3, DETAIL = 400;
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
  const job = h.side === 'attack'
    ? `Say it when you see it at ${where}. The others hold their places until there is a second sign near the same site.`
    : c.detail.replace(/ Keep a second route ready.*$/, '');
  return {
    ...c,
    title: `${c.title} (they ${h.side})`.slice(0, 80),
    detail: joinDo(
      `${who ? `${called(who)} leads. ` : ''}${job}`,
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
  const who = leader(five, p, busy), c = usualCard(d, team, map, p);
  return {
    ...c,
    title: usualTitle(d, p).slice(0, 80),
    detail: joinDo(
      `${who ? `${called(who)} leads. ` : ''}${c.detail.replace(/ Keep a second route ready.*$/, '')}`,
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

/** The clearest first, one for each of their players, then the rest. The same order as Pe. */
export function pickCalls(
  d: MapData,
  usual: UsualData,
  live: LiveData,
  team: string,
  map: string,
  five: Ours[]
): Card[] {
  const busy = new Set<string>();
  const all = [
    ...findHabits(d, team, map).map((h) => ({
      player: h.player,
      gap: h.gap,
      card: () => callFor(d, h, five, busy)
    })),
    ...(usual[`${team}|${map}`]?.people ?? []).map((p) => ({
      player: p.player,
      gap: p.gap,
      card: () => callForPerson(d, team, map, p, five, busy)
    }))
  ].sort((a, b) => b.gap - a.gap);
  const seen = new Set<string>(),
    first = all.filter((x) => !seen.has(x.player) && seen.add(x.player)),
    best = [...first, ...all.filter((x) => !first.includes(x))].slice(0, CALLS).map((x) => x.card());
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
    ? `Against us: ${m.vs[0]} of ${m.vs[1]} rounds.`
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
    real.flatMap((c, i) => (c.detail.startsWith(`${called(p)} leads`) ? [i] : []))
  ]));
  return five.map((p) => {
    const mine = leads.get(p.player)!, tell = tells.find((h) => h.player === p.player), parts: string[] = [];
    let call: number | null = mine[0] ?? null;
    if (mine.length) parts.push(...mine.map((i) => `Lead call ${i + 1}: ${real[i].title}.`));
    else if (real.length) {
      const led = real.map((c, i) => ({
        i,
        who: five.find((x) => c.detail.startsWith(`${called(x)} leads`))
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
      >= 5 && m.vs[0] / m.vs[1] >= 0.5));
  return {
    here: all.filter((m) => m.map === map),
    other: all.filter((m) => m.map !== map),
    did: did.sort((a, b) => b.vs[0] / b.vs[1] - a.vs[0] / a.vs[1]).slice(0, 4)
  };
}
