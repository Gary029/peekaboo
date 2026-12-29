// Training for our own players: what the match plan says, and what a player can say to Boo between two tries.
import { slang } from './slang.ts';
import type { FoeWays } from '../pipeline/ways-types.ts';
import type { WayIn } from './way-in.ts';
import type { Spot } from './spots.ts';
import type { LiveData } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { ASK_NAME } from './boo-answers.ts';
import { countAt, planAsk } from './boo-plan.ts';
import { hearBoo } from './boo-hear.ts';
import { abilityKind } from './ability-kinds.ts';
import { nice, type Card } from './cards.ts';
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
  /** What they do later in a round, for each call, when we counted such a habit. */ later?: string[];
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
  /** What they buy after a lost round, in one or two sentences. */ money?: string | null;
  /** What was told about the round that they watch now. */ board?: { side: 'attack' | 'defend'; stand: Record<string, number> }
};
export type Ask = { kind: 'good' | 'bad' | 'undo' | 'job' | 'score' | 'none'; near?: string[] } | { kind: 'answer'; say: string };
/** "Who's" is "who is", also when the microphone leaves out the mark. */
const full = (s: string) => mended(s).replace(/\b(who|what|where|when|how)[’']?s\b/g, '$1 is').replace(/[’']re\b/g, ' are')
  .replace(/[’']ve\b/g, ' have').replace(/[’']m\b/g, ' am');
const plain = (s: string) => ` ${full(s).replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(
  /\s+/g,
  ' '
).trim()} `;

/** The place that one of us watches alone in a call while the others go, or null. */
export const stays = (o: Orders, player: string, call: number): string | null => {
  const m = o.calls[call]?.detail.match(/(\S+) watches (.+?) while the others go/), j = o.jobs.find((x) => x.player === player);
  return m && j?.name === m[1] ? m[2] : null;
};
/** The words beside "our way in" for one player. They come from the job, so the two never tell a different thing. */
export function wayWords(o: Orders, player: string, call: number): string {
  const me = o.jobs.find((j) => j.player === player), lead = o.jobs.find((j) => j.first.includes(call)), first = `${lead?.name ?? 'The first one'} goes in first.`;
  if (!me || me === lead) return 'You go in first.';
  const parts = me.text.split('\n')[0].split(/(?=Call \d)/), at = parts.findIndex((x) => new RegExp(`\\bcall ${call + 1}\\b`, 'i').test(x)), said = /: (?:the same|follow )/.test(parts[at] ?? '') ? parts.slice(0, at + 1).join(' ') : parts[at] ?? '';
  if (/watch our back|look back/.test(said)) return `${first} You come last and watch our back.`;
  if (lead && said.includes(`Trade ${lead.name}.`)) return `${first} Go in right behind, and trade.`;
  return /\bsmoke |\buse .+ before /.test(said) ? `${first} You help from behind, then follow.` : `${first} Stay close behind.`;
}
/** What they often put at the place that this player watches, so it is no surprise. */
export function waitsThere(d: MapData, live: LiveData, o: Orders, at: string): string {
  const m = (live.moves[`${o.team}|${o.map}|defend`] ?? []).filter((x) => d.maps[o.map].places[x.place].name === at && abilityKind(x.ability) === 'trap' && x.n / x.rounds >= 0.4).sort((a, b) => b.n - a.n)[0];
  return m ? `Look for ${d.players[m.player] ?? m.player}'s ${nice(m.ability)} there first: ${m.n} of ${m.rounds} rounds.` : '';
}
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
  || (/^Nothing new/.test(x) && /^\W*do they\b/i.test(said) && !/\b(?:next|now)\b/i.test(said))
  || (/^You said "no"/.test(x) && /\b(?:do|should) (?:i|we)\b|^\W*(?:and |so |but )?what (?:if|when)\b/i.test(said) && !/\b(?:next|now)\b/i.test(said))
  || (/^They (?:attack|defend)$/.test(x) && /\b(?:do|does|did|who|which|how)\b/i.test(said) && !/\b(?:next|now|going|this round)\b/i.test(said)));

