// Writes public/results/usual.json: what Cloud9 GC and every 2026 opponent usually do on each map. Totals only.
// Run after export:map and extract:routes. Usage: npm run export:usual
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLOUD9_GC, type UsualData } from '../src/data.ts';
import { ownSpawn } from '../src/cards.ts';
import { mapData } from './bot-data.ts';
import { loadUsual } from './usual-data.ts';
import { lastMatch, MIN_LAST, type LastMatch } from '../src/last-match.ts';
import { countMixes } from '../src/agent-types.ts';
import { gapOf, MIN_GAMES, MIN_GAP, MIN_ROUNDS, usually, type Seen, type Usual } from './usual.ts';

const { seen, fives, comps } = loadUsual(), out: UsualData = {}, round = (v: number) => +v.toFixed(3);
const line = (u: Usual) => ({
  what: u.choice,
  n: u.n,
  rounds: u.rounds,
  games: u.games,
  played: u.played,
  usual: round(u.usual)
});
/** A match that runs past midnight has one date: the day it started. */
const began = new Map<string, string>();
for (const s of seen) { const was = began.get(s.game); if (!was || s.date < was) began.set(s.game, s.date); }
/** The latest match with at least five rounds of it. */
const newest = (rows: Seen[], u: Usual) => {
  const games = [...Map.groupBy(rows, (s) => s.game).values()].filter((g) => g.length >= MIN_LAST),
    day = (g: Seen[]) => began.get(g[0].game)!,
    g = games.sort((a, b) => day(b).localeCompare(day(a)))[0];
  return g && lastMatch(day(g), g.filter((s) => s.choice === u.choice).length, g.length, u.n / u.rounds, u.usual);
};
const by = Map.groupBy(seen, (s) => `${s.kind}|${s.map}|${s.side}`);
for (const team of Object.keys(mapData.teams)) for (const map of
  Object.keys(mapData.maps).filter((m) => !m.includes('-before-'))) {
  const now = new Set(mapData.lineup[team]);
  // Matches where at least three of the latest five played. Older line-ups had other habits.
  const same = (s: Seen) => [...(fives.get(`${s.game}|${team}`) ?? [])].filter((p) => now.has(p)).length >= 3;
  const of = (kind: string, side: string) => {
    const all = by.get(`${kind}|${map}|${side}`) ?? [];
    return {
      mine: all.filter((s) => s.team === team && same(s) && (!s.who || now.has(s.who))),
      others: all.filter((s) => s.team !== team)
    };
  };
  const plants = of('site', 'attack'),
    speed = of('pace', 'attack'),
    all = plants.mine.length ? usually(plants.mine, plants.others).map(line) : [];
  // Who played what in the team's latest match here. On another agent now, an old habit may not come.
  const latest = seen.filter((s) => s.kind === 'stand' && s.team === team && s.map === map && s.who).sort((a, b) => began.get(b.game)!.localeCompare(began.get(a.game)!))[0]?.game,
    agentNow = new Map(seen.filter((s) => s.game === latest && s.team === team && s.who).map((s) => [s.who, s.agent]));
  const withNow = (l: LastMatch | undefined, who: string, agent: string) => { const a = agentNow.get(who);
    return l && a && a !== agent ? { ...l, now: { agent: a, date: began.get(latest!)!.slice(0, 10) } } : l; };
  const people = (kind: 'first' | 'stand' | 'op', side: 'attack' | 'defend') => {
    const { mine, others } = of(kind, side);
    return [...Map.groupBy(mine, (s) => `${s.who}|${s.agent}`).values()].flatMap((rows) => {
      if (rows.length < MIN_ROUNDS) return [];
      const base = others.filter((s) => kind === 'op' || s.agent === rows[0].agent);
      if (base.length < 50) return [];
      const u = usually(rows, base).find((x) => kind !== 'stand' || !ownSpawn(side, x.choice));
      if (!u || u.games < MIN_GAMES || gapOf(u) < MIN_GAP) return [];
      return [{ kind, side, player: rows[0].who, agent: rows[0].agent, ...line(u), gap: round(gapOf(u)), last: withNow(newest(rows, u), rows[0].who!, rows[0].agent) }];
    });
  };
  const mine = comps.filter((c) => c.team === team && c.map === map && [
    ...(fives.get(`${c.game}|${team}`) ?? [])
  ].filter((p) => now.has(p)).length >= 3), agents = new Map<string, number>();
  for (const c of mine) for (const a of c.agents) agents.set(a, (agents.get(a) ?? 0) + 1);
  out[`${team}|${map}`] = {
    agents: [...agents].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])), matches: mine.length,
    types: countMixes(
      mine.map((c) => c.agents).filter((a) => a.length === 5),
      comps.filter((c) => c.map === map && c.team !== team && c.agents.length === 5).map((c) => c.agents)
    ),
    sites: all, pace: speed.mine.length ? usually(speed.mine, speed.others).map(line) : [],
    people: (['first', 'stand', 'op'] as const).flatMap((k) => (['attack', 'defend'] as const).flatMap((s) => people(
      k,
      s
    ))).sort((a, b) => b.gap - a.gap),
  };
}
const text = JSON.stringify(out);
writeFileSync(join(import.meta.dirname, '../public/results/usual.json'), text);
console.log(`usual.json: ${(text.length / 1024).toFixed(0)} KB`);
for (const [k, u] of Object.entries(out)) {
  const [t, m] = k.split('|');
  console.log(`${mapData.teams[t]} ${m}${t === CLOUD9_GC
    ? ' (us)'
    : ''}: plants ${u.sites.map((s) => `${s.what} ${s.n}/${s.rounds} (${Math.round(s.usual
    * 100)}%)`).join(', ')}; ${u.people.length} player habits`);
  for (const p of u.people.slice(
    0,
    4
  )) console.log(`   ${mapData.players[p.player]} ${p.agent} ${p.kind} ${p.side} ${p.what}: ${p.n}/${p.rounds} in ${p.games} of ${p.played}, others ${Math.round(
    100 * p.usual)}%`);
}
