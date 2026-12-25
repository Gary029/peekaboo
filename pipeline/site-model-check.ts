// Is the site model better than the plain counts on matches it has not seen? It learns from the older half and is tested on the newer half.
// A map whose layout is too new for that is split at its own middle date. Usage: npm run check:site
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASKED, CLEAR, MIN_LIKE } from '../src/live-logic.ts';
import { chances } from '../src/site-model.ts';
import { lettersOf } from './live.ts';
import { loadPistol } from './pistol-data.ts';
import { MIN_ROWS, rowsOf, train, type Row } from './site-train.ts';

const input = loadPistol(), rounds = input.current.filter((r) => r.map in input.maps), start = new Map<string, string>(); for (const r of rounds) if (!start.has(r.game) || r.date < start.get(r.game)!) start.set(r.game, r.date);
// Every round gets the date its match began, so a match is never on both sides. Boo stays silent when nothing was seen, so those moments are left out.
const all = rounds.flatMap((r) => rowsOf(r, input.maps[r.map])).map((r) => ({ ...r, date: start.get(r.game)! }));
const middle = (l: Row[]) => { const d = [...new Map(l.map((r) => [r.game, r.date])).values()].sort(); return d[Math.floor(d.length / 2)]; }, half = middle(all);
type Say = { game: string; map: string; model: [share: number, ok: boolean, loss: number]; counts: [share: number, ok: boolean, loss: number]; usual: boolean };
const says: Say[] = [], cuts: Record<string, string> = {};
for (const [map, m] of Object.entries(input.maps)) {
  const here = all.filter((r) => r.map === map), enough = ASKED.every((t) => here.filter((r) => r.t === t && r.date < half).length >= MIN_ROWS), cut = enough ? half : middle(here); cuts[map] = cut.slice(0, 10);
  const before = here.filter((r) => r.date < cut), model = train(before, { [map]: m })[map], n = lettersOf(m).length, grade = (p: number[], y: number): Say['model'] => { const top = Math.max(...p); return [top, p.indexOf(top) === y, -Math.log(Math.max(1e-4, p[y]))]; };
  for (const t of ASKED) {
    const past = before.filter((r) => r.t === t), base = Array.from({ length: n }, (_, i) => past.filter((r) => r.y === i).length / past.length), top = base.indexOf(Math.max(...base)), table = new Map<string, number[]>();
    for (const r of past) { const c = table.get(r.state) ?? base.map(() => 0); c[r.y]++; table.set(r.state, c); }
    for (const r of here.filter((x) => x.t === t && x.date >= cut && x.x.some((v) => v))) {
      // The app's own rule: nothing is said below MIN_LIKE rounds. For the loss, the usual share of the sites stands in.
      const own = table.get(r.state), n = own?.reduce((a, b) => a + b, 0) ?? 0, c = own && n >= MIN_LIKE ? own : base, s = c.reduce((a, b) => a + b, 0); says.push({ game: r.game, map, model: grade(chances(model[t].w, r.x), r.y), counts: c === base ? [0, false, grade(base, r.y)[2]] : grade(c.map((v) => v / s), r.y), usual: top === r.y }); }
  }
}
const mean = (l: number[]) => +(l.reduce((a, b) => a + b, 0) / Math.max(1, l.length)).toFixed(4);
const sum = (l: Say[], k: 'model' | 'counts') => { const named = l.filter((s) => s[k][0] >= CLEAR); return { named: mean(l.map((s) => +(s[k][0] >= CLEAR))), said: mean(named.map((s) => s[k][0])), right: mean(named.map((s) => +s[k][1])), answers: named.length, loss: mean(l.map((s) => s[k][2])) }; };
// How sure is the difference? Whole matches are drawn again, because rounds of one match belong together.
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, games = [...Map.groupBy(says, (s) => s.game).values()].map((l) => [l.reduce((n, s) => n + s.counts[2] - s.model[2], 0), l.length]);
const draws = Array.from({ length: 2000 }, () => { let a = 0, b = 0; for (let i = 0; i < games.length; i++) { const g = games[Math.floor(rnd() * games.length)]; a += g[0]; b += g[1]; } return a / b; }).sort((a, b) => a - b);
const out = { rows: says.length, matches: games.length, usual: mean(says.map((s) => +s.usual)), model: sum(says, 'model'), counts: sum(says, 'counts'), gain: [draws[50], draws[1949]].map((v) => +v.toFixed(4)), cuts, maps: Object.fromEntries(Object.keys(input.maps).map((m) => { const l = says.filter((s) => s.map === m); return [m, { model: sum(l, 'model'), counts: sum(l, 'counts') }]; })) };
console.log(JSON.stringify(out, null, 1)); writeFileSync(join(import.meta.dirname, '../public/results/site-model-check.json'), JSON.stringify(out));
