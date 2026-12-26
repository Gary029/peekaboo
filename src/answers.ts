// Rules and words for "What other teams did against it".
import type { Habit } from './cards.ts';
import { nice } from './cards.ts';
import type { MapInfo } from './data.ts';

type Count = { wins: number; rounds: number };
export type Answer = { kind: 'ability'; ability: string; place: number; with: Count; without: Count }
  | { kind: 'timing'; timing: 'before-15' | '15-30' | 'after-30'; with: Count; without: Count };
export type AnswerHabit = Pick<Habit, 'map' | 'side' | 'player' | 'ability' | 'place'> & {
  id?: string;
  team?: string;
  agent?: string;
  pooled: boolean;
  sampleSize: number;
  answers: Answer[]
};
export type AnswersData = { habits: AnswerHabit[] };
export type AnswersCheck = {
  tests: number;
  earlier: number | null;
  later: number | null;
  better: number | null;
  lower?: number;
  upper?: number;
  fullBuyRounds?: number
};

export function findAnswers(data: AnswersData | null, habit: Habit): AnswerHabit | undefined {
  return Array.isArray(data?.habits) ? data.habits.find((x) => x && x.map === habit.map && x.side === habit.side
    && x.player === habit.player && x.ability === habit.ability && x.place === habit.place && (x.id === undefined
      || x.id === habit.id) && (x.team === undefined || x.team === habit.team) && (x.agent === undefined || x.agent
      === habit.agent)) : undefined;
}

const count = (v: Count) => v && Number.isInteger(v.wins) && Number.isInteger(v.rounds) && v.wins >= 0 && v.wins
  <= v.rounds && v.rounds >= 10;

export function eligibleAnswers(entry: AnswerHabit | undefined): Answer[] {
  if (!entry || !Number.isInteger(entry.sampleSize) || entry.sampleSize < 15
    || !Array.isArray(entry.answers)) return [];
  return entry.answers.filter((a) => a && count(a.with) && count(a.without) && a.with.rounds + a.without.rounds
    === entry.sampleSize
    && ((a.kind === 'ability' && typeof a.ability === 'string' && a.ability.length > 0 && Number.isInteger(a.place)
        && a.place >= 0)
      || (a.kind === 'timing' && ['before-15', '15-30', 'after-30'].includes(a.timing))))
    .sort((a, b) => b.with.rounds - a.with.rounds).slice(0, 3);
}

/** Won a bigger share with it than without it. That does not prove it helps, so it only decides what we offer. */
export const didBetter = (a: Answer) => a.with.wins / a.with.rounds > a.without.wins / a.without.rounds;

const timing = {
  'before-15': 'First kill before 15 s',
  '15-30': 'First kill from 15 to under 30 s',
  'after-30': 'First kill at 30 s or later'
};
const tryTiming = {
  'before-15': 'Talk about a first fight before fifteen seconds: do we want it?',
  '15-30': 'Talk about a first fight between fifteen and thirty seconds: do we want it?',
  'after-30': 'Talk about a first fight after thirty seconds: do we want it?'
};
const label = (maps: Record<string, MapInfo>, map: string, a: Answer) => a.kind === 'timing'
  ? timing[a.timing]
  : `${nice(a.ability)} from ${maps[map]?.places[a.place]?.name ?? 'an unknown place'}`;

export function answerText(maps: Record<string, MapInfo>, map: string, a: Answer): string {
  return `${label(
    maps,
    map,
    a
  )}: won ${a.with.wins} of ${a.with.rounds}. Without it: ${a.without.wins} of ${a.without.rounds}.`;
}

export function briefAnswer(maps: Record<string, MapInfo>, map: string, a: Answer): string {
  return `${label(maps, map, a)}: won ${a.with.wins}/${a.with.rounds}, ${a.without.wins}/${a.without.rounds} without.`;
}

export function answerToTry(maps: Record<string, MapInfo>, map: string, a: Answer): string {
  return a.kind === 'timing' ? tryTiming[a.timing] : `Talk about ${label(maps, map, a)}: do we want it?`;
}

/** One plain note for the whole plan: what the later-match check found. */
export function checkText(check: AnswersCheck | null): string {
  const prefix = 'What other teams did is what happened, not a promise.';
  const known = check && Number.isInteger(check.tests) && check.tests >= 1 && [
    check.earlier,
    check.later,
    check.better
  ].every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1);
  if (!known) return `${prefix} Answers that looked best earlier may not do better later.`;
  const points = (v: number) => {
    const p = Math.round(Math.abs(v) * 100);
    return `${p} ${p === 1 ? 'point' : 'points'} ${v < 0 ? 'less' : 'more'}`;
  };
  return `${prefix} We checked ${check.tests} answers that looked best in earlier matches: they won ${points(check.earlier!)} often then, and ${points(
    check.later!)} often in later matches.`;
}
