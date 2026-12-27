// Boo's ears and mouth together: which topic, how sure, and the answer. Two questions in one sentence get two answers.
import { answerTopic, type Asked } from './boo-answers.ts';
import { NO_BUTTON, TOPICS, type Topic } from './boo-topics.ts';
import { listen } from './boo-words.ts';
import { heardResult, type Ask } from './player-side.ts';
import { guess, hasModel, limits, type Guess } from './understand.ts';

const RESULT = new Set<Topic>(['worked', 'failed', 'undo']);
type From = Omit<Asked, 'h'>;
const FIXED = new Map(Object.entries(TOPICS).map(([k, q]) => [q.toLowerCase(), k as Topic]));
/** Words that join two questions. "And" counts only when a question word follows, so "Yunie and me" stays one. */
const JOIN = /[?!;]+\s+|,?\s+(?:and|also|plus|then)\s+(?=(?:who|what|where|when|how|which|do|does|should|can|am|is|are)\b)/i;

function one(from: From, said: string): { g: Guess[]; a: Asked } {
  const h = listen(from.d, from.o, said, from.me);
  return { g: guess(h.marked), a: { ...from, h } };
}
export function hearBoo(who: From, said: string): Ask {
  // "I'm sarie, what is my job": the sentence says who asks.
  const name = said.match(/\b(?:i'?m|i am|this is) (\w+)/i)?.[1].toLowerCase(), named = name ? who.o.jobs.find((j) => j.name.toLowerCase() === name) : null,
    from = named ? { ...who, me: named.player } : who;
  const button = FIXED.get(said.trim().toLowerCase()), n = said.trim().split(/\s+/).length;
  // Our own buttons and the plain result of a try need no guess.
  if (button) return answerTopic(button, { ...from, h: listen(from.d, from.o, said, from.me) });
  const r = n <= 6 && !/\?|\b(?:what|who|where|how|why|when|call|plan|they|if)\b/i.test(said) ? heardResult(said) : null;
  if (r) return { kind: r };
  const { sure, maybe } = limits(), whole = one(from, said);
  // A long sentence or a question is never the result of a try.
  if (n > 7 || said.includes('?')) whole.g = whole.g.filter((x) => !RESULT.has(x.topic));
  const [best, next] = whole.g;
  // "Hey Boo": nothing is left after the small words.
  if (!whole.a.h.marked.trim() && /[a-z]/i.test(said)) return answerTopic('hello', whole.a);
  // The model did not load: the buttons still work.
  if (!best) return hasModel() || !said.trim() ? { kind: 'none' } : { kind: 'none', near: [TOPICS.job_all, TOPICS.who_trades_me] };
  const halves = said.split(JOIN).filter((x) => x.trim().split(/\s+/).length > 1);
  if (halves.length === 2) {
    const l = halves.map((x) => one(from, x));
    if (l.every((x) => x.g[0].p >= sure && !NO_BUTTON.has(x.g[0].topic)) && l[0].g[0].topic !== l[1].g[0].topic) {
      // "They rush A, and who trades me": the second half can lean on a name in the first.
      const says = l.map((x) => answerTopic(x.g[0].topic, x.a)).flatMap((x) => (x.kind === 'answer' ? [x.say] : []));
      if (says.length === 2 && says[0] !== says[1]) return { kind: 'answer', say: says.join(' ') };
    }
  }
  if (best.p >= sure) return answerTopic(best.topic, whole.a);
  const near = [best, next].filter((x) => x.p >= maybe && !NO_BUTTON.has(x.topic)).map((x) => TOPICS[x.topic]);
  return near.length ? { kind: 'none', near } : { kind: 'none' };
}
