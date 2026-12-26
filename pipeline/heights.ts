// Ground height for the 3D map. Pure functions.
import type { Grid } from './map-counts.ts';

/** Ground height of every floor square in metres above the lowest one: the middle value of where players stood.
 * Squares with fewer than `min` samples take the average of their neighbours, spreading outwards. */
export function groundHeights(
  g: Pick<Grid, 'cols' | 'rows'>,
  floor: number[],
  samples: Map<number, number[]>,
  min = 4
): (number | null)[] {
  const out = new Array<number | null>(g.cols * g.rows).fill(null), open = new Set(floor);
  for (const c of floor) {
    const s = samples.get(c);
    if (s && s.length >= min) out[c] = s.sort((a, b) => a - b)[s.length >> 1];
  }
  const around = (c: number) => [
    c % g.cols ? c - 1 : -1,
    c % g.cols < g.cols - 1 ? c + 1 : -1,
    c - g.cols,
    c + g.cols
  ].filter((n) => open.has(n) && out[n] !== null);
  for (let left = floor.filter((c) => out[c] === null); left.length;) {
    const next = left.flatMap((c) => {
      const n = around(c);
      return n.length ? [[c, n.reduce((s, x) => s + out[x]!, 0) / n.length] as const] : [];
    });
    if (!next.length) {
      const all = out.filter((v) => v !== null).sort((a, b) => a - b),
        mid = all[all.length >> 1] ?? 0;
      for (const c of left) out[c] = mid;
      break;
    }
    for (const [c, v] of next) out[c] = v;
    left = left.filter((c) => out[c] === null);
  }
  const low = Math.min(...out.filter((v) => v !== null));
  return out.map((v) => (v === null ? null : Math.round((v - low) / 10) / 10));
}
