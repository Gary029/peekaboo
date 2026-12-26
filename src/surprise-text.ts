// Words for Boo's unusual times and guns.
import type { SurprisesData } from '../pipeline/surprise-types.ts';

export const surprisePercent = (chance: number) => chance > 0 && chance < 0.01 ? 'under 1%' : `${Math.round(chance
  * 100)}%`;
export const surpriseChoice = (what: string) => what === 'before start' ? 'before the round starts' : what === 'later'
  ? 'after 60 s'
  : what.replace(/(\d)-(\d)/g, '$1–$2');

export function surpriseEvidence(data: SurprisesData, team: string, map: string, id: string): string | null {
  const r = data.lists[`${team}|${map}`]?.find((x) => x.id === id);
  return r ? `Seen against ${r.foe}, round ${r.round}. Other matches: ${r.own.n} of ${r.own.total}.` : null;
}
