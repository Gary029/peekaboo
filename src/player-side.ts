// Training for our own players: what the match plan says, and what a player can say to Boo between two tries.
import type { FoeWays } from '../pipeline/ways-types.ts';
import type { WayIn } from './way-in.ts';
import type { Spot } from './spots.ts';
import type { LiveData } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { hearBoo } from './boo-hear.ts';
import type { Card } from './cards.ts';
import type { MapData, UsualLine, UsualPerson } from './data.ts';
import { mended } from './listen.ts';
import { type Cover, EXPECT, PLAIN, splitDo, weAttack, type Job } from './match-plan.ts';
import { spoken } from './spoken.ts';

/** What Eka's match plan says right now, with the coach's own words. */
export type Orders = {
  team: string;
  map: string;
  calls: Card[];
  jobs: Job[];
  /** Exact spots the coach chose for our abilities. */ spots?: Spot[];
  /** The way into the site, for each attack call that has one. */ ways?: WayIn[];
  /** What we counted of theirs on each of those ways. */ onWays?: string[];
  /** The danger on each of those ways, when there is one. */ careful?: string[];
  /** Who smokes or flashes which place first, for each call. */ covers?: Cover[][];
  /** Which way they come, and where they stand early. */ foeWays?: FoeWays | null;
  /** The counts behind each call. */ proofs?: string[];
  /** What their players do more often than others: first fights, the Operator, where they start. */ people?: UsualPerson[];
  /** The sites they planted at. */ sites?: UsualLine[];
  /** What they do in and after pistol rounds. */ pistol?: string[];
  /** How often they won the pistol round. */ pistolWins?: string;
  /** What saving and buying did for all teams after a lost pistol. */ lostPistol?: string;
  /** Their player with the best kills and deaths, in one or two sentences. */ star?: string;
  /** Our last match here, when we lost it, and which of their habits came back. */ lossSay?: string;
  /** What they buy after a lost round, in one or two sentences. */ money?: string | null
};
export type Ask = { kind: 'good' | 'bad' | 'undo' | 'job' | 'score' | 'none'; near?: string[] } | { kind: 'answer'; say: string };
/** "Who's" is "who is", also when the microphone leaves out the mark. */
const full = (s: string) => mended(s).replace(/\b(who|what|where|when|how)[’']?s\b/g, '$1 is').replace(/[’']re\b/g, ' are')
  .replace(/[’']ve\b/g, ' have').replace(/[’']m\b/g, ' am');
const plain = (s: string) => ` ${full(s).replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(
  /\s+/g,
  ' '
).trim()} `;

export const jobText = (o: Orders, player: string) => o.jobs.find((j) => j.player === player)?.text ?? '';
export const callText = (o: Orders, i: number) => {
  const c = o.calls[i];
  if (!c?.title.trim()) return `There is no call ${i + 1} in the match plan.`;
  const [we, no] = splitDo(c.detail);
  const way = o.ways?.find((w) => w.call === i), out = `${way ? ` Way in: ${way.names.join(', then ')}.` : ''}${no ? ` If it does not come, ${no}` : ''}`;
  if (c.habit.startsWith(PLAIN)) return `Call ${i + 1}. ${we}${out}`;
  if (weAttack(c.title)) return `Call ${i + 1}. ${we} Watch for ${c.title.replace(' (they defend)', '')}.${out}`;
  return `Call ${i + 1}. ${we.includes(EXPECT) ? 'We expect' : 'If we see'} ${c.title}: ${we.replace(`${EXPECT}. `, '')}${out}`;
};
/** The result of a try, for the copying side and for our players. */
export const heardResult = (said: string): 'good' | 'bad' | null => {
  const t = plain(said);
  if (/^ (?:so |and |but )?(?:did|do|does|have|has) (?:we|they|i|you|it)\b/.test(t)) return null; // a question without its mark
  return /\b(didnt|did not|doesnt|not|never) (really )?(work|do|did|get)|\bfailed\b|\bmissed\b|\bno good\b|^ no $/.test(
    t) ? 'bad' : /\b(it |that )?worked\b|\bi did (it|my job)\b|^ (yes|done|good) $/.test(t) ? 'good' : null;
};

/** A question about their past rounds, such as "where do they attack most?", and not about this round. `heard`: what the round heard in it. */
export const aboutPast = (said: string, heard: string[]) => heard.every((x) => /^(I count only their abilities|I need a place)/.test(x)
  || (/^You said "no"/.test(x) && /\b(?:do|should) (?:i|we)\b|^\W*(?:and |so |but )?what (?:if|when)\b/i.test(said) && !/\b(?:next|now)\b/i.test(said))
  || (/^They (?:attack|defend)$/.test(x) && /\b(?:do|does|did|who|which|how)\b/i.test(said) && !/\b(?:next|now|going|this round)\b/i.test(said)));

export const DID_YOU_MEAN = 'I am not sure what you mean. Is it one of these?';
/** What Boo does with a sentence: an answer, the result of a try, or up to two questions it can answer. */
export const hearPlayer = (d: MapData, live: LiveData, o: Orders, said: string, me = '', spike: SpikeData | null = null): Ask => hearBoo({ d, live, o, spike, me }, said);

/** True when the microphone probably heard Boo: nearly all words are in what Boo just said. */
export function isEcho(said: string, boo: string): boolean {
  const w = plain(said).trim().split(' '),
    b = new Set(plain(`${boo} ${spoken(boo).join(' ')}`).trim().split(' ')); // the voice uses shorter words than the page
  return w.length >= 4 && w.filter((x) => b.has(x)).length / w.length >= 0.8;
}
