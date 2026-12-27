// Boo's time and gun surprises. All input rounds here are already on a single, current map version.
import { cellOf, lineups, MAPS, mapVersion, turn } from './map-counts.ts';
import { startDays } from './look-back.ts';
import { chance, type Named, fair, roundName } from './watch.ts';
import type { Round } from './types.ts';
import { requireTiming, type GearRound } from './read-gear.ts';
import type { Band, Sample, Surprise, OperatorCase, SurprisesData } from './surprise-types.ts';

export type { GearRound } from './read-gear.ts';
export type { Band, Sample, Surprise, OperatorCase, SurprisesData } from './surprise-types.ts';

export type GearPlayer = { start: string[]; changes: { t: number; items: string[] }[] };
export type GearSeries = { schemaVersion: 2; series: string; rounds: GearRound[] };
export const BANDS = ['before start', '0-15 s', '15-30 s', '30-60 s', 'later'] as const;
export const band = (t: number): Band => t < 0 ? BANDS[0] : t < 15 ? BANDS[1] : t < 30 ? BANDS[2] : t < 60
  ? BANDS[3]
  : BANDS[4];
const PRIMARY = new Set([
  'stinger',
  'spectre',
  'bucky',
  'judge',
  'bulldog',
  'guardian',
  'phantom',
  'vandal',
  'marshal',
  'outlaw',
  'operator',
  'ares',
  'odin'
]);
const SIDEARMS = new Set(['classic', 'shorty', 'frenzy', 'ghost', 'sheriff']);
const RARE_GUNS = new Set(['operator', 'outlaw', 'marshal', 'odin', 'ares', 'judge', 'bucky']);
export const RARE = 0.06, MIN = 15, LIMIT = 10;
export const roundKey = (r: { game: string; session: number; round: number }) => `${r.game}|${r.session}|${r.round}`;
export const currentMap = (map: string, patch: string) => MAPS.includes(map) && mapVersion(map, patch) === map;

/** More than one primary (or sidearm without a primary) is ambiguous. */
export function mainGun(items: string[]): string | null {
  const primary = [...new Set(items.filter((i) => PRIMARY.has(i)))];
  if (primary.length) return primary.length === 1 ? primary[0] : null;
  const sidearms = [...new Set(items.filter((i) => SIDEARMS.has(i)))];
  return sidearms.length === 1 ? sidearms[0] : null;
}

/** A buy-end snapshot cannot establish what was owned before the start. */
export function carriedAt(p: GearPlayer | undefined, t: number): string[] | null {
  if (!p || t < 0) return null;
  let items = p.start;
  for (const c of [...p.changes].sort((a, b) => a.t - b.t)) {
    if (c.t === t) return null;
    if (c.t > t) break;
    items = c.items;
  }
  return items.filter((i) => PRIMARY.has(i) || SIDEARMS.has(i));
}

type Side = 'attack' | 'defend';
type Common = { r: Round; team: string; side: Side; player: string; agent: string };
type Use = Common & { ability: string; t: number; place: number | null; carried: string[] | null; op: boolean | null };
type Buy = Common & { gun: string };
type Metadata = { patch: string; number: number };
const context = (x: Common) => `${x.side}|${x.agent}`;
const useContext = (x: Use) => `${context(x)}|${x.ability}`;
const most = <T, >(xs: T[], choice: (x: T) => string) => {
  const groups = [...Map.groupBy(xs, choice)].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  return { what: groups[0][0], n: groups[0][1].length, total: xs.length };
};
const sample = <T, >(xs: T[], f: (x: T) => boolean): Sample => ({ n: xs.filter(f).length, total: xs.length });
const idOf = (x: Common) => `${roundKey(x.r)}|${x.player}`;

/** First use means the earliest cast even when it happened in the buy phase or outside the map grid. */
export function usesIn(r: Round, m: Named, gear: GearRound | undefined): Use[] {
  requireTiming(gear);
  const out: Use[] = [];
  for (const c of gear.firstCasts) {
    const side = c.team === r.attack.team ? 'attack' : c.team === r.defend.team ? 'defend' : null;
    if (!side) continue;
    const cell = c.position === null ? null : cellOf(turn(c.position), m.grid),
      p = gear.players[c.player],
      carried = c.t < 0 ? null : carriedAt(p, Math.round(c.t * 10) / 10);
    out.push({
      r,
      team: c.team,
      side,
      player: c.player,
      agent: c.agent,
      ability: c.ability,
      t: c.t,
      place: cell === null || m.near[cell] < 0 ? null : m.near[cell],
      carried,
      op: carried === null ? null : carried.includes('operator')
    });
  }
  return out;
}

/** Full buys only; do not guess a player's primary if the snapshot contains multiple. */
export function buysIn(r: Round, gear: GearRound | undefined, played: ReturnType<typeof lineups>): Buy[] {
  if (!gear || r.round === 1 || r.round === 13) return [];
  const out: Buy[] = [];
  for (const side of ['attack', 'defend'] as const) {
    const team = r[side].team;
    if (!gear.teams[team] || gear.teams[team].loadout < 19000) continue;
    for (const [player, agent] of played.get(`${r.game}|${team}`) ?? []) {
      const p = gear.players[player];
      if (!p || !agent) continue;
      const gun = mainGun(p.start);
      if (gun !== null) out.push({ r, team, side, player, agent, gun });
    }
  }
  return out;
}

