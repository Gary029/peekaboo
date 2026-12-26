// Turns playstyle numbers into a short label and one thing to do about it. Limits and what came back later: npm run check:styles.
import type { Style } from '../pipeline/styles.ts';

export type StyleFile = { players: Record<string, Style[]>; teams: Record<string, Style[]> };
export type StyleCheck = Record<'players' | 'teams', {
  labels: number;
  sameSide: number;
  sameLabel: number;
  anyone: number
}>;
/** `at`: the smallest gap that gives the label. Few rounds are already pulled towards zero. Names say what was counted, not why. */
export type Label = { metric: Style['metric']; sign: 1 | -1; at: number; name: string; fact: string; answer: string };
export const LABEL_ROUNDS = 60, LABEL_GAMES = 4;
export const PLAYER_LABELS: Label[] = [
  {
    metric: 'op',
    sign: 1,
    at: 0.1,
    name: 'Operator player',
    fact: 'Had the Operator in',
    answer: 'Find out where they are before you cross a long view.'
  },
  {
    metric: 'first',
    sign: 1,
    at: 0.05,
    name: 'First fighter',
    fact: 'Got the first kill or died first in',
    answer: 'Meet them with two players, never alone.'
  },
  {
    metric: 'first',
    sign: -1,
    at: 0.05,
    name: 'Late fighter',
    fact: 'Got the first kill or died first in',
    answer: 'Keep count of who you have not seen. It is often them.'
  },
  {
    metric: 'uses',
    sign: 1,
    at: 0.15,
    name: 'Many abilities',
    fact: 'Used',
    answer: 'Let their abilities run out before you go in.'
  },
  {
    metric: 'uses',
    sign: -1,
    at: 0.15,
    name: 'Few abilities',
    fact: 'Used',
    answer: 'Their abilities will not always warn you. Use yours to find them.'
  },
];
export const TEAM_LABELS: Label[] = [
  {
    metric: 'op',
    sign: 1,
    at: 0.07,
    name: 'Operator team',
    fact: 'Had an Operator in',
    answer: 'Plan how to cross long views, and bring smokes for them.'
  },
  {
    metric: 'setup',
    sign: 1,
    at: 0.1,
    name: 'Early abilities',
    fact: 'By 15 seconds, each player had used',
    answer: 'Let the first abilities run out, then go.'
  },
  {
    metric: 'setup',
    sign: -1,
    at: 0.1,
    name: 'Quiet start',
    fact: 'By 15 seconds, each player had used',
    answer: 'A quiet start is normal for them, so do not read it as a sign.'
  },
];
const ready = (s: Style) => s.rounds >= LABEL_ROUNDS && s.games >= LABEL_GAMES;

/** At most `most` labels, the clearest first. Null when there are too few rounds to say. */
export function labelsOf(list: Style[] | undefined, labels: Label[], most = 2): {
  label: Label;
  style: Style
}[] | null {
  if (!labels.every((l) => list?.some((s) => s.metric === l.metric && ready(s)))) return null;
  const found = labels.flatMap((label) => list!.filter((s) => s.metric === label.metric && s.gap * label.sign
    >= label.at).map((style) => ({ label, style })))
    .sort((a, b) => Math.abs(b.style.gap) / b.label.at - Math.abs(a.style.gap) / a.label.at);
  return found.slice(0, most);
}

const pct = (v: number) => `${Math.round(100 * v)}%`, many = (n: number) => n.toLocaleString('en-GB');

export function factOf({ label, style: s }: { label: Label; style: Style }): string {
  const count = s.metric === 'uses' || s.metric === 'setup',
    from = `From ${many(s.rounds)} rounds in ${s.games} matches, next to ${many(s.base)} rounds by others.`;
  return count
    ? `${label.fact} ${s.mean.toFixed(1)} different abilities a round, others ${s.others.toFixed(1)}. ${from}`
    : `${label.fact} ${pct(s.mean)} of rounds, others ${pct(s.others)}. ${from}`;
}
