// Is the surprise score still sound with place names and two versions of Lotus, and do rare plays come back?
// Always learns from earlier matches only. k = 20 was chosen on 2025. Usage: npm run check:watch
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { PLACES } from './places.ts';
import { PLACED } from './plays.ts';
import { ownSpawn } from '../src/cards.ts';
import { baseMap, MAPS, mapVersion, publishableMap } from './map-counts.ts';
import { chance, nameMaps, playsIn, surprise } from './watch.ts';
import type { SeriesResult } from './types.ts';

const patch = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
  === 'True').map((g) => [`${g.game_id}|${g.session}`, g.patch]));
const dir = join(DERIVED_DIR, 'rounds'), id = (r: { game: string; session: number }) => `${r.game}|${r.session}`;
const all = readdirSync(dir).flatMap((f) => (JSON.parse(readFileSync(
  join(dir, f),
  'utf8'
)) as SeriesResult).rounds.filter((r) => MAPS.includes(r.map) && patch.has(id(r)) && publishableMap(mapVersion(
  r.map,
  patch.get(id(r))!
))));
type Bag = Map<number, number>;
const total = (b: Bag) => {
  let s = 0;
  for (const v of b.values()) s += v;
  return s;
};
type Score = { n: number; league: number; ours: number; games: Map<string, number> };
const score = new Map<string, Score>(), bins = Array.from({ length: 5 }, () => ({ n: 0, said: 0, hit: 0 }));
const rare = { plays: 0, players: 0, forecast: 0, back: 0, chances: 0, backGames: 0 };
for (const m of nameMaps(all, (r) => patch.get(id(r))!)) {
  const count = PLACES[baseMap(m.map)].length,
    own = new Map<string, Bag>(),
    league = new Map<string, Bag>(),
    pending = new Map<string, Map<number, number>>();
  const bag = (map: Map<string, Bag>, k: string) => {
    let b = map.get(k);
    if (!b) map.set(k, (b = new Map()));
    return b;
  };
  for (const game of
    [...Map.groupBy(m.rounds, (r) => r.game).values()].sort((a, b) => a[0].date.localeCompare(b[0].date))) {
    const plays = game.flatMap((r) => playsIn(r, m));
    // Rare places from this player's previous match: how often are they used in this one, against the forecast then?
    for (const [key, ps] of Map.groupBy(plays, (p) => `${p.who}|${p.where}`)) {
      for (const [place, p] of pending.get(key) ?? []) {
        const hits = ps.filter((x) => x.place === place).length;
        rare.players++;
        rare.forecast += p * ps.length;
        rare.back += hits;
        rare.chances += ps.length;
        rare.backGames += Number(hits > 0);
      }
      pending.delete(key);
    }
    for (const p of plays) {
      const mine = bag(own, `${p.who}|${p.where}`), them = bag(league, p.where), n = total(mine), N = total(them);
      if (n < 15) continue;
      const base = ((them.get(p.place) ?? 0) + 0.5) / (N + 0.5 * count),
        q = chance(mine.get(p.place) ?? 0, n, them.get(p.place) ?? 0, N, count),
        gain = surprise(base) - surprise(q);
      for (const kind of
        [`all`, `${PLACED.has(p.ability) ? 'placed' : 'smokes and recon'}, ${p.side}`, `${m.map}`, `2026 only`]) {
        if (kind === '2026 only' && p.round.date < '2026') continue;
        let s = score.get(kind);
        if (!s) score.set(kind, (s = { n: 0, league: 0, ours: 0, games: new Map() }));
        s.n++;
        s.league += surprise(base);
        s.ours += surprise(q);
        s.games.set(p.round.game, (s.games.get(p.round.game) ?? 0) + gain);
      }
      for (let a = 0; a < count; a++) {
        const v = chance(mine.get(a) ?? 0, n, them.get(a) ?? 0, N, count),
          b = bins[Math.min(4, Math.floor(v * 5))];
        b.n++;
        b.said += v;
        b.hit += Number(a === p.place);
      }
      if (q < 0.06 && !ownSpawn(p.side, PLACES[baseMap(m.map)][p.place].name)) {
        rare.plays++;
        const k = `${p.who}|${p.where}`;
        let r = pending.get(k);
        if (!r) pending.set(k, (r = new Map()));
        r.set(p.place, q);
      }
    }
    for (const p of plays) {
      const a = bag(own, `${p.who}|${p.where}`), b = bag(league, p.where);
      a.set(p.place, (a.get(p.place) ?? 0) + 1);
      b.set(p.place, (b.get(p.place) ?? 0) + 1);
    }
  }
}
console.table([...score].map(([kind, s]) => ({
  kind,
  plays: s.n,
  'error vs league': `${(100 * (s.ours / s.league - 1)).toFixed(1)}%`,
  'matches better': `${Math.round(100 * [...s.games.values()].filter((v) => v > 0).length / s.games.size)}%`
})));
console.log(
  'chance given -> happened:',
  bins.map((b) => `${(100 * b.said / b.n).toFixed(0)}% -> ${(100 * b.hit / b.n).toFixed(0)}%`).join(', ')
);
const pc = (v: number) => `${(100 * v).toFixed(1)}%`;
console.log(`rare plays (under 6%): ${rare.plays}. In the next match the same place was used in ${pc(rare.back
  / rare.chances)} of plays (we had given ${pc(rare.forecast / rare.chances)}); at least once in ${pc(rare.backGames
  / rare.players)} of ${rare.players} cases`);
