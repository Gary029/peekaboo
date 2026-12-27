// Which topic a sentence is about: a small model that we trained on our own example questions (pipeline/train-boo.ts). It runs in this browser.
import type { Topic } from './boo-topics.ts';
import { groupsOf } from './word-groups.ts';

/** One byte per weight. `w` holds, for each feature slot, one weight per topic. */
export type BooModel = { topics: Topic[]; slots: number; scale: number; bias: number[]; w: string; sure: number; maybe: number };
type Ready = Omit<BooModel, 'w'> & { w: Int8Array };
let ready: Ready | null = null;
export function useModel(m: BooModel | null): void {
  ready = m && { ...m, w: Int8Array.from(atob(m.w), (c) => c.charCodeAt(0)) };
}
export const hasModel = () => ready !== null;

const hash = (s: string, slots: number) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) % slots; };
/** Words that say nothing about the topic. */
const FILL = /\b(?:wait|so|okay|well|hmm|hm|quick(?:ly)?|tell me|remind me|can you|could you|i mean|i forgot|one more time|anyway|alright|hello|you know|kind of|kinda|basically|honestly|exactly|again)\b/g;
const unfilled = (m: string) => m.replace(FILL, ' ').replace(/\s+/g, ' ').trim() || m;
const WHO: Record<string, string> = { i: 'me', me: 'me', my: 'me', myself: 'me', mine: 'me', we: 'we', us: 'we', our: 'we', ours: 'we',
  they: 'they', them: 'they', their: 'they', theirs: 'they', enemy: 'they' };
const ASKS = new Set(['who', 'where', 'when', 'how', 'what', 'which', 'why']);
/** Words, pairs of words, who it is about, word groups, and pieces of 3 to 5 letters, so a typing mistake keeps most of a word. All together have length 1. */
export function features(marked: string, slots: number): Map<number, number> {
  const w = unfilled(marked).split(' ').filter(Boolean), out = new Map<number, number>(), add = (s: string, n: number) => { const i = hash(s, slots); out.set(i, (out.get(i) ?? 0) + n); };
  w.forEach((x, i) => {
    add(`w ${x}`, 1);
    add(`p ${w[i - 1] ?? '^'} ${x}`, 0.8);
    if (i > 1) add(`s ${w[i - 2]} * ${x}`, 0.4);
    if (!/^x[a-z]{4,}$/.test(x)) for (let n = 3; n <= 5; n++) for (let k = 0, y = `<${x}>`; k + n <= y.length; k++) add(`c ${y.slice(k, k + n)}`, 0.35);
  });
  if (w.length) { add(`p ${w.at(-1)} $`, 0.8); add(`f ${w[0]}`, 0.5); add(w.length < 4 ? 'short' : w.length > 12 ? 'long' : 'middle', 0.4); }
  const about = [...new Set(w.map((x) => WHO[x] ?? (/^x[a-z]{4,}$/.test(x) || ASKS.has(x) ? x : '')).filter(Boolean))].sort(),
    groups = [...new Set(w.flatMap((x) => groupsOf.get(x) ?? []))].sort();
  add(`S ${about.join(' ')}`, 0.7);
  for (const x of about) add(`s1 ${x}`, 0.35);
  for (const a of groups) {
    add(`g ${a}`, 0.7);
    for (const x of about) add(`gp ${a} ${x}`, 0.42);
    for (const b of groups) if (a < b) add(`gg ${a} ${b}`, 0.42);
  }
  const size = Math.sqrt([...out.values()].reduce((a, x) => a + x * x, 0)) || 1;
  for (const [i, x] of out) out.set(i, x / size);
  return out;
}
export type Guess = { topic: Topic; p: number };
/** Topics, the likeliest first. Empty without a model. */
export function guess(marked: string): Guess[] {
  if (!ready || !marked.trim()) return [];
  const { topics, w, scale, bias, slots } = ready, z = [...bias];
  for (const [i, x] of features(marked, slots)) for (let k = 0; k < topics.length; k++) z[k] += w[i * topics.length + k] * scale * x;
  const top = Math.max(...z), e = z.map((x) => Math.exp(x - top)), sum = e.reduce((a, x) => a + x, 0);
  return topics.map((topic, k) => ({ topic, p: e[k] / sum })).sort((a, b) => b.p - a.p);
}
export const limits = () => ({ sure: ready?.sure ?? 1, maybe: ready?.maybe ?? 1 });
