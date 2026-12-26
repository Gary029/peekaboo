// The honest test: walk through matches in date order and predict each one from earlier matches only.
// k and the money setting are chosen on 2025 matches. The result is reported on 2026 matches.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { learnMaps, playsOf, type Play } from './plays.ts';
import { Habits } from './score.ts';
import type { Round, SeriesResult } from './types.ts';

const valid = new Set(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
  === 'True').map((g) => `${g.game_id}|${g.session}`));
const dir = join(DERIVED_DIR, 'rounds');
const matches = readdirSync(dir).filter((f) => f.endsWith('.json'))
  .map((f) => (JSON.parse(readFileSync(
    join(dir, f),
    'utf8'
  )) as SeriesResult).rounds.filter((r) => valid.has(`${r.game}|${r.session}`)))
  .filter((r) => r.length).sort((a, b) => a[0].date.localeCompare(b[0].date));
const all: Round[] = matches.flat(), maps = learnMaps(all);
console.log(`${matches.length} matches, ${all.length} rounds`);
for (const [m, s] of maps) console.log(`  ${m}: ${s.sites.length} sites, ${all.filter((r) => r.map
  === m).length} rounds`);

const KS = [2, 5, 10, 20, 40, 80, 160], KINDS = ['attack', 'fight', 'setup', 'operator'] as const, MIN = 15;
type Row = {
  series: string;
  kind: Play['kind'];
  year: string;
  seen: number;
  league: number;
  raw: number;
  blended: number[];
  p: number[]
};

function walk(money: boolean): Row[] {
  const h = new Habits(), rows: Row[] = [];
  for (const m of matches) {
    const plays = m.flatMap((r) => playsOf(r, maps.get(r.map)!, money));
    for (const p of plays) {
      const chances = KS.map((k) => h.chance(p.team, p.context, p.choice, k));
      rows.push({
        series: p.series,
        kind: p.kind,
        year: m[0].date.slice(0, 4),
        seen: h.sample(p.team, p.context),
        league: -Math.log2(h.leagueChance(p.context, p.choice)),
        raw: -Math.log2(h.chance(p.team, p.context, p.choice, 0.5)),
        blended: chances.map((c) => -Math.log2(c)),
        p: chances
      });
    }
    for (const p of plays) h.add(p.team, p.context, p.choice);
  }
  return rows;
}

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

/** 95% range for the average gain, resampling whole matches because rounds in one match are alike. */
function range(rows: Row[], gain: (r: Row) => number): [number, number] {
  const groups = [...Map.groupBy(rows, (r) => r.series).values()].map((g) => ({
    s: g.reduce((x, r) => x + gain(r), 0),
    n: g.length
  }));
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const runs = Array.from({ length: 1000 }, () => {
    let s = 0, n = 0;
    for (let i = 0; i < groups.length; i++) {
      const g = groups[Math.floor(rnd() * groups.length)];
      s += g.s;
      n += g.n;
    }
    return s / n;
  }).sort((a, b) => a - b);
  return [runs[25], runs[974]];
}

const walks = [false, true].map(walk), report: Record<string, object> = {};
for (const kind of KINDS) {
  const pick = (w: Row[], year: string) => w.filter((r) => r.kind === kind && r.year === year && r.seen >= MIN);
  let best = { loss: Infinity, money: 0, k: 0 };
  walks.forEach((w, money) => {
    const t = pick(w, '2025');
    if (t.length) KS.forEach((_, k) => {
      const loss = mean(t.map((r) => r.blended[k]));
      if (loss < best.loss) best = { loss, money, k };
    });
  });
  const test = pick(walks[best.money], '2026');
  if (!test.length) {
    console.log(kind, 'no test data');
    continue;
  }
  const plain = mean(pick(walks[0], '2026').map((r) => r.league)),
    league = mean(test.map((r) => r.league)),
    ours = mean(test.map((r) => r.blended[best.k])),
    raw = mean(test.map((r) => r.raw));
  const [lo, hi] = range(test, (r) => r.league - r.blended[best.k]);
  const bins = Map.groupBy(test, (r) => Math.min(4, Math.floor(r.p[best.k] * 10)));
  report[kind] = {
    plays: test.length,
    matches: new Set(test.map((r) => r.series)).size,
    k: KS[best.k],
    money: !!best.money,
    leagueLoss: +league.toFixed(3),
    leagueLossWithoutMoney: +plain.toFixed(3),
    teamOnlyLoss: +raw.toFixed(3),
    ourLoss: +ours.toFixed(3),
    gain: +(league - ours).toFixed(3),
    gain95: [+lo.toFixed(3), +hi.toFixed(3)]
  };
  console.log(kind, JSON.stringify(report[kind]), 'bands', [...bins.keys()].sort().join(','));
}
writeFileSync(join(DERIVED_DIR, 'evaluation.json'), JSON.stringify(report, null, 2));
