// Boo's ears and mouth together: which topic, how sure, and the answer. Two questions in one sentence get two answers.
import { answerTopic, BEST, BUY_OP, type Asked } from './boo-answers.ts';
import { NO_BUTTON, TOPICS, type Topic } from './boo-topics.ts';
import { planFirst } from './boo-plan.ts';
import { aboutOurs, jobOnly } from './boo-ours.ts';
import { gapFirst, notCounted, offSubject } from './boo-gap.ts';
import { factsOf, fits } from './boo-facts.ts';
import { listen, ownAbilities, type Heard } from './boo-words.ts';
import { ULTS } from './ability-use.ts';
import { groupsOf } from './word-groups.ts';
import { heardResult, type Ask } from './player-side.ts';
import { guess, hasModel, limits, type Guess } from './understand.ts';
import { nice } from './cards.ts';

const RESULT = new Set<Topic>(['worked', 'failed', 'undo']);
type From = Omit<Asked, 'h'>;
const FIXED = new Map(Object.entries(TOPICS).map(([k, q]) => [q.toLowerCase(), k as Topic]));
/** Words that join two questions. "And" counts only when a question word follows, so "Yunie and me" stays one. */
const JOIN = /[?!;]+\s+|,?\s+(?:and|also|plus|then)\s+(?=(?:who|what|where|when|how|which|do|does|should|can|am|is|are)\b)/i;

/** The model's guesses, weighed with what the question says about who, whose and what. The model never learned who asks, so it reads the sentence as nobody's. */
export function weigh(g: Guess[], h: Heard): Guess[] {
  const f = factsOf(h), l = g.map((x) => ({ ...x, p: x.p * fits(x.topic, f, h.side) })), sum = l.reduce((a, x) => a + x.p, 0);
  return l.map((x) => ({ ...x, p: x.p / sum })).sort((a, b) => b.p - a.p);
}
function one(from: From, said: string): { g: Guess[]; a: Asked } {
  const h = listen(from.d, from.o, said, from.me);
  return { g: weigh(guess(listen(from.d, from.o, said, '').marked), h), a: { ...from, h } };
}
/** Not sure of the topic, but the sentence names something: then the likeliest topic about that thing. */
const MINE: Topic[] = ['my_ability', 'my_smoke', 'which_first', 'tool_lost', 'help_late', 'my_move', 'we_planted', 'they_planted', 'read_me', 'what_is_it', 'who_trades_me', 'watch_for'],
  THEIRS: Topic[] = ['foe_ability', 'foe_does', 'against_ability', 'they_ult', 'what_is_it', 'agent_change', 'they_op', 'their_type', 'at_site'],
  MATE: Topic[] = ['mate_job', 'who_trades_me', 'who_do_i_trade', 'mate_dead', 'who_first', 'mate_alone', 'who_leads', 'who_helps_me', 'which_first', 'help_late', 'alone', 'job_attack', 'job_defence'];
