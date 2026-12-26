// Training for our own players: what a player can ask Boo between two tries. Simple rules in this browser, like the ones for the coach.
import type { LiveData } from '../pipeline/live.ts';
import { nice, type Card } from './cards.ts';
import type { MapData } from './data.ts';
import { hear } from './listen.ts';
import { fresh, moveText } from './live-logic.ts';
import { splitDo, type Job } from './match-plan.ts';
import { spoken } from './spoken.ts';

/** What Eka's match plan says right now, with the coach's own words. */
export type Orders = {
  team: string;
  map: string;
  calls: Card[];
  jobs: Job[];
  /** The counts behind each call. */ proofs?: string[]
};
export type Ask = { kind: 'good' | 'bad' | 'undo' | 'job' | 'score' | 'none' } | { kind: 'answer'; say: string };
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, to: 2, too: 2 };
const plain = (s: string) => ` ${s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(
  /\s+/g,
  ' '
).trim()} `;
const flat = (s: string) => plain(s).replaceAll(' ', '');

export const jobText = (o: Orders, player: string) => o.jobs.find((j) => j.player === player)?.text ?? '';
export const callText = (o: Orders, i: number) => {
  const c = o.calls[i];
  if (!c?.title.trim()) return `There is no call ${i + 1} in the match plan.`;
  const [we, no] = splitDo(c.detail);
  return `Call ${i + 1}. If we see ${c.title}: ${we}${no ? ` If it does not come, ${no}` : ''}`;
};
/** The result of a try, for the copying side and for our players. */
export const heardResult = (said: string): 'good' | 'bad' | null => {
  const t = plain(said);
  return /\b(didnt|did not|doesnt|not|never) (really )?(work|do|did|get)|\bfailed\b|\bmissed\b|\bno good\b|^ no $/.test(
    t) ? 'bad' : /\b(it |that )?worked\b|\bi did (it|my job)\b|^ (yes|done|good) $/.test(t) ? 'good' : null;
};

export function hearPlayer(d: MapData, live: LiveData, o: Orders, said: string): Ask {
  const t = plain(said);
  if (!t.trim()) return { kind: 'none' };
  const call = t.match(/\bcall (?:number )?(one|two|three|to|too|[1-3])\b/);
  if (call) return { kind: 'answer', say: callText(o, (NUM[call[1]] ?? Number(call[1])) - 1) };
  const r = heardResult(said);
  if (r) return { kind: r };
  if (/\bundo\b|\btake (that|it) back\b/.test(t)) return { kind: 'undo' };
  if (/\bmy job\b|\bwhat (do|should) i do $|\bremind me\b|\b(next|new) (try|round)\b|\bagain\b|\bready\b/.test(t)) return { kind: 'job' };
  if (/\bhow (am|are|many)\b|\bscore\b/.test(t)) return { kind: 'score' };
  // "What if I see the Alarmbot?": first a call about it, then where they use it.
  const moves = (['defend', 'attack'] as const).flatMap((side) => (live.moves[`${o.team}|${o.map}|${side}`]
    ?? []).map((m) => ({ m, side }))), words = flat(said);
  const list = (l: typeof moves) => [...l].sort((a, b) => b.m.n / b.m.rounds - a.m.n / a.m.rounds).slice(0, 2).map(({
    m,
    side
  }) => `${moveText(d, o.map, m)} when they ${side}, ${m.n} of ${m.rounds} rounds`).join(', and ');
  const thing = [...new Set(moves.map((x) => x.m.ability))].filter((a) => words.includes(flat(nice(a)))).sort((
    a,
    b
  ) => b.length - a.length)[0];
  if (thing) {
    const i = o.calls.findIndex((c) => flat(c.title).includes(flat(nice(thing))));
    return {
      kind: 'answer',
      say: i >= 0 ? callText(o, i) : `Expect ${list(moves.filter((x) => x.m.ability
        === thing))}. The plan has no call for it, so ask your coach.`
    };
  }
  const { place, site } = hear(d, o.map, fresh('defend'), said).now;
  if (place !== null || site) {
    const name = (i: number) => d.maps[o.map].places[i].name,
      there = moves.filter((x) => (place !== null ? x.m.place === place : name(x.m.place).startsWith(`${site} `))),
      at = place !== null ? name(place) : site;
    return {
      kind: 'answer',
      say: there.length ? `At ${at}, expect ${list(there)}.` : `I know no habit of theirs at ${at}.`
    };
  }
  return { kind: 'none' };
}

/** True when the microphone probably heard Boo: nearly all words are in what Boo just said. */
export function isEcho(said: string, boo: string): boolean {
  const w = plain(said).trim().split(' '),
    b = new Set(plain(`${boo} ${spoken(boo).join(' ')}`).trim().split(' ')); // the voice uses shorter words than the page
  return w.length >= 4 && w.filter((x) => b.has(x)).length / w.length >= 0.8;
}
