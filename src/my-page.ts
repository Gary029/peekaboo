// One page for one of our players: my job, who to watch, what others can read about me, and one thing to practise.
import { findHabits, nice, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualData, type UsualPerson } from './data.ts';
import type { LiveData } from '../pipeline/live.ts';
import { moveText } from './live-logic.ts';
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
const NEAR = 20, OFTEN = 0.3, ALWAYS = 0.9; // fewer rounds, or a rarer ability, is not worth watching for. What always comes is no sign

export function myPage(d: MapData, usual: UsualData, o: Orders, player: string, live?: LiveData | null): MyPage | null {
  const job = o.jobs.find((j) => j.player === player);
  if (!job) return null;
  // The call they lead or back up. A coach can empty a call, so take the first one that is still there.
  const n = job.call !== null && o.calls[job.call]?.title.trim() ? job.call : o.calls.findIndex((c) => c.title.trim()),
    c = o.calls[n];
  // Somebody else leads that call: then what comes most to the site they hold is more useful for them.
  const leads = c && splitDo(c.detail)[0].startsWith(`${job.name} `), letter = job.post?.[0],
    near = leads || !letter ? undefined : [...live?.moves[`${o.team}|${o.map}|attack`] ?? []].filter((m) => m.rounds >= NEAR && m.n / m.rounds >= OFTEN
      && d.maps[o.map].places[m.place].name.startsWith(`${letter} `)).sort((a, b) => Number(a.n / a.rounds >= ALWAYS) - Number(b.n / b.rounds >= ALWAYS) || b.n / b.rounds - a.n / a.rounds)[0];
  const watch: Watch | null = near ? {
    call: 0,
    title: `${moveText(d, o.map, near)} (they attack)`,
    we: near.n / near.rounds >= ALWAYS ? `This comes near your site, ${job.post}, in nearly every round, so it does not tell you where they go. Expect it, and wait for a second sign.`
      : `This comes near your site, ${job.post}. Say it when you see it, and hold. One ability does not mean that they all come.`,
    ifNot: '',
    proof: `${near.n} of ${near.rounds} of their attacking rounds with this agent.`,
    habit: findHabits(d, o.team, o.map).find((h) => h.side === 'attack' && h.player === near.player && h.ability === near.ability && h.place === near.place) ?? null
  } : c ? {
    call: n + 1,
    title: c.title,
    we: splitDo(c.detail)[0],
    ifNot: splitDo(c.detail)[1],
    proof: o.proofs?.[n] ?? '',
    habit: findHabits(d, o.team, o.map).find((h) => h.id === c.habit) ?? null
  } : null;
  const tells = findHabits(d, CLOUD9_GC, o.map).filter((h) => h.player === player).sort((a, b) => b.gap
    - a.gap).slice(0, TELLS);
  const person = usual[`${CLOUD9_GC}|${o.map}`]?.people.find((p) => p.player === player) ?? null;
  return { job, watch, tells, person, practise: practise(d, o, player, job.post, watch) };
}

/** The clearest thing others can read about this player, else the job itself. */
export function practise(d: MapData, o: Orders, player: string, post: string | null, watch: { call: number | null } | null = null): MyPage['practise'] {
  const t = findHabits(d, CLOUD9_GC, o.map).filter((h) => h.player === player).sort((a, b) => b.gap - a.gap)[0];
  if (t) return {
    what: `Find a second place for your ${nice(t.ability)}. Now it comes from ${d.maps[o.map].places[t.place].name} in ${Math.round(
      100 * t.n / t.rounds)}% of rounds on ${t.side === 'attack' ? 'attack' : 'defence'}.`,
    done: 'Done when: you used the new place in 3 practice rounds, and your team knows it.'
  };
  return watch || o.calls.some((c) => c.title.trim()) ? {
    what: `Ask Boo "they rush ${post?.[0] ?? 'A'}" ${watch?.call ? `and "call ${watch.call}"` : 'and "who trades me"'}, then play both in a custom game.`,
    done: 'Done when: you did your job in 7 of 10 tries.'
  } : {
    what: 'Play your normal game, and say early what you see.',
    done: 'Done when: your team heard you in every round.'
  };
}
