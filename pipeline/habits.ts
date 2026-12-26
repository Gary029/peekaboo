// Exploration on 2025 matches only. Habits are learned in date order and judged on July to December 2025.
// With --final, the settings below are frozen (chosen on 2025) and judged on 2026 matches.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { learnMaps, nearest, PLACED, timeBand } from './plays.ts';
import { Habits } from './score.ts';
import type { Round, SeriesResult } from './types.ts';

const FINAL = process.argv.includes('--final'), FROM = FINAL ? '2026' : '2025-07', FROZEN_K = 20, CLOUD9_GC = '3429';
const CHOSEN = new Set([
  'defend smoke area, by player',
  'defend placed area, by player',
  'defend recon area, by player',
  'defend other area, by player',
  'attack placed area, by player'
]);

const valid = new Set(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
  === 'True').map((g) => `${g.game_id}|${g.session}`));
const dir = join(DERIVED_DIR, 'rounds');
const matches = readdirSync(dir).map((f) => (JSON.parse(readFileSync(
  join(dir, f),
  'utf8'
)) as SeriesResult).rounds.filter((r) => valid.has(`${r.game}|${r.session}`) && (FINAL || r.date < '2026')))
  .filter((r) => r.length).sort((a, b) => a[0].date.localeCompare(b[0].date));
const maps = learnMaps(matches.flat().filter((r) => r.date < '2026')); // map areas come from 2025 only
const SMOKE = /dark-cover|brimstone|sky-smoke|toxic-screen|poison-cloud|ruse|nebula|cove|high-tide|cloudburst/,
  RECON = /recon-bolt|owl-drone|haunt|fakeout|prowler|wingman|zero-point|trailblazer|seekers|guiding-light/;
type P = [kind: string, who: string, context: string, choice: string];

function plays(r: Round): P[] {
  const s = maps.get(r.map);
  if (!s) return [];
  const out: P[] = [], a = r.attack.team, d = r.defend.team, m = r.map;
  if (r.plant) {
    const site = `s${nearest(r.plant, s.sites)}`;
    out.push(['site when planted', a, m, site], ['time when planted', a, m, timeBand(r.plant.t)]);
  }
  const first = r.kills.find((k) => k.at && k.killer);
  if (first) out.push(
    ['time of first fight', a, m, first.t < 15 ? '0' : first.t < 30 ? '1' : first.t < 50 ? '2' : '3'],
    ['who dies first', d, `${m}|${r.defend.agents.join()}`, first.victimTeam === d ? 'own' : 'other']
  );
  const seen = new Set<string>();
  for (const c of r.casts) {
    if (!s.areas.length) break;
    const side = c.team === a ? 'attack' : 'defend', id = `${side}|${c.player}|${c.ability}`;
    if (seen.has(id) || c.t > 20) continue;
    seen.add(id);
    const group = PLACED.has(c.ability) ? 'placed' : SMOKE.test(c.ability) ? 'smoke' : RECON.test(c.ability)
      ? 'recon'
      : 'other', area = `a${nearest(c, s.areas)}`;
    out.push(
      [`${side} ${group} area, by team`, c.team, `${m}|${c.agent}|${c.ability}`, area],
      [`${side} ${group} area, by player`, c.player, `${m}|${c.agent}|${c.ability}`, area]
    );
  }
  const ops = new Set<string>();
  for (const o of r.operator) if (o.t >= 5 && o.t <= 25 && !ops.has(o.player)) {
    ops.add(o.player);
    const side = o.team === a ? 'attack' : 'defend';
    out.push(
      [`${side} operator area, by team`, o.team, m, `a${nearest(o, s.areas)}`],
      [`${side} operator area, by player`, o.player, m, `a${nearest(o, s.areas)}`]
    );
  }
  return out;
}

const KS = [5, 10, 20, 40, 80, 160],
  h = new Habits(),
  acc = new Map<string, { n: number; league: number; ours: number[]; m: Map<number, [number, number]> }>();
const bins = Array.from({ length: 10 }, () => ({ n: 0, said: 0, happened: 0 })),
  gc = { rounds: 0, plays: 0, scored: 0 };
matches.forEach((match, i) => {
  const ps = match.flatMap(plays);
  for (const x of match) if (x.attack.team === CLOUD9_GC || x.defend.team === CLOUD9_GC) {
    gc.rounds++;
    const c9 = new Set(x.casts.filter((c) => c.team === CLOUD9_GC).map((c) => c.player));
    for (const [kind, who, ctx] of plays(x)) if (CHOSEN.has(kind) && c9.has(who)) {
      gc.plays++;
      if (h.sample(who, `${kind}|${ctx}`) >= 15) gc.scored++;
    }
  }
  if (match[0].date >= FROM) for (const [kind, who, ctx, choice] of ps) {
    if (FINAL && !CHOSEN.has(kind)) continue;
    const c = `${kind}|${ctx}`;
    if (h.sample(who, c) < 15) continue;
    let e = acc.get(kind);
    if (!e) acc.set(kind, (e = { n: 0, league: 0, ours: KS.map(() => 0), m: new Map() }));
    // Calibration: for every area this player could choose, compare the chance we gave with what happened.
    if (FINAL) for (let a = 0; a < 12; a++) {
      const v = h.chance(who, c, `a${a}`, FROZEN_K),
        b = bins[Math.min(9, Math.floor(v * 10))];
      b.n++;
      b.said += v;
      b.happened += Number(choice === `a${a}`);
    }
    const L = -Math.log2(h.leagueChance(c, choice));
    e.n++;
    e.league += L;
    KS.forEach((k, j) => {
      const v = -Math.log2(h.chance(who, c, choice, k));
      e.ours[j] += v;
      if (k === FROZEN_K) {
        const g = e.m.get(i) ?? [0, 0];
        g[0] += L - v;
        g[1]++;
        e.m.set(i, g);
      }
    });
  }
  for (const [kind, who, ctx, choice] of ps) h.add(who, `${kind}|${ctx}`, choice);
});
console.table([...acc].map(([kind, e]) => {
  const j = FINAL ? KS.indexOf(FROZEN_K) : e.ours.indexOf(Math.min(...e.ours)), gs = [...e.m.values()];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const runs = Array.from({ length: 1000 }, () => {
    let s = 0, n = 0;
    for (let q = 0; q < gs.length; q++) {
      const g = gs[Math.floor(rnd() * gs.length)];
      s += g[0];
      n += g[1];
    }
    return s / n;
  }).sort((x, y) => x - y);
  const wins = [...e.m.values()].filter((g) => g[0] > 0).length;
  return {
    kind,
    plays: e.n,
    matches: e.m.size,
    league: +(e.league / e.n).toFixed(3),
    ours: +(e.ours[j] / e.n).toFixed(3),
    k: KS[j],
    'gain %': +(100 * (1 - e.ours[j] / e.league)).toFixed(1),
    '95% range (bits)': `${runs[25].toFixed(3)} to ${runs[974].toFixed(3)}`,
    'matches better %': Math.round((100 * wins) / e.m.size)
  };
}).sort((x, y) => y['gain %'] - x['gain %']));
if (FINAL) {
  console.table(bins.map((b, i) => ({
    band: `${i * 10}-${i * 10 + 10}%`,
    n: b.n,
    'we said %': +(100 * b.said / b.n).toFixed(1),
    'happened %': +(100 * b.happened / b.n).toFixed(1)
  })));
  console.log('Cloud9 GC', gc);
}
