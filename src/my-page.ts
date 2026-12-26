// One page for one of our players: my job, who to watch, what others can read about me, and one thing to practise.
import { findHabits, nice, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualData, type UsualPerson } from './data.ts';
import { splitDo, type Job } from './match-plan.ts';
import type { Orders } from './player-side.ts';

export type Watch = { call: number; title: string; we: string; ifNot: string; proof: string; habit: Habit | null };
export type MyPage = {
  job: Job;
  watch: Watch | null;
  tells: Habit[];
  person: UsualPerson | null;
  practise: { what: string; done: string }
};
/** More than two things to change is too many to remember. */
export const TELLS = 2;

export function myPage(d: MapData, usual: UsualData, o: Orders, player: string): MyPage | null {
  const job = o.jobs.find((j) => j.player === player);
  if (!job) return null;
  // The call they lead or back up. A coach can empty a call, so take the first one that is still there.
  const n = job.call !== null && o.calls[job.call]?.title.trim() ? job.call : o.calls.findIndex((c) => c.title.trim()),
    c = o.calls[n];
  const watch = c ? {
    call: n + 1,
    title: c.title,
    we: splitDo(c.detail)[0],
    ifNot: splitDo(c.detail)[1],
    proof: o.proofs?.[n] ?? '',
    habit: findHabits(d, o.team, o.map).find((h) => h.id === c.habit) ?? null
  } : null;
  const tells = findHabits(d, CLOUD9_GC, o.map).filter((h) => h.player === player).sort((a, b) => b.gap
    - a.gap).slice(0, TELLS);
  const person = usual[`${CLOUD9_GC}|${o.map}`]?.people.find((p) => p.player === player) ?? null, t = tells[0];
  const practise = t
    ? {
      what: `Find a second place for your ${nice(t.ability)}. Now it comes from ${d.maps[o.map].places[t.place].name} in ${Math.round(
        100 * t.n / t.rounds)}% of rounds on ${t.side === 'attack' ? 'attack' : 'defence'}.`,
      done: 'Done when: you used the new place in 3 practice rounds, and your team knows it.'
    }
    : watch ? {
        what: `Ask Boo "they rush ${job.post?.[0] ?? 'A'}" and "call ${watch.call}", then play both in a custom game.`,
        done: 'Done when: you did your job in 7 of 10 tries.'
      }
      : {
        what: 'Play your normal game, and say early what you see.',
        done: 'Done when: your team heard you in every round.'
      };
  return { job, watch, tells, person, practise };
}
