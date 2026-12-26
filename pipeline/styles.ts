// Playstyle: how a player or a team differs from others who play the same agent, map and side. Pure functions, so tests can feed made-up rounds.
import type { SideName } from './map-counts.ts';
import type { Round } from './types.ts';

export type StyleMetric = 'first' | 'op' | 'uses' | 'setup' | 'net' | 'big';
/** One number for one player or team in one round. `like` names what it is compared with. `weight` is the part of a round it stands for. */
export type Mark = {
  metric: StyleMetric;
  who: string;
  team: string;
  like: string;
  value: number;
  weight: number;
  game: string;
  date: string
};
/** Abilities placed before the round or used before this many seconds are set-up. Survival, and for teams
 * early first kills, fast plants, quick trades and all abilities, were tried too. They came back too little in later matches, so they are left out. */
export const SETUP = 15;

/** `players` are the five who played this match on a team, with their agents. */
export function marksOf(r: Round, players: (team: string) => Map<string, string>): { players: Mark[]; teams: Mark[] } {
  const out = { players: [] as Mark[], teams: [] as Mark[] };
  const first = r.kills.filter((k) => k.t >= 0 && k.killer && k.killerTeam !== k.victimTeam).sort((a, b) => a.t
    - b.t)[0];
  for (const side of ['attack', 'defend'] as SideName[]) {
    const team = r[side].team,
      holds = new Set(r.operator.filter((o) => o.team === team && o.t >= 0).map((o) => o.player));
    const five = players(team);
    if (five.size !== 5 || [...five.values()].some((a) => !a)) continue;
    const used = (p: string, until: number) => new Set(r.casts.filter((c) => c.team === team && c.player === p
      && c.ability && c.t < until && (r.end === null || c.t <= r.end)).map((c) => c.ability)).size;
    const base = `${r.map}|${side}`,
      mark = (metric: StyleMetric, who: string, like: string, value: number, weight = 1): Mark => ({
        metric,
        who,
        team,
        like,
        value,
        weight,
        game: r.game,
        date: r.date
      });
    for (const [p, agent] of five) {
      const like = `${base}|${agent}`;
      out.players.push(
        mark('first', p, like, Number(!!first && (first.killer === p || first.victim === p))),
        mark('op', p, base, Number(holds.has(p))),
        mark('uses', p, like, used(p, Infinity))
      );
      // A team is compared agent by agent too, so its picks alone do not make it look different.
      out.teams.push(mark('setup', team, like, used(p, SETUP), 0.2));
    }
    out.teams.push(mark('op', team, base, Number(holds.size > 0)));
  }
  return out;
}

/** `base`: how many rounds of others stand behind the comparison. */
export type Style = {
  metric: StyleMetric;
  rounds: number;
  games: number;
  mean: number;
  others: number;
  base: number;
  gap: number
};
type Sum = { n: number; sum: number };

/** Every subject's own average next to the average of others in the same situations. Others are other teams, without the same player's rounds for an earlier team.
 * Situations with fewer than `few` marks by others are left out. */
export function styles(marks: Mark[], few = 50): Map<string, Style[]> {
  const sums = new Map<string, Sum>(), out = new Map<string, Style[]>(), none = { n: 0, sum: 0 };
  const add = (k: string, v: number) => {
    const s = sums.get(k) ?? { n: 0, sum: 0 };
    s.n++;
    s.sum += v;
    sums.set(k, s);
  };
  for (const m of marks) {
    const k = `${m.metric}|${m.like}`;
    add(k, m.value);
    add(`${k}|team ${m.team}`, m.value);
    add(`${k}|who ${m.who}`, m.value);
    add(`${k}|both ${m.team} ${m.who}`, m.value);
  }
  for (const [who, mine] of Map.groupBy(marks, (m) => m.who)) out.set(
    who,
    [...Map.groupBy(mine, (m) => m.metric)].flatMap(([metric, list]) => {
      let n = 0, sum = 0, other = 0;
      const games = new Set<string>(), base = new Map<string, number>();
      for (const m of list) {
        const k = `${metric}|${m.like}`,
          at = (x: string) => sums.get(k + x) ?? none,
          a = at(''),
          t = at(`|team ${m.team}`),
          w = at(`|who ${who}`),
          b = at(`|both ${m.team} ${who}`);
        const left = a.n - t.n - w.n + b.n;
        if (left < few) continue;
        n += m.weight;
        sum += m.value * m.weight;
        other += (m.weight * (a.sum - t.sum - w.sum + b.sum)) / left;
        games.add(m.game);
        base.set(m.like, left * m.weight);
      }
      return n ? [
        {
          metric,
          rounds: Math.round(n),
          games: games.size,
          mean: sum / n,
          others: other / n,
          base: Math.round([...base.values()].reduce((x, y) => x + y, 0)),
          gap: ((sum - other) / n) * (n / (n + 40))
        }
      ] : [];
    })
  );
  return out;
}
