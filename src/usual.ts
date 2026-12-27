// Rules for the "usually" lines in Pe.
import type { Card } from './cards.ts';
import type { MapData, UsualData, UsualPerson } from './data.ts';
import type { LastMatch } from './last-match.ts';

export const agentName = (a: string) => (a === 'kay/o' ? 'KAY/O' : a[0].toUpperCase() + a.slice(1));
const pct = (v: number) => `${Math.round(v * 100)}%`, sideName = (s: string) => (s === 'attack' ? 'attack' : 'defence');
/** Points to one line in usual.json, so a saved plan holds no match data. */
export const usualId = (team: string, map: string, p: UsualPerson) => [
  'usual',
  team,
  map,
  p.kind,
  p.side,
  p.player,
  p.agent
].join('|');
export const findUsual = (u: UsualData, id: string) => {
  const [, team, map] = id.split('|');
  return u[`${team}|${map}`]?.people.find((p) => usualId(team, map, p) === id);
};

/** How much of the lead over other teams was still there in the next match, from habit-check.json and usual-check.json:
 * (next - others) / (before - others). First fights barely come back, so they should not push out a better habit.
 * An ability habit that was missing from the last match keeps much less (172 of 1,223 cases in npm run check:habits). */
export const KEEPS = { ability: 0.76, gone: 0.48, op: 0.64, stand: 0.5, first: 0.26 };
/** What a habit is worth for the next match: how far it is above other teams, and how well its kind came back. */
export const worth = (h: { gap: number; kind?: UsualPerson['kind'] }, last?: LastMatch) => h.gap * KEEPS[h.kind
  ?? (last && !last.back ? 'gone' : 'ability')]
  // Another agent in their latest match here: the ability may not even be in the game.
  * (last?.now ? 0.3 : 1);

/** "often" only when it is at least half of the rounds. A lower number can still be far above other teams. */
export const howOften = (p: UsualPerson) => (p.n / p.rounds >= 0.5 ? 'often' : 'sometimes');

/** What their latest match says about the habit. A hidden count (1 to 4) is "less", never "not". */
export const lastNote = (p: Pick<UsualPerson, 'last'>) => (!p.last ? '' : p.last.n === 0 ? ', but not in their last match'
  : p.last.back ? '' : ', but less in their last match');

export function usualTitle(d: MapData, p: UsualPerson): string {
  const who = d.players[p.player] ?? p.player;
  return p.kind === 'first' ? `${who}: ${howOften(p)} takes the first fight on ${sideName(p.side)}` : p.kind === 'op'
    ? `${who}: ${howOften(p)} holds the Operator on ${sideName(p.side)}`
    : `${who}: ${howOften(p)} starts at ${p.what} on ${sideName(p.side)}`;
}

export function usualProof(p: UsualPerson): string {
  const what = {
    first: 'Got the first kill or was the first to die',
    op: 'Held it',
    stand: 'Was there after 10 seconds'
  }[p.kind], them = p.kind !== 'op' ? `Other teams' ${agentName(p.agent)} players` : 'Other teams\' players';
  return `${what} in ${p.n} of ${p.rounds} rounds (${pct(p.n
    / p.rounds)}) as ${agentName(p.agent)}, in ${p.games} of ${p.played} matches. ${them}: ${pct(p.usual)}.`;
}

/** A first answer to discuss, never a promise that it works. */
export function usualCard(d: MapData, team: string, map: string, p: UsualPerson): Card {
  const who = d.players[p.player] ?? p.player, detail = {
    first: `Do not meet ${who} alone at the start. Go in pairs, and agree who trades if the first of us falls.`,
    op: `Ask early where ${who} is. Agree which smoke or flash we use before we cross a long line of sight.`,
    stand: `Agree who checks ${p.what} first, and with which ability. Keep a second route ready, because they may move.`,
  }[p.kind];
  return { kind: 'stop', habit: usualId(team, map, p), title: usualTitle(d, p).slice(0, 80), detail };
}
