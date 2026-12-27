// Does a team leave the same site open again in its next match, and do attackers win more when they go there? Learns from earlier matches only.
// It also asks whether rounds of players who left should count. Usage: npm run check:open
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { AT, OPEN, SEEN, TOGETHER } from '../src/site-choice.ts';
import { lettersOf, liveRound } from './live.ts';
import { loadPistol } from './pistol-data.ts';
import { loadNear } from './stand.ts';

/** `BEFORE`: earlier rounds that we need. `CLEAR`: points between their most open site and the next one. */
const BEFORE = 20, CLEAR = 0.15, /** Points above other teams that count as "leaves it open more". */ MORE = 0.1;
type Row = { map: string; date: string; game: string; team: string; five: string[]; open: number[]; letters: string[]; went: number; won: number };
const input = loadPistol(), near = loadNear(input), held = loadNear(input, 'defend'), rows: Row[] = [];
for (const r of input.current) {
  const m = input.maps[r.map];
  if (!m || !r.winner) continue;
  const letters = lettersOf(m), { end } = liveRound(r, m);
  if (end !== null && end <= AT) continue;
  rows.push({ map: r.map, date: r.date, game: r.game, team: r.defend.team, five: [...(input.fives.get(`${r.game}|${r.defend.team}`)?.keys() ?? [])], letters,
    open: held(r, SEEN).map((n) => Number(n <= OPEN)), went: near(r, AT).findIndex((n) => n >= TOGETHER), won: Number(r.winner === r.attack.team) });
}
// A round's date is its own start. So every round gets the start of its match, and a match never learns from itself or from one that began later.
const start = new Map<string, string>();
for (const r of rows) if (!start.has(r.game) || r.date < start.get(r.game)!) start.set(r.game, r.date);
for (const r of rows) r.date = start.get(r.game)!;
const mean = (l: number[]) => l.reduce((a, x) => a + x, 0) / l.length, pct = (v: number) => Math.round(1000 * v) / 10,
  opens = (l: Row[]) => l[0].letters.map((_, i) => mean(l.map((r) => r.open[i]))), top = (l: number[]) => l.indexOf(Math.max(...l));
const line = (l: { x: number; y: number }[]) => {
  const x = mean(l.map((p) => p.x)), y = mean(l.map((p) => p.y)), sxx = l.reduce((a, p) => a + (p.x - x) ** 2, 0), sxy = l.reduce((a, p) => a + (p.x - x) * (p.y - y), 0),
    b = sxy / sxx, left = l.reduce((a, p) => a + (p.y - y - b * (p.x - x)) ** 2, 0) / (l.length - 2);
  return { slope: +b.toFixed(2), error: +Math.sqrt(left / sxx).toFixed(2), r: +(sxy / Math.sqrt(sxx * l.reduce((a, p) => a + (p.y - y) ** 2, 0))).toFixed(2), n: l.length };
};
const byTeam = [...Map.groupBy(rows, (r) => `${r.team}|${r.map}`).values()], out: Record<string, unknown> = { rounds: rows.length, before: BEFORE, clear: CLEAR };
/** In the round itself: how attackers did against the usual result of that site, by how many defenders were there. */
const seen = [0, 1].map((o) => { const l = rows.filter((r) => r.went >= 0 && r.open[r.went] === o), base = (r: Row) => { const w = rows.filter((x) => x.map === r.map && x.went === r.went); return mean(w.map((x) => x.won)); }, by = new Map<string, number>();
  return [l.length, pct(mean(l.map((r) => { const k = `${r.map}|${r.went}`; if (!by.has(k)) by.set(k, base(r)); return r.won - by.get(k)!; })))]; });
out.sameRound = { held: seen[0], open: seen[1] };
/** How many of the players in this match must have played an earlier round for it to count. */
for (const same of [0, 3, 4, 5]) {
  const repeat: { x: number; y: number }[] = [], result: { x: number; y: number }[] = [], again = { matches: 0, theirs: 0, league: 0, differs: 0, theirsD: 0, leagueD: 0 },
    wins = { theirs: [0, 0], other: [0, 0] }, more = { sites: 0, back: 0, before: [] as number[], next: [] as number[], others: [] as number[] };
  for (const l of byTeam) for (const now of Map.groupBy(l, (r) => r.game).values()) {
    const past = l.filter((r) => r.game !== now[0].game && r.date < now[0].date && r.five.filter((p) => now[0].five.includes(p)).length >= same);
    if (past.length < BEFORE || now.length < 5) continue;
    // All other teams on this map, in matches before this one.
    const league = rows.filter((r) => r.map === now[0].map && r.team !== now[0].team && r.game !== now[0].game && r.date < now[0].date);
    if (league.length < 100) continue;
    const all = opens(league), was = opens(past), is = opens(now), sorted = [...was].sort((a, b) => b - a);
    was.forEach((v, i) => repeat.push({ x: v - all[i], y: is[i] - all[i] }));
    const usual = all.map((_, i) => { const w = league.filter((r) => r.went === i); return w.length >= 50 ? mean(w.map((r) => r.won)) : null; });
    for (const r of now) if (r.went >= 0 && usual[r.went] !== null) result.push({ x: was[r.went] - all[r.went], y: r.won - usual[r.went]! });
    was.forEach((v, i) => { if (v - all[i] >= MORE) { more.sites++; more.back += Number(is[i] > all[i]); more.before.push(v); more.next.push(is[i]); more.others.push(all[i]); } });
    if (sorted[0] - sorted[1] < CLEAR) continue;
    const most = Math.max(...is), t = top(was), g = top(all);
    again.matches++; again.theirs += Number(is[t] === most); again.league += Number(is[g] === most);
    if (t !== g) { again.differs++; again.theirsD += Number(is[t] === most); again.leagueD += Number(is[g] === most); }
    for (const r of now) if (r.went >= 0 && usual[r.went] !== null) { const w = r.went === t ? wins.theirs : wins.other; w[0]++; w[1] += r.won - usual[r.went]!; }
  }
  out[`same${same}`] = { moreOpen: { sites: more.sites, back: more.back, before: pct(mean(more.before)), next: pct(mean(more.next)), others: pct(mean(more.others)) }, repeat: line(repeat), result: line(result), again,
    points: { there: [wins.theirs[0], pct(wins.theirs[1] / wins.theirs[0])], elsewhere: [wins.other[0], pct(wins.other[1] / wins.other[0])] } };
}
writeFileSync(join(import.meta.dirname, '../public/results/open-site-check.json'), JSON.stringify(out));
console.dir(out, { depth: 5 });