/** Evaluate each match against the player's other matches, just as Boo's place export does. */
export function analyseMap(
  m: Named,
  gear: Map<string, GearRound>,
  teams: Record<string, string[]>,
  metadata: (r: Round) => Metadata
) {
  const played = lineups(m.rounds), uses = m.rounds.flatMap((r) => usesIn(r, m, gear.get(roundKey(r))));
  const buys = m.rounds.flatMap((r) => buysIn(r, gear.get(roundKey(r)), played));
  const byUse = Map.groupBy(uses, useContext), byBuy = Map.groupBy(buys, context);
  const lists: Record<string, Surprise[]> = {}, operator: Record<string, OperatorCase[]> = {};
  for (const [team, lineup] of Object.entries(teams)) {
    const found: Surprise[] = [], cases: OperatorCase[] = [], now = new Set(lineup);
    const entry = (
      x: Common,
      kind: 'time' | 'gun',
      q: number,
      own: Sample,
      others: Sample,
      usual: { what: string } & Sample,
      games: number
    ): Surprise => {
      const meta = metadata(x.r), u = kind === 'time' ? x as Use : null, b = kind === 'gun' ? x as Buy : null;
      return {
        id: `${kind}|${idOf(x)}${u ? `|${u.ability}` : ''}`,
        kind,
        side: x.side,
        player: x.player,
        agent: x.agent,
        ability: u?.ability ?? null,
        gun: b?.gun ?? null,
        place: u?.place ?? null,
        t: u?.t ?? null,
        carried: u?.carried ?? null,
        date: startDays(m.rounds).get(x.r.game)!,
        foe: x.r[x.side === 'attack' ? 'defend' : 'attack'].name,
        number: meta.number,
        patch: meta.patch,
        round: x.r.round,
        won: x.r.winner ? x.r.winner === team : null,
        chance: q,
        own,
        others,
        games,
        usual
      };
    };
    for (const [, pool] of byUse) {
      const mine = pool.filter((u) => u.team === team && now.has(u.player));
      for (const [, player] of Map.groupBy(mine, (u) => u.player)) {
        const withOp = player.filter((u) => u.op === true), without = player.filter((u) => u.op === false);
        const changes: OperatorCase[] = [];
        if (withOp.length >= MIN && without.length >= MIN) for (const b of BANDS) {
          const a = sample(withOp, (u) => band(u.t) === b),
            z = sample(without, (u) => band(u.t) === b),
            gap = a.n / a.total - z.n / z.total;
          if (Math.abs(gap) + 1e-12 >= 0.2) changes.push({
            side: player[0].side,
            player: player[0].player,
            agent: player[0].agent,
            ability: player[0].ability,
            band: b,
            with: a,
            without: z,
            gap
          });
        }
        changes.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
        if (changes.length) cases.push(changes[0]);
        const everyone = pool.filter((u) => u.team !== team);
        for (const [game, here] of Map.groupBy(player, (u) => u.r.game)) {
          const other = player.filter((u) => u.r.game !== game);
          if (other.length < MIN) continue;
          for (const u of here) {
            if (u.t < 0) continue; // uses in the buy phase or a pause change nothing in the round
            const own = sample(other, (o) => band(o.t) === band(u.t)),
              others = sample(everyone, (o) => band(o.t) === band(u.t));
            const q = chance(own.n, own.total, others.n, others.total, BANDS.length);
            if (q >= RARE || other.filter((o) => Math.abs(o.t - u.t) <= 10).length / other.length > RARE) continue;
            found.push(entry(
              u,
              'time',
              q,
              own,
              others,
              most(other, (o) => band(o.t)),
              new Set(other.map((o) => o.r.game)).size
            ));
          }
        }
      }
    }
    for (const [, pool] of byBuy) {
      const mine = pool.filter((b) => b.team === team && now.has(b.player)),
        everyone = pool.filter((b) => b.team !== team);
      for (const [, player] of Map.groupBy(mine, (b) => b.player)) for (const [game, here] of
        Map.groupBy(player, (b) => b.r.game)) {
        const other = player.filter((b) => b.r.game !== game);
        if (other.length < MIN) continue;
        for (const b of here) {
          if (!RARE_GUNS.has(b.gun)) continue;
          const own = sample(other, (o) => o.gun === b.gun), others = sample(everyone, (o) => o.gun === b.gun);
          const q = chance(own.n, own.total, others.n, others.total, PRIMARY.size + SIDEARMS.size);
          if (q >= RARE) continue;
          found.push(entry(
            b,
            'gun',
            q,
            own,
            others,
            most(other, (o) => o.gun),
            new Set(other.map((o) => o.r.game)).size
          ));
        }
      }
    }
    const seen = new Set<string>();
    lists[`${team}|${m.map}`] =
      fair(found.sort((a, b) => a.chance - b.chance || b.date.localeCompare(a.date) || a.id.localeCompare(b.id)).filter(
        (x) => {
          const round = x.id.split('|').slice(1, 4).join('|');
          if (seen.has(round)) return false;
          seen.add(round);
          return true;
        }), (x) => `${x.kind}|${x.player}`, LIMIT).map((x) => ({
        ...x,
        id: roundName(x.kind, x, x.ability ?? x.gun ?? '')
      }));
    operator[`${team}|${m.map}`] = cases.sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap));
  }
  return { lists, operator };
}

/** The five-case threshold applies globally, not separately to each matchup. */
export function suppressSmallOperatorSet(result: SurprisesData): void {
  result.operatorCases = Object.values(result.operator).reduce((n, cases) => n + cases.length, 0);
  if (result.operatorCases < 5) result.operator = {};
}
