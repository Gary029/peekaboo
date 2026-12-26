// Do the "usually" lines come back? Each line is built from earlier matches of the same players and counted in the next match.
// Every map in the results, every team. Usage: npm run check:usual
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { blended } from '../src/cards.ts';
import { loadUsual } from './usual-data.ts';
import { gapOf, MIN_GAMES, MIN_GAP, MIN_ROUNDS, usually, type Kind } from './usual.ts';

const { seen, fives, comps } = loadUsual();
type Test = { kind: string; before: number; next: number; usual: number; forecast: number; clear: boolean };
const tests: Test[] = [];
for (const [, list] of Map.groupBy(
  seen,
  (s) => `${s.kind}|${s.map}|${s.side}|${s.kind === 'stand' || s.kind === 'first' ? s.agent : ''}`
)) for (const [, all] of Map.groupBy(list, (s) => `${s.team}|${s.who}`)) {
  const team = all[0].team,
    games = [...Map.groupBy(all, (s) => s.game).values()].sort((a, b) => a[0].date.localeCompare(b[0].date));
  games.forEach((game, i) => {
    const now = fives.get(`${game[0].game}|${team}`)!,
      same = (g: string) => [...(fives.get(`${g}|${team}`) ?? [])].filter((p) => now.has(p)).length >= 3;
    const past = games.slice(0, i).filter((g) => all[0].who || same(g[0].game)).flat();
    if (past.length < MIN_ROUNDS || new Set(past.map((s) => s.game)).size < MIN_GAMES) return;
    const others = list.filter((s) => s.team !== team && s.date < game[0].date);
    if (others.length < 50) return;
    const top = usually(past, others)[0];
    if (!top) return;
    if (game.length < (game[0].kind === 'site' || game[0].kind === 'pace' ? 3 : 5)) return;
    tests.push({
      kind: `${game[0].kind} ${game[0].side}`,
      before: top.n / top.rounds,
      next: game.filter((s) => s.choice === top.choice).length / game.length,
      usual: top.usual,
      forecast: blended(top.n, top.rounds, top.usual),
      clear: gapOf(top) >= MIN_GAP
    });
  });
}
const report = (ts: Test[]) => {
  const mean = (f: (t: Test) => number) => (ts.length ? ts.reduce((s, t) => s + f(t), 0) / ts.length : 0),
    pc = (v: number) => `${(100 * v).toFixed(0)}%`;
  return {
    tests: ts.length,
    before: pc(mean((t) => t.before)),
    next: pc(mean((t) => t.next)),
    others: pc(mean((t) => t.usual)),
    'miss ours': pc(mean((t) => Math.abs(t.next - t.forecast))),
    'miss others': pc(mean((t) => Math.abs(t.next - t.usual)))
  };
};
const kinds = [...new Set(tests.map((t) => t.kind))].sort();
console.log('The most common choice, whatever it is');
console.table(Object.fromEntries(kinds.map((k) => [k, report(tests.filter((t) => t.kind === k))])));
console.log('Only where the team is clearly different from others');
console.table(Object.fromEntries(kinds.map((k) => [k, report(tests.filter((t) => t.kind === k && t.clear))])));
const mean = (ts: Test[], f: (t: Test) => number) => +(ts.reduce((s, t) => s + f(t), 0) / Math.max(
  1,
  ts.length
)).toFixed(3);
const sums = Object.fromEntries(([
  'site',
  'pace',
  'first',
  'stand',
  'op'
] as Kind[]).map((k) => {
  const ts = tests.filter((t) => t.clear && t.kind.startsWith(k));
  return [
    k,
    {
      tests: ts.length,
      before: mean(ts, (t) => t.before),
      next: mean(ts, (t) => t.next),
      others: mean(ts, (t) => t.usual)
    }
  ];
}));
// Agents: how many of the five from the last match on this map come back, and how many match another team's last five.
const shared = (a: string[], b: string[]) => a.filter((x) => b.includes(x)).length;
let tested = 0, same = 0, other = 0, compared = 0;
for (const [, list] of Map.groupBy(
  comps.filter((c) => c.agents.length === 5).sort((a, b) => a.date.localeCompare(b.date)),
  (c) => c.map
)) list.forEach((c, i) => {
  const now = fives.get(`${c.game}|${c.team}`)!,
    last = list.slice(0, i).findLast((x) => x.team === c.team
      && [...fives.get(`${x.game}|${x.team}`)!].filter((p) => now.has(p)).length >= 3);
  if (!last) return;
  tested++;
  same += shared(c.agents, last.agents);
  for (const x of list.slice(Math.max(0, i - 40), i)) if (x.team !== c.team) {
    compared++;
    other += shared(c.agents, x.agents);
  }
});
const agents = { tests: tested, same: +(same / tested).toFixed(2), others: +(other / compared).toFixed(2) };
console.log('Agents of five that come back', agents);
writeFileSync(join(import.meta.dirname, '../public/results/usual-check.json'), JSON.stringify({ ...sums, agents }));
