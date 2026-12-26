// Eka's match plan: what happened last time, at most three calls, and one short job for each side for each of our players.
// Everything about the opponent is a count. What we do about it is our own suggestion, and the coach can change every word.
import type { LiveData, Meeting, Move } from '../pipeline/live.ts';
import { typeOf, type AgentType } from './agent-types.ts';
import { DEFENCE_ONLY, draft, findHabits, nice, ownSpawn, proof, type Card, type Habit } from './cards.ts';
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

export const SMOKES = new Set(['dark-cover', 'sky-smoke', 'poison-cloud', 'toxic-screen', 'cove', 'nebula', 'ruse']),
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

/** Something they do in most rounds is no signal to wait for: it is where the plan starts. */
export const MOST_ROUNDS = 0.7;
/** How such a call begins, so the page and Boo say "we expect" and not "if we see". */
export const EXPECT = 'Expect it in most rounds';
export const inMost = (h: Pick<Habit, 'n' | 'rounds'>) => h.n / h.rounds >= MOST_ROUNDS;

export function callFor(d: MapData, h: Habit, five: Ours[], busy?: Set<string>): Card {
  const who = leader(five, h, busy),
    next = second(d, h),
    c = draft(d, 'stop', h),
    what = nice(h.ability),
    where = d.maps[h.map].places[h.place].name;
  // We know where a player stood, not where a smoke landed, so the advice names sites and not the smoked spot.
  const order = sitesFrom(d, h.map, h.place), kind = abilityKind(h.ability), smoke = SMOKES.has(h.ability),
    our = tool(d, h.map, who, h.side === 'attack' ? ['scout'] : ['scout', smoke ? 'flash' : 'burn']), most = inMost(h),
    swap = `Change between ${order[0]} and ${order.at(-1)}, so they cannot read us.`;
  const job = h.side === 'attack'
    ? most
      ? `${EXPECT}, so it does not tell us the site. Nobody moves for it. ${our
        ? `Use ${our} to find out what comes next.`
        : 'Wait for a second sign.'}`
      : `Say it when you see it at ${where}. The nearest site is ${order[0]}. The others hold their places until there is a second sign there.`
    : smoke
      ? most
        ? `${EXPECT}, so do not wait for it to end. Choose the site before the round. ${our
          ? `Use ${our} first, then go in together.`
          : 'Go in together.'} ${swap}`
        : `When you see it, stay together. ${our ? `Use ${our} to look first, then go.` : 'Go when it ends.'} ${swap}`
      : `${most ? `${EXPECT}. ` : ''}${c.detail.replace(/ Keep a second route ready.*$/, '')}${our && (kind
        === 'trap' || h.ability === 'spycam')
        ? ` Try ${our} first.`
        : ''} If it costs too much time, go to ${order[1]}.`;
  return {
    ...c,
    title: `${c.title} (they ${h.side})`.slice(0, 80),
    detail: joinDo(
      joinLead(who, job),
      most
        ? `say "no ${what}" at once, because this round is different.${next ? ` Look at ${next.place}.` : ''}`
        : next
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

export const seenProof = (h: Habit) => `Seen in ${h.n} of ${h.rounds} rounds. Other teams may do the same, so it is not a proven habit of theirs.`;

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
  const busy = new Set<string>(), habits = findHabits(d, team, map);
  type Pick = { player: string; side: string; worth: number; share: number; card: () => Card };
  const proven: Pick[] = [
    ...habits.map((h) => ({
      player: h.player,
      side: h.side,
      worth: worth(h, last[h.id]),
      share: h.n / h.rounds,
      card: () => callFor(d, h, five, busy)
    })),
    ...(usual[`${team}|${map}`]?.people ?? []).map((p) => ({
      player: p.player,
      side: p.side,
      worth: worth(p),
      share: p.n / p.rounds,
      card: () => callForPerson(d, team, map, p, five, busy)
    }))
  ].sort((a, b) => b.worth - a.worth);
  // With few matches there are no proven habits. Then show what they did so far, and say that it is only that.
  const soFar: Pick[] = seenSoFar(d, live, team, map).filter((h) => !habits.some((x) => x.player === h.player
    && x.side === h.side && x.agent === h.agent && x.ability === h.ability && x.place === h.place)).map((h) => ({
    player: h.player,
    side: h.side,
    worth: 0,
    share: h.n / h.rounds,
    card: () => callFor(d, h, five, busy)
  }));
  const chosen: Pick[] = [], has = (x: Pick) => chosen.filter((y) => y.player === x.player).length;
  for (const [list, max] of [[proven, 2], [proven, CALLS], [soFar, 1], [soFar, 2]] as const) for (const x of list) {
    if (chosen.length < CALLS && !chosen.includes(x) && has(x) < max) chosen.push(x);
  }
  // Three calls for their defence leave us without a plan for the other half of the match.
  const sides = new Set(chosen.map((x) => x.side));
  if (sides.size === 1) {
    // What comes in most rounds is first, because we will surely meet it.
    const other = [...proven, ...soFar].filter((x) => !sides.has(x.side)).sort((a, b) => b.share - a.share)[0];
    if (other) {
      const full = has(other) >= 2 ? chosen.findLastIndex((x) => x.player === other.player) : CALLS - 1;
      chosen.splice(Math.min(chosen.length, full), 1);
      chosen.push(other);
    }
  }
  return chosen.map((x) => x.card());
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
  /** The call they lead or back up, from 0. */ call: number | null
};

/** The one thing to do in a call. "Expect it in most rounds" explains the call, so it is not part of the job. */
const action = (text: string) => {
  const all = text.split(/(?<=[.!?]) +/).filter(Boolean),
    does = all.find((s) => /^(?:Use|Try|Check|Break|Choose) /.test(s) && !/^Choose the site/.test(s))
      ?? all.find((s) => !s.startsWith(EXPECT) && !/^(?:When you see it|Change between|Nobody moves)/.test(s)) ?? all[0] ?? '';
  return does && does[0].toLowerCase() + does.slice(1);
};

/** What a player does while somebody else leads: what their agent is made for, with an ability they really use here. */
function help(d: MapData, map: string, p: Ours, lead: string, weAttack: boolean): string {
  const our = (...k: AbilityKind[]) => tool(d, map, p, k);
  const x = p.type === 'Initiator'
    ? our('scout', 'flash')
    : p.type === 'Controller' ? our('smoke', 'wall') : p.type === 'Sentinel' ? our('trap', 'scout') : null;
  if (!x) return weAttack ? `go in right after ${lead}.` : `stay near ${lead}.`;
  if (p.type === 'Initiator') return weAttack ? `use ${x} before ${lead} goes in.` : `use ${x} where ${lead} calls it.`;
  if (p.type === 'Controller') return weAttack ? `smoke the way in with ${x}.` : `keep ${x} for the site they go to.`;
  return weAttack ? `put ${x} behind us.` : `keep ${x} on the site ${lead} leaves.`;
}
const TRADES: (AgentType | null)[] = ['Duelist', 'Initiator', 'Sentinel', 'Controller', null];
/** More than this for one side is too much to remember in a match. */
export const JOB_WORDS = 24;
export const SIDES = ['On attack', 'On defence'] as const;
export const NO_CALL = 'no call yet';
/** Nothing about the opponent is clear for this side. Then the job is what the agent is made for, with an ability they really use here. */
function alone(d: MapData, map: string, p: Ours, weAttack: boolean, five: Ours[]): string {
  const x = p.type === 'Initiator' ? tool(d, map, p, ['scout', 'flash'])
    : p.type === 'Controller' ? tool(d, map, p, ['smoke', 'wall']) : p.type === 'Sentinel' ? tool(d, map, p, ['trap', 'scout']) : null;
  const first = five.find((o) => o.type === 'Duelist');
  if (p.type === 'Duelist' && first && first !== p && weAttack) return `go in right after ${first.name}. Trade ${first.name}.`;
  if (p.type === 'Duelist') return weAttack ? 'go in first when we choose a site.' : 'take one early look, then fall back.';
  if (!x) return weAttack ? 'go in with the group.' : 'hold your place and say what you see.';
  if (p.type === 'Initiator') return weAttack ? `use ${x} before we go in.` : `use ${x} early and say what you see.`;
  if (p.type === 'Controller') return weAttack ? `smoke the way in with ${x}.` : `keep ${x} for the site they go to.`;
  return weAttack ? `put ${x} behind us.` : `put ${x} on the site you hold.`;
}
/** "melya: Toxic screen from Garage (they defend)" is about the Toxic screen. */
const about = (title: string) => title.match(/^[^:]+: ([^:]+?) from /)?.[1];
/** The line of a job for one side, or all of it when the coach wrote it another way. */
export const jobFor = (text: string, side: (typeof SIDES)[number]) => text.split('\n').find((l) => l.startsWith(side)) ?? text;

/** Two short lines for each of our players: what they do when we attack and when we defend, and who trades whom. */
export function jobsFor(d: MapData, live: LiveData, team: string, map: string, calls: Card[], five: Ours[]): Job[] {
  const real = calls.filter((c) => c.title.trim()), tells = findHabits(d, CLOUD9_GC, map).sort((a, b) => b.gap - a.gap);
  const led = real.flatMap((c, i) => {
    const [who, rest] = splitLead(five, splitDo(c.detail)[0]);
    return who ? [{ i, who, rest, weAttack: !/\(they attack\)|on attack$/.test(c.title) }] : [];
  });
  const plans = SIDES.map((name, k) => {
    // One player can lead two calls of one side. Then the first one is their job, and the second one is on the call.
    const here = led.filter((x) => x.weAttack === !k), first = here.filter((x, i) => here.findIndex((y) => y.who === x.who) === i),
      free = five.filter((p) => !here.some((x) => x.who === p)).sort((a, b) => TRADES.indexOf(a.type) - TRADES.indexOf(b.type)),
      trader = new Map(first.map((x, i) => [x, free[i]]));
    return { name, weAttack: !k, here: first, free, trader };
  });
  return five.map((p) => {
    const tell = tells.find((h) => h.player === p.player), leads: number[] = [], helps: number[] = [];
    const lines = plans.map(({ name, weAttack, here, free, trader }) => {
      const mine = here.find((x) => x.who === p), backs = here.find((x) => trader.get(x) === p),
        x = mine ?? backs ?? here[free.indexOf(p) % here.length];
      if (!x) return `${name}, ${NO_CALL}: ${alone(d, map, p, weAttack, five)}`;
      (mine ? leads : helps).push(x.i);
      if (mine) {
        const does = action(x.rest), what = about(real[x.i].title);
        const smoke = weAttack && p.type === 'Controller' ? tool(d, map, p, ['smoke', 'wall']) : null, t = trader.get(x);
        return `${name}, lead call ${x.i + 1}${what ? ` (${what})` : ''}: ${does}${smoke && !does.includes(smoke) ? ` Smoke the way in with ${smoke}.` : ''}${t
          ? ` ${t.name} trades you.` : ''}`;
      }
      const does = help(d, map, p, x.who.name, weAttack);
      return `${name}, call ${x.i + 1}: ${does}${backs ? ` Trade ${x.who.name}.` : ''}`;
    });
    return {
      player: p.player,
      name: p.name,
      agent: p.agent,
      text: lines.join('\n'),
      why: tell ? proof(d, tell) : '',
      tell: tell ? `They can read your ${nice(tell.ability)} at ${d.maps[map].places[tell.place].name} on ${tell.side === 'attack'
        ? 'attack' : 'defence'}. Prepare a second spot.` : '',
      call: leads[0] ?? helps[0] ?? null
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
