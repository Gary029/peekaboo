// What each player did in the rounds: kills minus deaths, big rounds, aces, last-alive rounds, and how much their place changes.
// Pure functions, so tests can feed made-up rounds. What came back in later matches: npm run export:players prints and saves it.
import type { SideName } from './map-counts.ts';
import type { Round } from './types.ts';

export type Line = {
  who: string;
  team: string;
  game: string;
  date: string;
  map: string;
  side: SideName;
  agent: string;
  net: number;
  kills: number;
  /** The first moment this player was the last one alive: how many opponents were left, and if the spike was down. */
  last: { foes: number; planted: boolean; won: boolean } | null
};

/** One line for each player of a full team. A round in which somebody died twice had a revive, so nobody is called "last alive" in it. */
export function linesOf(r: Round, players: (team: string) => Map<string, string>): Line[] {
  const kills = r.kills.filter((k) => k.t >= 0 && (r.end === null || k.t <= r.end)).sort((a, b) => a.t - b.t),
    revived = new Set(kills.map((k) => k.victim)).size !== kills.length;
  return (['attack', 'defend'] as SideName[]).flatMap((side) => {
    const team = r[side].team, five = players(team);
    if (five.size !== 5 || [...five.values()].some((a) => !a)) return [];
    const alive = new Set(five.keys());
    let foes = 5, last: { who: string; at: NonNullable<Line['last']> } | null = null;
    for (const k of kills) {
      if (k.victimTeam === team) alive.delete(k.victim); else foes--;
      if (!last && alive.size === 1 && foes > 0) last =
        { who: [...alive][0], at: { foes, planted: !!r.plant && r.plant.t <= k.t, won: r.winner === team } };
    }
    return [...five].map(([who, agent]): Line => {
      const mine = kills.filter((k) => k.killer === who && k.killerTeam === team && k.victimTeam !== team).length;
      return {
        who,
        team,
        game: r.game,
        date: r.date,
        map: r.map,
        side,
        agent,
        kills: mine,
        net: mine - kills.filter((k) => k.victim === who).length,
        last: !revived && r.winner && last?.who === who ? last.at : null
      };
    });
  });
}

/** How often all players won from the same last-alive moment. */
export function lastAliveOdds(lines: Line[]): (l: Line) => number {
  const n = new Map<string, [number, number]>(), key = (l: Line) => `${l.side}|${l.last!.foes}|${l.last!.planted}`;
  for (const l of lines) if (l.last) {
    const w = n.get(key(l)) ?? [0, 0];
    w[0]++;
    w[1] += Number(l.last.won);
    n.set(key(l), w);
  }
  return (l) => {
    const w = n.get(key(l))!;
    return w[1] / w[0];
  };
}

export type LastAlive = { tries: number; won: number; usual: number };

export function lastAlive(lines: Line[], odds: (l: Line) => number): LastAlive {
  const mine = lines.filter((l) => l.last);
  return {
    tries: mine.length,
    won: mine.filter((l) => l.last!.won).length,
    usual: mine.reduce((s, l) => s + odds(l), 0)
  };
}

/** Where a player was at one moment of a round. `like` is the map, side and agent. */
export type Stand = { who: string; team: string; date: string; like: string; place: number };
export type Varied = { rounds: number; own: number; others: number };
/** The chance that two rounds by one player show two different places. Pairs are fair with few rounds, unlike a simple count of places. */
export const different = (places: number[]) => {
  const c = new Map<number, number>();
  for (const p of places) c.set(p, (c.get(p) ?? 0) + 1);
  const n = places.length;
  return 1 - [...c.values()].reduce((s, x) => s + x * (x - 1), 0) / (n * (n - 1));
};

/** Next to players of other teams on the same map, side and agent. Situations with fewer than `few` rounds, or fewer than three others, are left out. */
export function varied(stands: Stand[], few = 10): Map<string, Varied> {
  const groups = new Map<string, { who: string; team: string; n: number; v: number }[]>(),
    out = new Map<string, Varied>();
  for (const [k, l] of Map.groupBy(stands, (s) => `${s.like}#${s.who}#${s.team}`)) if (l.length >= few) {
    const [like, who, team] = k.split('#');
    groups.set(like, [...(groups.get(like) ?? []), { who, team, n: l.length, v: different(l.map((s) => s.place)) }]);
  }
  for (const list of groups.values()) for (const m of list) {
    const rest = list.filter((x) => x.team !== m.team && x.who !== m.who), all = rest.reduce((s, x) => s + x.n, 0);
    if (rest.length < 3) continue;
    const o = out.get(m.who) ?? { rounds: 0, own: 0, others: 0 },
      n = o.rounds + m.n,
      mix = (a: number, b: number) => (a * o.rounds + b * m.n) / n;
    out.set(
      m.who,
      { rounds: n, own: mix(o.own, m.v), others: mix(o.others, rest.reduce((s, x) => s + x.v * x.n, 0) / all) }
    );
  }
  return out;
}
