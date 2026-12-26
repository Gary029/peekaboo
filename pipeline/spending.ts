// Team-round spending totals. Only aggregate counts are published.
import { MAPS, mapVersion, publishableMap } from './map-counts.ts';
import type { Round } from './types.ts';

export const MIN_SPENDING_ROUNDS = 15;
export const BANDS = ['low', 'part', 'full'] as const;
export type Band = typeof BANDS[number];
export type SpendingTally = {
  rounds: number; afterLoss: number;
  bands: Record<Band, { rounds: number; wins: number; afterLoss: number }>;
};
export type SpendingData = Record<string, { team: SpendingTally; others: SpendingTally }>;
type GameInfo = { game_id: string; session: string; title: string; session_valid: string; patch: string };

// The round extractor uses zero for a missing loadout, so zero cannot be counted reliably.
export const bandOf = (value: number): Band | null =>
  !Number.isFinite(value) || value <= 0 ? null : value < 10000 ? 'low' : value < 19000 ? 'part' : 'full';

export function currentRounds(rounds: Round[], games: GameInfo[]): Round[] {
  const info = new Map(games.filter((g) => g.title === 'val' && g.session_valid
    === 'True').map((g) => [`${g.game_id}|${g.session}`, g]));
  return rounds.filter((r) => {
    const g = info.get(`${r.game}|${r.session}`);
    if (!g || !MAPS.includes(r.map)) return false;
    const version = mapVersion(r.map, g.patch);
    return publishableMap(version) && version === r.map;
  });
}

const empty = (): SpendingTally => ({
  rounds: 0, afterLoss: 0, bands: {
    low: { rounds: 0, wins: 0, afterLoss: 0 },
    part: { rounds: 0, wins: 0, afterLoss: 0 },
    full: { rounds: 0, wins: 0, afterLoss: 0 },
  }
});
const keyOf = (r: Round, number = r.round) => JSON.stringify([r.series, r.game, r.session, r.map, number]);

/** Count each team separately; the comparison pools every other team on that map, including opponents. */
export function countSpending(rounds: Round[], teams: string[], maps: string[]): SpendingData {
  const byRound = new Map(rounds.map((r) => [keyOf(r), r]));
  const totals = new Map<string, SpendingTally>(), own = new Map<string, SpendingTally>();
  const add = (t: SpendingTally, band: Band, won: boolean, afterLoss: boolean) => {
    t.rounds++;
    t.bands[band].rounds++;
    t.bands[band].wins += Number(won);
    if (afterLoss) {
      t.afterLoss++;
      t.bands[band].afterLoss++;
    }
  };
  for (const r of rounds) {
    if (r.round === 1 || r.round === 13 || !r.attack.team || !r.defend.team || r.attack.team === r.defend.team ||
      (r.winner !== r.attack.team && r.winner !== r.defend.team)) continue;
    const previous = byRound.get(keyOf(r, r.round - 1));
    for (const [side, foe] of [[r.attack, r.defend], [r.defend, r.attack]]) {
      const band = bandOf(side.loadout);
      if (!band) continue;
      const afterLoss = !!previous && previous.winner === foe.team &&
        [previous.attack.team, previous.defend.team].includes(side.team) && [
          previous.attack.team,
          previous.defend.team
        ].includes(foe.team);
      const total = totals.get(r.map) ?? empty(), key = `${side.team}|${r.map}`, mine = own.get(key) ?? empty();
      add(total, band, r.winner === side.team, afterLoss);
      add(mine, band, r.winner === side.team, afterLoss);
      totals.set(r.map, total);
      own.set(key, mine);
    }
  }
  const out: SpendingData = {};
  for (const team of teams) for (const map of maps) {
    const mine = own.get(`${team}|${map}`) ?? empty(), all = totals.get(map) ?? empty(), others = empty();
    others.rounds = all.rounds - mine.rounds;
    others.afterLoss = all.afterLoss - mine.afterLoss;
    for (const band of BANDS) for (const field of ['rounds', 'wins', 'afterLoss'] as const) others.bands[band][field] =
      all.bands[band][field] - mine.bands[band][field];
    out[`${team}|${map}`] = { team: mine, others };
  }
  return out;
}

/** Show each share only when its own denominator meets the minimum. */
export const formatShare = (count: number, rounds: number): string => rounds < MIN_SPENDING_ROUNDS
  ? `not enough data (${rounds} rounds)` : `${count} of ${rounds} rounds (${Math.round(100 * count / rounds)}%)`;
