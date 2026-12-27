// How a habit went in the player's latest match on that map. Shared by the exporters and the screens.
import { HIDE } from './bots.ts';

/** `n` is null when it was 1 to 4: a small number in one match can point to a single round. `back`: closer to the
 * player's usual share than to other teams' share. */
export type LastMatch = { date: string; n: number | null; rounds: number; back: boolean;
  /** Set when the player had another agent in the team's latest match on this map. */ now?: { agent: string; date: string } };
export const MIN_LAST = 5;

export const hideFew = (n: number) => (n > 0 && n < HIDE ? null : n);
export const few = (n: number | null) => (n === null ? `1 to ${HIDE - 1}` : `${n}`);

export const lastMatch = (date: string, n: number, rounds: number, share: number, usual: number): LastMatch => ({
  date: date.slice(0, 10),
  n: hideFew(n),
  rounds,
  back: n / rounds > (share + usual) / 2
});

export const changedAgent = (now: NonNullable<LastMatch['now']>) => `But in their latest match here they played ${now.agent[0].toUpperCase()}${now.agent.slice(1)}, so this may not come. Check who they pick first.`;
export const lastLine = (l: LastMatch) => `Last match (${new Date(`${l.date}T12:00Z`).toLocaleDateString(
  'en-GB',
  { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }
)}): ${few(l.n)} of ${l.rounds} rounds.${l.back ? '' : ' They may have stopped doing it.'}${l.now ? ` ${changedAgent(l.now)}` : ''}`;

/** In a list of matches: null was 1 to 4, and FEW_MORE was at least 5 but would give a hidden number away. */
export const FEW_MORE = -1;
export type Count = number | null;
/** Habit id → its count, and every match of the player there, newest first. */
export type HabitMatches = Record<string, {
  n: number;
  rounds: number;
  matches: [date: string, against: string, n: Count, rounds: number][]
}>;

/** Hidden numbers can sometimes be worked out from the total: one alone, or several that must all be 1 or all be 4. Then the
 * smallest other number is hidden too.
 * The first one is the last match, which the app already shows, so it is taken only when nothing else is left. */
export function hideInList(ns: number[]): Count[] {
  const out: Count[] = ns.map(hideFew);
  const small = ns.filter((n) => n > 0 && n < HIDE), sum = small.reduce((a, b) => a + b, 0);
  if (!small.length || (small.length > 1 && sum !== small.length && sum !== small.length * (HIDE - 1))) return out;
  const rest = ns.map((n, i) => ({ n, i })).filter((x) => x.n >= HIDE), pick = rest.filter((x) => x.i > 0).sort((a, b) => a.n - b.n)[0]
    ?? rest[0];
  if (pick) out[pick.i] = FEW_MORE;
  return out;
}
export const matchWords = (n: Count) => (n === FEW_MORE ? `${HIDE} or more` : few(n));

/** The clock in a recording counts down from 1:40. A play before the round starts has no such time. */
export function roundClock(second: number, plant?: number | null): string {
  if (second < 0) return 'before the round';
  if (plant != null && second > plant) return `${Math.round(second - plant)} s after the plant`;
  const left = Math.max(0, 100 - Math.round(second));
  return second > 100 ? `${Math.round(second)} s into the round` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}