function byName(a: Asked, g: Guess[]): Topic | null {
  const mine = a.o.jobs.find((j) => j.player === a.me), own = ownAbilities(a.d, mine), m = a.h.marked, ult = ULTS.find(([r]) => r.test(a.h.t))?.[2],
    of = ult ? (ult === mine?.agent ? MINE : THEIRS) : a.h.foe || /\bx(?:foe|theirs)\b/.test(m) ? THEIRS : a.h.things.some((x) => own.includes(x)) ? MINE : a.h.mate ? MATE : null;
  if (!of) return null;
  const x = g.find((y) => of.includes(y.topic));
  return x && x.p >= 0.05 ? x.topic : of[0];
}
const aboutUs = (a: Asked) => /\bx[a-z]{4,}\b/.test(a.h.marked) || a.h.t.trim().split(' ').some((w) => groupsOf.has(w));
/** The answer, after what it cannot say. */
function told(topic: Topic, a: Asked): Ask {
  const x = answerTopic(topic, a);
  return x.kind === 'answer' ? { ...x, say: offSubject(topic, a.h, x.say) || gapFirst(a.d, a.o, topic, a.h, x.say) } : x;
}
/** Questions about the plan that can be read from the words alone, so a guess can never turn them round. */
function plainly({ h, me, o }: Asked): Topic | null {
  const is = (r: RegExp) => r.test(h.t), their = is(/\b(?:they|them|their)\b/);
  if (h.things.length && !h.call && !is(/\b(?:i|my|we|our)\b/) && is(/\bhow long\b|\bwhen\b/) && is(/\b(?:back|again|ready|recharge\w*)\b/)) return 'what_is_it';
  if (me && h.things.length && is(/\bmy\b/) && is(/\b(?:getting|gets?|is|being) (?:always )?(?:read|predicted|known)\b|\bthey (?:can )?(?:read|know|predict)\b/)) return 'read_me';
  if (me && is(/^ (?:so |and )*whom? do i trade\b/)) return 'who_do_i_trade';
  if (me && is(/\bmy site\b/) && is(/\bthey\b/) && is(/\b(?:stack|rush|hit|push|come|flood|go)\w*\b/)) return 'they_rush';
  if (me && is(/\b(?:what|which) (?:util\w*|abilit\w*|tools?) (?:do|should|must) i (?:use|throw)\b|\bmy first (?:util\w*|abilit\w*)\b/)) return 'my_ability';
  if (is(/\bplant\w*\b.*\b(?:fast\w*|quick\w*)\b/) && is(/\bthey\b/)) return 'they_speed';
  if (is(/\bgive up on\b/) && is(/\bwhen\b/)) return 'call_failed';
  if (h.mate && h.call && is(/\bsmok/) && !is(/\b(?:who|i|my|me)\b/)) return 'mate_job';
  if (is(/^ [abc] or [abc](?: site)? (?:first|now)\b|^ [abc] or [abc] $/)) return 'our_site';
  // "Not B, A": only a site is left of it.
  if (h.site && is(/^ [abc](?: site)? $/)) return 'can_we_go';
  if (h.things.length && !is(/\b(?:my|our|we|i)\b/) && is(/\b(?:just )?(?:came|went|is) out\b/)) return 'against_ability';
  if (!is(/\b(?:call|option|plan) (?:two|2)\b/) && is(/\bwho\b.*\btwo\b/) && o.calls.some((c) => /Show two early/.test(c.detail))) return 'real_or_fake';
  if (h.call && is(/\b(?:if|when)\b.*\b(?:not|never|dont|doesnt|didnt|isnt|nothing)\b.*\b(?:come|comes|coming|happens?|there|shows?|appears?)\b/) && !is(/\b(?:we|i|you)\b.*\bnot\b/)) return 'not_come';
  if (h.call && is(/\b(?:switch|change|swap|move|go over)\b/) && is(/\bto (?:the |our )?(?:call|first|second|third|[123](?:st|nd|rd))\b/)) return 'call_failed';
  if (h.call && (me || is(/\bwe\b/)) && is(/\bwhat (?:do|should|am|will) i\b|\bmy (?:job|part|role|task)\b/) && !h.things.length && !h.mate && !h.foe
    && !is(/\b(?:if|when|after|fail\w*|instead|wrong|say|tell|buy)\b/)) return 'call_n';
  if (is(/\b(?:wrong|mistakes?|lost|lose|bad|badly)\b/) && is(/\b(?:did|went|was|were|made|make)\b/) && is(/\b(?:last (?:time|match|game)|against them|that (?:game|match))\b/) && !is(/\bround|\bpistol/)) return 'last_result';
  if (me && is(/\b(?:i am|am i) (?:the )?(?:first|entry)\b/) && !h.mate) return 'am_i_first';
  if (me && h.call && is(/\bflank\b|\bour back\b|\bstay back\b/)) return 'call_n';
  if (h.site && is(/^ (?:so |but |and )?why not (?:go |start |hit |attack )?(?:to |on |at )?[abc]\b/)) return 'can_we_go';
  if (h.agent && !h.things.length && is(/\b(?:against|beat|counter|stop) (?:their |the |an? )?\w+ $/)) return 'foe_does';
  if (h.site && !their && is(/\bwhy (?:do |are |is )?(?:we |it |the plan )?(?:go |going |start |starting |hit |hitting |attack |attacking )?(?:to |on |at )?[abc](?: site)?(?: first)? (?:and |but )?(?:not|over|before|instead)\b/)) return 'can_we_go';
  if (h.site && is(/\bwhy\b.*\b(?:not|never|arent)\b/) && is(/\bwe\b/) && is(/\b(?:go|going|hit|hitting|attack|attacking)\b/) && !their) return 'can_we_go';
  if (is(/\b(?:we|i) (?:have|got) (?:the )?spike\b/) && !is(/\bplant|\bretak/) && is(/\bsmok/) && me) return 'my_smoke';
  if (is(/\b(?:bans?|banning)\b/)) return 'not_counted';
  if (is(/\bwho (?:should|do|must) (?:i|we) (?:watch|look out|look)\b(?! our)/) && !is(/\bwhile\b|\btrad/)) return 'watch_for';
  if (h.call && is(/\b(?:is|do we have|have we|got) (?:there )?(?:a )?(?:call|third|second)\b/)) return 'call_n';
  // "Who has the Operator and where do they hold it", "who opps on their team".
  if (is(/\b(?:op|ops|opps|opping|awper|awps)\b/) && is(/\bwho\b|\bwhere\b/) && !is(/\b(?:i|we|us|our|my|deals?|handles?|beats?|stops?|kills?)\b/) && !h.things.length) return 'they_op';
  // "What is the plan on defence?" asks for the call, not for one player's job.
  if (h.side && is(/\b(?:plan|call)\b/) && is(/\bwhat\b/) && !h.call && !h.mate && !h.foe && !h.things.length && !is(/\b(?:i|my|me|if|when|after)\b/) && !their) return 'call_n';
  if (is(BUY_OP) && !their && !is(/\d/)) return 'against_op';
  if (o.star && is(BEST) && (!is(/\b(?:our|my|i|me)\b/) || is(/\bwatch out for\b|\blook out for\b|\bworry about\b/))) return 'not_counted';
  if (is(/\b(?:we|i)\b/) && !their && is(/\b(?:play|go|hit|attack|take|start)\b[a-z ]{0,10}\b[abc](?: site)? or [abc]\b/)) return 'our_site';
  if (is(/\bwhere (?:do|are|will|would) they (?:usually |mostly |normally |always |all )*(?:stand|standing|sit|sitting|hold|holding|play|playing|start|set up)\b/) && !h.things.length && !h.foe && !h.letter && !is(/\battack|\bpistol|\bplant|\bafter\b/)) return 'they_push';
  return null;
}
export function hearBoo(who: From, said: string): Ask {
  // "I'm sarie, what is my job": the sentence says who asks.
  const name = said.match(/\b(?:i'?m|i am|this is|i play|i'?m on|as)(?: playing| on)? (\w+)/i)?.[1].toLowerCase(), named = name ? who.o.jobs.find((j) => j.name.toLowerCase() === name) ?? who.o.jobs.find((j) => j.agent === name) : null,
    from = named ? { ...who, me: named.player } : who;
  const button = FIXED.get(said.trim().toLowerCase()), n = said.trim().split(/\s+/).length;
  // Our own buttons and the plain result of a try need no guess.
  if (button) {
    const a = { ...from, h: listen(from.d, from.o, said, from.me) }, planned = planFirst(a);
    return planned ? { kind: 'answer', say: planned } : answerTopic(button, a);
  }
  // Asking for the same again is always about the job.
  if (/^\W*(?:please )?(?:repeat(?: (?:that|it))?|say (?:it|that) again|once more|remind me)(?: please)?\W*$/i.test(said)) return { kind: 'job' };
  const r = n <= 6 && !/\?|\b(?:what|who|where|how|why|when|call|plan|they|if)\b/i.test(said) ? heardResult(said) : null;
  if (r) return { kind: r };
  const { sure, maybe } = limits(), whole = one(from, said);
  if (/\b(?:bets?|betting|bucks|gambl\w*|wager)\b/i.test(said)) return answerTopic('predict', whole.a);
  const ours = aboutOurs(whole.a);
  if (ours) return { kind: 'answer', say: ours };
  const none = notCounted(whole.a.h);
  if (none) return { kind: 'answer', say: none };
  // "I'm Breach": nobody of ours plays it in this plan, so no job fits.
  const agent = whole.a.h.agent, us = who.o.jobs.find((j) => j.player === who.me);
  if (name && agent && !named && name === nice(agent).toLowerCase()) return { kind: 'answer', say: us
    ? `The plan has you on ${nice(us.agent ?? '')}, not ${nice(agent)}. So I have no job for ${nice(agent)}. Ask your coach to change the plan.`
    : `Nobody of us plays ${nice(agent)} in this plan, so I have no job for it. Say your name, or choose it on My page.` };
  const planned = planFirst(whole.a);
  if (planned) return { kind: 'answer', say: planned };
  const topic = jobOnly(whole.a) ?? plainly(whole.a);
  if (topic) return answerTopic(topic, whole.a);
  // Two places and "safer": compare the two.
  if (whole.a.h.spots.length > 1 && /\b(?:safe\w*|empt\w*)\b/i.test(said)) return answerTopic('they_push', whole.a);
  // A long sentence or a question is never the result of a try.
  if (n > 7 || said.includes('?')) whole.g = whole.g.filter((x) => !RESULT.has(x.topic));
  // Nobody else can defuse: our spike is down.
  if (/\bthey(?:'re| are)? (?:defus|stick)\w*/i.test(said) && /\b(?:i|we|what|now)\b/i.test(said)) return answerTopic('we_planted', whole.a);
  const [best, next] = whole.g;
  // "Hey Boo": nothing is left after the small words.
  if (!whole.a.h.marked.trim() && /[a-z]/i.test(said)) return answerTopic('hello', whole.a);
  // The model did not load: the buttons still work.
  if (!best) return hasModel() || !said.trim() ? { kind: 'none' } : { kind: 'none', near: [TOPICS.job_all, TOPICS.who_trades_me] };
  const halves = said.split(JOIN).filter((x) => x.trim().split(/\s+/).length > 2);
  if (halves.length === 2) {
    const l = halves.map((x) => one(from, x));
    // "What does leelee do, and who covers her": the second half is about leelee too.
    if (!l[1].a.h.mate && /\b(?:her|him|she|he|they|them)\b/.test(l[1].a.h.t)) l[1].a.h.mate = l[0].a.h.mate;
    if (l.every((x) => x.g[0].p >= sure && !NO_BUTTON.has(x.g[0].topic)) && l[0].g[0].topic !== l[1].g[0].topic) {
      // "They rush A, and who trades me": the second half can lean on a name in the first.
      const says = l.map((x) => answerTopic(x.g[0].topic, x.a)).flatMap((x) => (x.kind === 'answer' ? [x.say] : []));
      if (says.length === 2 && says[0] !== says[1]) return { kind: 'answer', say: says.join(' ') };
    }
  }
  if (best.p >= sure) return told(best.topic, whole.a);
  const toName = byName(whole.a, whole.g);
  if (toName) return told(toName, whole.a);
  // Numbers of players say enough: "five versus four, and nothing yet".
  if (whole.a.h.count) return told('numbers', whole.a);
  const near = [best, next].filter((x) => x.p >= maybe && !NO_BUTTON.has(x.topic)).map((x) => TOPICS[x.topic]);
  // Nothing of ours in the sentence: say what Boo is for, and do not guess.
  return near.length ? { kind: 'none', near } : n > 2 && !aboutUs(whole.a) ? answerTopic('off_topic', whole.a) : { kind: 'none' };
}
