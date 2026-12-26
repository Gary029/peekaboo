// Does the live helper's answer hold up? Tables come from earlier matches. Each later round is asked at fixed seconds, like a person would, if the spike is not down yet.
// Usage: npm run check:live
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASKED, CLEAR, likely, MIN_LIKE } from '../src/live-logic.ts';
import { countLooks, lettersOf, liveRound, statesOf } from './live.ts';
import { loadPistol } from './pistol-data.ts';

const input = loadPistol(),
  dates = [...new Map(input.current.map((r) => [r.game, r.date])).values()].sort(),
  cut = dates[Math.floor(dates.length / 2)];
const bins = [[0, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1.01]].map(([a, b]) => ({
  a,
  b,
  n: 0,
  said: 0,
  right: 0
})), all = { rounds: 0, planted: 0, right: 0, usual: 0, brier: 0, brierUsual: 0 };
for (const [map, m] of Object.entries(input.maps)) {
  const letters = lettersOf(m),
    live = input.current.filter((r) => r.map === map).map((r) => liveRound(r, m)),
    before = live.filter((r) => r.date < cut),
    later = live.filter((r) => r.date >= cut),
    tables = countLooks(before, letters);
  const base = letters.map((l) => before.filter((r) => r.site === l).length),
    total = base.reduce((a, b) => a + b, 0),
    top = letters[base.indexOf(Math.max(...base))];
  for (const r of later) for (const at of ASKED) {
    if ((r.plant !== null && r.plant <= at) || (r.end !== null && r.end <= at)) continue;
    const s = statesOf(r, letters, at).at(-1);
    if (!s) continue;
    const say = likely(tables[at], s, letters);
    if (!say || say.rounds < MIN_LIKE || say.share < CLEAR) continue; // Boo only names a site when it is clear
    all.rounds++;
    if (!r.site) continue;
    all.planted++;
    const ok = Number(r.site === say.site);
    all.right += ok;
    all.usual += Number(r.site === top);
    all.brier += (say.share - ok) ** 2;
    all.brierUsual += (base[letters.indexOf(say.site)] / total - ok) ** 2;
    const b = bins.find((x) => say.share >= x.a && say.share < x.b)!;
    b.n++;
    b.said += say.share;
    b.right += ok;
  }
}
const part = (v: number, n: number) => +(v / Math.max(1, n)).toFixed(3);
const out = {
  rounds: all.rounds,
  planted: all.planted,
  right: part(all.right, all.planted),
  usual: part(all.usual, all.planted),
  bins: bins.filter((b) => b.n).map((b) => ({ n: b.n, said: part(b.said, b.n), right: part(b.right, b.n) }))
};
console.log(out, 'brier', part(all.brier, all.planted), 'usual', part(all.brierUsual, all.planted));
writeFileSync(join(import.meta.dirname, '../public/results/live-check.json'), JSON.stringify(out));
