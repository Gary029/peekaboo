// Who stands out in a team, and what to say about it. The words follow the test in players.json: some numbers come back later, some are mostly chance.
import type { AgentType } from './agent-types.ts';

export type PlayerRow = {
  rounds: number;
  matches: number;
  type: AgentType | null;
  net: { own: number; others: number; gap: number; error: number; rounds: number } | null;
  big: { count: number; own: number; others: number; gap: number };
  aces: number;
  last: { tries: number; won: number; usual: number };
  varied: { rounds: number; own: number; others: number } | null
};
/** How alike the same number was before and after one date: 1 is the same order of players, 0 is chance. */
export type PlayerCheck = { players: number; net: number; big: number; aces: number; last: number; varied: number };
export type PlayerFile = { players: Record<string, PlayerRow>; check: PlayerCheck };

/** The fewest rounds, last-alive rounds and ability uses behind a name, and the smallest difference in places that counts. */
export const ROUNDS = 100, TRIES = 20, USES = 100, CLEAR = 0.02;

export type Pick4 = {
  key: 'top' | 'ace' | 'last' | 'varied';
  title: string;
  who: string | null;
  text: string;
  plan: string;
  talk: string
};
type Named = { id: string; name: string; row: PlayerRow };
const pct = (v: number) => `${Math.round(100 * v)}%`,
  s = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** How far the wins as the last one alive are from what others win, in steps of normal luck. */
export const luck = (l: PlayerRow['last']) => (l.tries ? (l.won - l.usual) / Math.sqrt(Math.max(
  0.5,
  l.usual * (1 - l.usual / l.tries)
)) : 0);

/** Boo's answer to "who is their best player". */
export function starSay(d: { lineup: Record<string, string[]>; players: Record<string, string> }, team: string, f: PlayerFile): string {
  const five = (d.lineup[team] ?? []).filter((p) => f.players[p]).map((id) => ({ id, name: d.players[id] ?? id, row: f.players[id] })),
    top = standouts(five).find((x) => x.key === 'top');
  return !five.length || !top ? '' : top.who ? `Their top player is ${top.who}. ${top.text} ${top.plan}` : top.text;
}

