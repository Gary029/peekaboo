// Trains the small model with which Boo understands a question, on example questions that we wrote ourselves (boo-examples.json).
// npm run train:boo writes public/results/boo-model.json. npm run train:boo -- check tests it on examples it did not see.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TOPICS, type Topic } from '../src/boo-topics.ts';
import { listen } from '../src/boo-words.ts';
import type { MapData } from '../src/data.ts';
import { features, type BooModel } from '../src/understand.ts';
import type { Job } from '../src/match-plan.ts';

const HERE = import.meta.dirname, OUT = join(HERE, '../public/results/boo-model.json'), SLOTS = 8192, ROUNDS = 16, SETTLED = 5;
/** Above SURE Boo answers. Between the two it offers two questions. Below MAYBE it says what it can do. */
export const SURE = 0.5, MAYBE = 0.08;
export type Example = { q: string; topic: Topic; also?: Topic };
const topics = Object.keys(TOPICS) as Topic[];
const d: MapData = JSON.parse(readFileSync(join(HERE, '../public/results/map.json'), 'utf8'));
/** The five that the examples speak about. Names become marks, so the model works for every opponent. */
const FIVE = [['yunie', 'phoenix'], ['gia', 'omen'], ['leelee', 'fade'], ['marceline', 'neon'], ['sarie', 'cypher']];
const orders = { team: '52324', map: 'haven', calls: [], jobs: FIVE.map(([name, agent], i) => ({ player: `p${i}`, name, agent, text: '', tell: '', call: null, post: null }) as unknown as Job) };
/** The marks for a question. Only a name in the question can say who asks, so examples are read as nobody in particular. */
export const marks = (q: string) => listen(d, orders, q, '').marked;

export function train(examples: Example[], slots = SLOTS, seed = 7): BooModel {
  const K = topics.length, w = new Float64Array(slots * K), g = new Float64Array(slots * K).fill(1e-6), bias = new Float64Array(K), meanW = new Float64Array(slots * K), meanB = new Float64Array(K), gb = new Float64Array(K).fill(1e-6);
  let r = seed;
  const next = () => (r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
  const rows = examples.map((e) => ({ f: [...features(marks(e.q), slots)], y: topics.indexOf(e.topic), also: e.also ? topics.indexOf(e.also) : -1 }));
  const count = topics.map((_, k) => rows.filter((x) => x.y === k).length || 1), mean = rows.length / K, z = new Float64Array(K);
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = rows.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [rows[i], rows[j]] = [rows[j], rows[i]]; }
    for (const { f: whole, y, also } of rows) {
      // Leaving out three features in ten each time teaches the model not to lean on one word.
      const f = whole.filter(() => next() > 0.3);
      z.set(bias);
      for (const [i, x] of f) for (let k = 0; k < K; k++) z[k] += w[i * K + k] * x;
      const top = Math.max(...z), weight = Math.sqrt(mean / count[y]);
      let sum = 0;
      for (let k = 0; k < K; k++) sum += z[k] = Math.exp(z[k] - top);
      for (let k = 0; k < K; k++) {
        const goal = also < 0 ? Number(k === y) : k === y ? 0.7 : k === also ? 0.3 : 0, e = weight * (z[k] / sum - goal);
        if (Math.abs(e) < 1e-3) continue;
        gb[k] += e * e; bias[k] -= 0.05 * e / Math.sqrt(gb[k]);
        for (const [i, x] of f) { const at = i * K + k, s = e * x + 2e-5 * w[at]; g[at] += s * s; w[at] -= 0.25 * s / Math.sqrt(g[at]); }
      }
    }
    // The mean of the later rounds is steadier than the last one: it depends less on the order of the examples.
    if (round >= SETTLED) { for (let i = 0; i < w.length; i++) meanW[i] += w[i] / (ROUNDS - SETTLED); for (let k = 0; k < K; k++) meanB[k] += bias[k] / (ROUNDS - SETTLED); }
  }
  w.set(meanW); bias.set(meanB);
  const most = w.reduce((a, x) => Math.max(a, Math.abs(x)), 0), scale = most / 127;
  return { topics, slots, scale: Number(scale.toPrecision(6)), bias: [...bias].map((x) => Number(x.toFixed(4))), sure: SURE, maybe: MAYBE,
    w: Buffer.from(Int8Array.from(w, (x) => Math.round(x / scale)).buffer).toString('base64') };
}
export const examples = (): Example[] => Object.entries(JSON.parse(readFileSync(join(HERE, 'boo-examples.json'), 'utf8')) as Record<Topic, string[]>)
  .flatMap(([topic, l]) => l.map((q) => ({ q, topic: topic as Topic })));

if (process.argv[1] === import.meta.filename) {
  const { guess, useModel } = await import('../src/understand.ts'), all = examples().filter((e) => marks(e.q).trim());
  if (process.argv[2] === 'check') {
    // Five times: train on four of every five examples, test on the rest. The real test is on questions from somebody else (docs/METHOD.md).
    let good = 0, sure = 0, wrong = 0;
    for (let fold = 0; fold < 5; fold++) {
      useModel(train(all.filter((_, i) => i % 5 !== fold)));
      for (const e of all.filter((_, i) => i % 5 === fold)) {
        const [a] = guess(marks(e.q));
        good += Number(a.topic === e.topic);
        if (a.p >= SURE) { sure++; wrong += Number(a.topic !== e.topic); }
      }
    }
    console.log(`${all.length} examples, each tested by a model that did not see it: right topic ${(100 * good / all.length).toFixed(1)}%. Sure in ${sure}, and wrong in ${wrong} of those.`);
  } else {
    const m = train(all);
    writeFileSync(OUT, `${JSON.stringify(m)}\n`);
    console.log(`${all.length} examples, ${topics.length} topics, ${Math.round(JSON.stringify(m).length / 1024)} KB`);
  }
}
