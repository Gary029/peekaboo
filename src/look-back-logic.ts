// Shared by the look-back screen and its exporter: the stored shape and the plain word for each row.

/** Below this many rounds in the match, a habit is "not tested". */
export const MIN_AFTER = 5;

import type { LastMatch } from './last-match.ts';

export type Uses = { uses: number; rounds: number };
/** One habit Peekaboo would have listed before the match. `others` is the share for other teams then, out of `othersRounds`
 * rounds with that agent on that side (kept so the screen can show the sample size); `after` is null when
 * the player did not play that agent on that side in the match.
 * In the file, `uses` in the match is null when it was 1 to 4, so `word` holds the result. */
export type LookBackHabit = {
  side: string; player: string; agent: string; ability: string; place: string;
  before: Uses & { matches: number; seen: number }; others: number; othersRounds: number;
  after: { uses: number | null; rounds: number } | null; word: Verdict;
};
/** The opponent's latest match on one map. Only its date and the team's name are kept. */
export type LookBackEntry = { date: string; opponent: string; habits: LookBackHabit[] };
/** `last`: today's habits by id, with the player's latest match on that map. */
export type LookBackFile = {
  minAfter: number;
  entries: Record<string, LookBackEntry>;
  last: Record<string, LastMatch>
};

export type Verdict = 'Came back' | 'Did not' | 'Not tested';

/** "Came back" needs a share in the match that is closer to the player's own share before than to other teams' share.
 * Just beating other teams is not enough: 18 of 36 rounds falling to 2 of 8 is a miss. */
export function verdict(h: Pick<LookBackHabit, 'before' | 'others'> & { after: Uses | null }): Verdict {
  if (!h.after || h.after.rounds < MIN_AFTER) return 'Not tested';
  return h.after.uses / h.after.rounds > (h.before.uses / h.before.rounds + h.others) / 2 ? 'Came back' : 'Did not';
}