/** The four people a coach asks about. A name is only given when the numbers hold one, and a close race is called close. */
export function standouts(five: Named[]): Pick4[] {
  const ready = five.filter((p) => p.row.rounds >= ROUNDS), nobody = 'Not enough rounds yet.';
  const net = ready.filter((p) => p.row.net).sort((a, b) => b.row.net!.gap - a.row.net!.gap), [a, b] = net,
    near = a && b && a.row.net!.gap - b.row.net!.gap < 1.64 * Math.hypot(a.row.net!.error, b.row.net!.error);
  const hundred = (v: number) => `${v > 0 ? '+' : ''}${Math.round(100 * v)}`;
  const ace = [...ready].sort((x, y) => y.row.aces - x.row.aces || y.row.big.own - x.row.big.own)[0],
    alone = ready.filter((p) => p.row.last.tries >= TRIES).sort((x, y) => luck(y.row.last) - luck(x.row.last))[0],
    gap = (p: Named) => p.row.varied!.own - p.row.varied!.others,
    spots = ready.filter((p) => (p.row.varied?.rounds ?? 0) >= USES).sort((x, y) => gap(y) - gap(x)),
    wild = spots[0],
    open = spots.at(-1);
  return [
    {
      key: 'top',
      title: 'Top player',
      who: a && a.row.net!.gap > a.row.net!.error ? a.name : null,
      text: !a ? nobody : a.row.net!.gap <= a.row.net!.error
        ? 'Nobody is clearly above others on the same agents.'
        : `Kills minus deaths: ${hundred(a.row.net!.own)} in 100 rounds. Others on the same agents: ${hundred(a.row.net!.others)}.${near
          ? ` Close with ${b.name}.`
          : ''}`,
      plan: 'Plan for them first, and never fight them alone.',
      talk: 'Ask what they look for before a fight, and share it with the team.'
    },
    {
      key: 'ace',
      title: 'Most aces',
      who: ace?.row.aces ? ace.name : null,
      text: !ace ? nobody : `${ace.row.aces
        ? `${s(ace.row.aces, 'ace')} in ${ace.row.rounds} rounds`
        : 'No ace in these rounds'}. ${ace.row.aces
        ? 'Three or more kills'
        : `${ace.name} had the most big rounds: three or more kills`} in ${ace.row.big.count} (${pct(ace.row.big.own)}).`,
      plan: 'After their second kill, stop going in one by one.',
      talk: 'Watch one big round together and find what set it up.'
    },
    {
      key: 'last',
      title: 'Clutch player',
      who: alone && luck(alone.row.last) >= 1 ? alone.name : null,
      text: !alone ? `Nobody was the last one alive in ${TRIES} rounds yet.` : `${luck(alone.row.last) < 1
        ? `All are close to normal. ${alone.name} did best: won`
        : 'Won'} ${alone.row.last.won} of ${alone.row.last.tries} rounds as the last one alive. Others win about ${Math.round(
        alone.row.last.usual)} from the same moments.`,
      plan: 'When they are the last one, go together and use the time.',
      talk: 'Replay two of these rounds and ask what they knew.'
    },
    {
      key: 'varied',
      title: 'Most unpredictable',
      who: wild && gap(wild) >= CLEAR ? wild.name : null,
      text: !wild ? nobody : `${gap(wild) >= CLEAR
        ? `In two of their rounds, the same ability came from different places ${pct(wild.row.varied!.own)} of the time. Others: ${pct(
          wild.row.varied!.others)}.`
        : 'All five change their ability places about as much as others.'}${open && gap(open) <= -CLEAR
        ? ` Easiest to read: ${open.name}, ${pct(open.row.varied!.own)} (others ${pct(open.row.varied!.others)}).`
        : ''}`,
      plan: 'Do not wait for them in one spot. Watch, then react.',
      talk: 'Ask which changes are a plan and which are a feeling.'
    },
  ];
}

const p100 = (v: number) => `${Math.round(100 * v)}%`;
/** The same numbers for the player: one good thing first, then one thing to look at. No order of players. */
export function forPlayer(r: PlayerRow): { good: string; next: string } | null {
  if (r.rounds < ROUNDS || !r.net) return null;
  const edge = r.net.gap / r.net.error, alone = r.last.tries >= TRIES ? luck(r.last) : 0;
  const good = edge > 1 && edge >= alone ? 'You win more of your fights than others on your agents.' : alone >= 1
    ? `As the last one alive you won ${r.last.won} of ${r.last.tries} rounds. Others win about ${Math.round(r.last.usual)}.`
    : r.big.gap > 0.01
      ? `You have more big rounds than others on your agents: ${r.big.count} with three or more kills.`
      : r.varied && r.varied.own - r.varied.others > 0.03 ? `You change the places of your abilities more than others: ${p100(r.varied.own)} against ${p100(r.varied.others)}. That makes you harder to read.`
      : 'Your fights are close to others on your agents. Your team can count on you.';
  const next = edge < -1 ? 'Look at three rounds where you died early. Was a teammate close enough to help?' : alone
  <= -1
    ? `Practise being the last one alive: you won ${r.last.won} of ${r.last.tries}, others about ${Math.round(r.last.usual)}. Start with time and the spike.`
    : r.varied && r.varied.others - r.varied.own > 0.03 ? `You use abilities from the same places more than others: a different place in ${p100(r.varied.own)}, others ${p100(r.varied.others)}. Add one second place this week.`
    : 'Pick one round you lost as the last one alive, and say out loud what you knew then.';
  return { good, next };
}

/** Which of these numbers say something about the next match. */
export const comesBack = (v: number) => (v >= 0.4 ? 'partly comes back' : v >= 0.2
  ? 'comes back a little'
  : 'is close to chance');
