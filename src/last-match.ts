// How a habit went in the player's latest match on that map. Shared by the exporters and the screens.
import { HIDE } from './bots.ts';

/** `n` is null when it was 1 to 4: a small number in one match can point to a single round. `back`: closer to the
 * player's usual share than to other teams' share. */
export type LastMatch = { date: string; n: number | null; rounds: number; back: boolean };
export const MIN_LAST = 5;

export const hideFew = (n: number) => (n > 0 && n < HIDE ? null : n);
export const few = (n: number | null) => (n === null ? `1 to ${HIDE - 1}` : `${n}`);

export const lastMatch = (date: string, n: number, rounds: number, share: number, usual: number): LastMatch => ({
  date: date.slice(0, 10),
  n: hideFew(n),
  rounds,
  back: n / rounds > (share + usual) / 2
});

export const lastLine = (l: LastMatch) => `Last match (${new Date(`${l.date}T12:00Z`).toLocaleDateString(
  'en-GB',
  { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }
)}): ${few(l.n)} of ${l.rounds} rounds.${l.back ? '' : ' They may have stopped doing it.'}`;
