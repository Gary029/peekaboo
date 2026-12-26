// Turns a round into choices that can be counted.
import type { Point, Round } from './types.ts';

/** One thing a team chose to do in a round, as a category that can be counted. */
export type Play = {
  kind: 'attack' | 'fight' | 'setup' | 'operator';
  team: string;
  context: string;
  choice: string;
  series: string;
  game: string;
  round: number;
  t: number
};

/** Abilities that are placed and stay, which a defender sets up before the attack arrives. */
export const PLACED = new Set([
  'trapwire',
  'spycam',
  'cyber-cage',
  'alarmbot',
  'turret',
  'nanoswarm',
  'trademark',
  'sonic-sensor',
  'barrier-mesh',
  'gravnet',
  'arc-rose',
  'shear',
  'razorvine'
]);

/** Joins points closer than `reach` into groups, so plants fall into sites without naming them by hand. */
export function groupPlants(points: Point[], reach = 700, minShare = 0.03): Point[] {
  const left = new Set(points.map((_, i) => i)), groups: Point[][] = [];
  while (left.size) {
    const first = left.values().next().value!;
    left.delete(first);
    const queue = [first], group: Point[] = [];
    while (queue.length) {
      const p = points[queue.pop()!];
      group.push(p);
      for (const j of left) if (Math.hypot(points[j].x - p.x, points[j].y - p.y) < reach) {
        left.delete(j);
        queue.push(j);
      }
    }
    if (group.length >= points.length * minShare) groups.push(group);
  }
  const mean = (g: Point[]) => ({
    x: Math.round(g.reduce((s, p) => s + p.x, 0) / g.length),
    y: Math.round(g.reduce((s, p) => s + p.y, 0) / g.length)
  });
  return groups.map(mean).sort((a, b) => a.x - b.x || a.y - b.y);
}

/** Splits a map into areas. Starts from far-apart points, so the result is the same on every run. */
export function makeAreas(points: Point[], count: number): Point[] {
  if (points.length <= count) return points;
  const d = (a: Point, b: Point) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  let centres = [points[0]];
  const near = points.map((p) => d(p, centres[0]));
  while (centres.length < count) {
    const far = near.indexOf(Math.max(...near));
    centres.push(points[far]);
    points.forEach((p, i) => { near[i] = Math.min(near[i], d(p, points[far])); });
  }
  for (let step = 0; step < 25; step++) {
    const sum = centres.map(() => ({ x: 0, y: 0, n: 0 }));
    for (const p of points) {
      const s = sum[nearest(p, centres)];
      s.x += p.x;
      s.y += p.y;
      s.n++;
    }
    centres = sum.map((s, i) => (s.n ? { x: Math.round(s.x / s.n), y: Math.round(s.y / s.n) } : centres[i]));
  }
  return centres;
}

export const nearest = (p: Point, centres: Point[]) => {
  let best = 0, dist = Infinity;
  centres.forEach((c, i) => {
    const v = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
    if (v < dist) {
      dist = v;
      best = i;
    }
  });
  return best;
};

export type MapShape = { sites: Point[]; areas: Point[] };
const thin = <T, >(a: T[], max: number) => (a.length <= max ? a : Array.from(
  { length: max },
  (_, i) => a[Math.floor((i * a.length) / max)]
));

export function learnMaps(rounds: Round[], areaCount = 12): Map<string, MapShape> {
  const byMap = Map.groupBy(rounds, (r) => r.map);
  return new Map([...byMap].map(([map, rs]) => [
    map, {
      sites: groupPlants(thin(rs.flatMap((r) => (r.plant ? [r.plant] : [])), 1500)),
      areas: makeAreas(
        thin(rs.flatMap((r) => r.kills.flatMap((k) => [k.at, k.from].filter((p) => p !== null))), 6000),
        areaCount
      ),
    }
  ]));
}

export const timeBand = (t: number) => (t < 35 ? 'early' : t < 65 ? 'middle' : 'late');
/** Money is the team's gear value when the buy phase ends. */
export const moneyBand = (loadout: number) => (loadout < 10000 ? 'low' : loadout < 19000 ? 'part' : 'full');

export function playsOf(r: Round, shape: MapShape, withMoney = false): Play[] {
  const out: Play[] = [];
  const add = (kind: Play['kind'], side: 'attack' | 'defend', detail: string, choice: string, t: number) => out.push({
    kind, team: r[side].team, choice, t, series: r.series, game: r.game, round: r.round,
    context: [kind, r.map, side, detail, withMoney ? moneyBand(r[side].loadout) : ''].join('|'),
  });
  add(
    'attack',
    'attack',
    '',
    r.plant ? `site${nearest(r.plant, shape.sites)}-${timeBand(r.plant.t)}` : 'no plant',
    r.plant?.t ?? r.end ?? 0
  );
  const first = r.kills.find((k) => k.at && k.killer);
  if (first) for (const side of ['attack', 'defend'] as const) add(
    'fight',
    side,
    '',
    `area${nearest(first.at!, shape.areas)}`,
    first.t
  );
  const placed = new Set<string>();
  for (const c of r.casts) {
    const key = `${c.agent} ${c.ability}`;
    if (c.team !== r.defend.team || c.t > 5 || !PLACED.has(c.ability) || placed.has(key)) continue;
    placed.add(key);
    add('setup', 'defend', key, `area${nearest(c, shape.areas)}`, c.t);
  }
  const op = r.operator.find((o) => o.team === r.defend.team && o.t >= 5);
  if (op) add('operator', 'defend', '', `area${nearest(op, shape.areas)}`, op.t);
  return out;
}
