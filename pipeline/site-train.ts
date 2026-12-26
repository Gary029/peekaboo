// Learns the weights for src/site-model.ts. Pure functions.
import { chances, partsOf, RECENT, STAND_FOR, standParts, type SiteModel } from '../src/site-model.ts';
import { ASKED } from '../src/live-logic.ts';
import { cellOf, turn } from './map-counts.ts';
import { letterOf, lettersOf, liveRound } from './live.ts';
import type { PistolMap } from './pistol.ts';
import type { Near } from './stand.ts';
import type { Round } from './types.ts';

/** Smaller holds the weights closer to zero. Chosen on older matches only. */
export const C = 0.3;
export type Row = {
  game: string; date: string; map: string; t: number; x: number[]; y: number; state: string;
  /** Attackers near each site: now, STAND_FOR seconds ago and ten seconds ago. */ stand?: [now: number[], before: number[], old: number[]]
};
/** What a person could have told: everybody, or only the biggest group. */
export const biggest = (n: number[]) => {
  const k = n.indexOf(Math.max(...n));
  return n.map((v, i) => (i === k ? v : 0));
};

/** One row for each round with a plant and each second that somebody could ask, using only what had happened by then. */
export function rowsOf(r: Round, m: PistolMap, near?: Near): Row[] {
  const letters = lettersOf(m), live = liveRound(r, m);
  if (!live.site) return [];
  const at = (p: { x: number; y: number } | null) => {
    const k = p && cellOf(turn(p as never), m);
    return k === null || m.near[k] < 0 ? null : letterOf(m.places[m.near[k]].name, letters);
  };
  const kills = r.kills.filter((k) => k.t >= 0).map((k) => ({
    t: k.t,
    them: k.victimTeam === r.attack.team,
    letter: at(k.at)
  }));
  return ASKED.filter((t) => live.plant! > t && (r.end === null || r.end > t)).map((t) => {
    const signs = letters.map((l) => {
      const uses = live.uses.filter((u) => u.letter === l && u.t <= t),
        dead = kills.filter((k) => k.t <= t && k.letter === l),
        many = (u: typeof uses) => new Set(u.map((x) => x.key)).size;
      return {
        near: many(uses),
        recent: many(uses.filter((u) => u.t > t - RECENT)),
        attackers: dead.filter((k) => k.them).length,
        defenders: dead.filter((k) => !k.them).length
      };
    });
    return {
      game: r.game,
      date: r.date,
      map: r.map,
      t,
      x: signs.flatMap(partsOf),
      y: letters.indexOf(live.site!),
      state: signs.map((s) => Math.min(3, s.near)).join(''), ...(near && {
        stand: [
          near(r, t),
          near(r, t - STAND_FOR),
          near(r, t - 10)
        ] as Row['stand']
      })
    };
  });
}

/** Solves A x = b for a symmetric positive matrix. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length, L = A.map((r) => r.slice()), x = b.slice();
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < j; k++) for (let i = j; i < n; i++) L[i][j] -= L[i][k] * L[j][k];
    const d = Math.sqrt(L[j][j]);
    for (let i = j; i < n; i++) L[i][j] /= d;
  }
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < i; k++) x[i] -= L[i][k] * x[k];
    x[i] /= L[i][i];
  }
  for (let i = n - 1; i >= 0; i--) {
    for (let k = i + 1; k < n; k++) x[i] -= L[k][i] * x[k];
    x[i] /= L[i][i];
  }
  return x;
}

/** Multinomial logistic regression with a ridge penalty, by Newton's method. */
export function fit(rows: { x: number[]; y: number }[], sites: number, c = C): number[][] {
  const d = rows[0].x.length + 1,
    w = Array.from({ length: sites }, () => Array<number>(d).fill(0)),
    ridge = (i: number) => (i === d - 1 ? 1e-4 : 1 / c);
  for (let step = 0; step < 25; step++) {
    const g = Array<number>(sites * d).fill(0),
      H = Array.from({ length: sites * d }, () => Array<number>(sites * d).fill(0));
    for (const { x, y } of rows) {
      const p = chances(w, x), on: [number, number][] = [];
      x.forEach((v, i) => { if (v) on.push([i, v]); });
      on.push([d - 1, 1]);
      for (let a = 0; a < sites; a++) for (const [i, v] of on) {
        g[a * d + i] += (p[a] - +(a === y)) * v;
        for (let b = 0; b < sites; b++) {
          const k = p[a] * (+(a === b) - p[b]) * v;
          for (const [j, u] of on) H[a * d + i][b * d + j] += k * u;
        }
      }
    }
    for (let a = 0; a < sites; a++) for (let i = 0; i < d; i++) {
      g[a * d + i] += ridge(i) * w[a][i];
      H[a * d + i][a * d + i] += ridge(i);
    }
    const move = solve(H, g);
    move.forEach((v, k) => { w[Math.floor(k / d)][k % d] -= v; });
    if (Math.max(...move.map(Math.abs)) < 1e-6) break;
  }
  return w;
}

export const MIN_ROWS = 100;
const tidy = (w: number[][]) => w.map((r) => r.map((v) => +v.toFixed(4)));
/** The second set of weights learns from three reports of each moment: everybody, only the biggest group, and that group ten seconds ago.
 *  So it expects reports to be short and a little old. This mix was chosen on older matches only. */
export const reports = (l: Row[]) => l.flatMap((r) => (r.stand ? [
  r.stand[0],
  biggest(r.stand[0]),
  biggest(r.stand[2])
].map((n) => ({ x: [...r.x, ...n.flatMap(standParts)], y: r.y })) : []));

export function train(rows: Row[], maps: Record<string, PistolMap>): SiteModel {
  return Object.fromEntries(Object.entries(maps).flatMap(([map, m]) => {
    const looks = ASKED.flatMap((t) => {
      const l = rows.filter((r) => r.map === map && r.t === t);
      const told = reports(l);
      return l.length < MIN_ROWS ? [] : [
        [
          t,
          {
            letters: lettersOf(m), w: tidy(fit(l, lettersOf(m).length)), ...(told.length && {
              p: tidy(fit(
                told,
                lettersOf(m).length,
                C / 3
              ))
            })
          }
        ] as const
      ];
    });
    return looks.length ? [[map, Object.fromEntries(looks)]] : [];
  }));
}