/** A question for the match plan while watching: about us, our calls, or what they usually do. What we see now ("three at A, where next?") stays a report. */
export function aboutPlan(o: Orders, said: string, heard: string[]): boolean {
  if (o.board?.side === 'defend' && countAt(slang(plain(said)))) return true;
  const t = plain(said), asks = said.includes('?') || /^ (?:so |and |but |ok |hey |boo |if [a-z ]+ |i am \w+ )*(?:who|what|wat|where|why|how|which|do|does|should|can|am|is|are|tell me|explain|my (?:job|role|part|task)|call [1-3])\b|\b(?:what|who|where|how|when) (?:do|does|should|is|are|will|am|can|if)\b/.test(t),
    // "Why C Site and not A Site" and "what if C Site is full" are about our calls, also without "we".
    ours = /\b(?:i|my|me|we|our|us|call|plan|coach)\b|^ (?:so |but |and )*(?:why (?:not )?[abc]\b|what if [abc](?: site)? (?:is|gets|looks) (?:full|stacked|closed)\b|(?:how many|what|which) (?:smokes?|flash\w*|util\w*) (?:do |for |on |to )|(?:save|use|keep) (?:the )?(?:util\w*|smokes?|flash\w*)\b.* or )/.test(t) || o.jobs.some((j) => t.includes(` ${j.name.toLowerCase()} `)), usual = /\b(?:how often|how many times|usually|normally|mostly|always|most)\b/.test(t);
  // Who goes first, where to flash, when at the latest: the plan says it, also when a site or a lost player is in the sentence.
  const kind = planAsk(t);
  if (kind && kind !== 'rush_place') return true;
  // Advice for the moment that they watch.
  if (/^ (?:so |and |ok )*(?:what|where) (?:should|do|can) we (?:do|go|expect)(?: here| there)? $|\b(?:should|do|can) we rotate\b|^ (?:so |and |ok )*(?:what now|now what|what next|and now|whats? the play)(?: boo)? $/.test(t)) return false;
  // "Next" and "now" are about this round, and so is a place or a number that somebody sees: only "if" and "when" make it a question about the plan.
  if (!asks || !(ours || usual) || /\b(?:next|now|likely|this round|seconds? (?:in|left))\b/.test(t.replace(/\bnext (?:to|match|game)\b|\b(?:buy|save|force)\b.*\bthis round\b/g, '').replace(/^( call [1-3] .*| if .*)\bnow\b/, '$1'))) return false;
  const seen = heard.filter((x) => !/^(?:Asking about|They (?:attack|defend)$|I count only|I need a place|You said "no"|An Operator alone|Nothing new|I did not hear the place)/.test(x));
  return !seen.length || usual || /\b(?:if|when|once|after)\b/.test(t) || (seen.every((x) => /^(?:No number|\d of them near|\d abilit|.* is not near one site)/.test(x)) && /\b(?:my|call|plan|why|how many)\b/.test(t));
}
/** The answer from the plan while watching. The job needs a name: the chosen one, or the one in the sentence. Null when the plan has none. */
export function planAnswer(d: MapData, live: LiveData, o: Orders, said: string, me = '', spike: SpikeData | null = null): Ask | null {
  const t = plain(said), a = hearPlayer(d, live, o, said, me, spike), who = o.jobs.find((j) => t.includes(` ${j.name.toLowerCase()} `))?.player ?? me;
  if (a.kind === 'job') return { kind: 'answer', say: jobText(o, who).replace('\n', ' ') || ASK_NAME };
  return a.kind === 'answer' || (a.kind === 'none' && a.near?.length) ? a : null;
}

export const DID_YOU_MEAN = 'I am not sure what you mean. Is it one of these?';
/** What Boo does with a sentence: an answer, the result of a try, or up to two questions it can answer. */
export const hearPlayer = (d: MapData, live: LiveData, o: Orders, said: string, me = '', spike: SpikeData | null = null): Ask => hearBoo({ d, live, o, spike, me }, said);

/** True when the microphone probably heard Boo: nearly all words are in what Boo just said. */
export function isEcho(said: string, boo: string): boolean {
  const w = plain(said).trim().split(' '),
    b = new Set(plain(`${boo} ${spoken(boo).join(' ')}`).trim().split(' ')); // the voice uses shorter words than the page
  return w.length >= 4 && w.filter((x) => b.has(x)).length / w.length >= 0.8;
}
