// Map counts for one patch or one line-up. Pure functions.
import {
  addRound,
  emptyCounts,
  forMap,
  lineups,
  MAPS,
  publishableMap,
  summarise,
  type Counts,
  type Grid,
  type Uses
} from './map-counts.ts';
import type { Round } from './types.ts';

export type SliceMap = Grid & { near: number[] };
export type Tally = [number, number];
export type SliceRow = [string, string, string, string, string, string, number[], number[], Tally];
export type Slice = {
  patch: string; agents: string[] | null;
  rounds: Record<string, Tally>; agentRounds: Record<string, Tally>; playerRounds: Record<string, Tally>;
  abilities: SliceRow[]; operator: SliceRow[];
};
export type SliceFile = { version: 1; team: string; map: string; slices: Slice[] };

/** Count disjoint patch/lineup intersections on the published map grids. */
export function makeSlices(
  rounds: Round[],
  patches: Record<string, string>,
  maps: Record<string, SliceMap>,
  teams: Set<string>
): SliceFile[] {
  const grouped = new Map<string, {
    team: string;
    map: string;
    patch: string;
    agents: string[] | null;
    counts: Counts
  }>();
  const gameLineups = new Map<string, string>();
  for (const map of MAPS) {
    const mapped = rounds.filter((r) => r.map === map).map((r) => {
      const patch = patches[r.game];
      if (!patch) throw new Error(`Missing patch for game ${r.game}`);
      return forMap(r, patch);
    }).filter((r) => publishableMap(r.map));
    const played = lineups(mapped);
    for (const r of mapped) {
      const grid = maps[r.map];
      if (!grid) throw new Error(`Missing grid for ${r.map}`);
      for (const side of ['attack', 'defend'] as const) {
        const team = r[side].team;
        if (!teams.has(team)) continue;
        const unique = [...new Set(r[side].agents)].sort();
        const agents = unique.length === 5 && r[side].agents.length === 5 ? unique : null;
        const lineup = JSON.stringify(agents), gameKey = JSON.stringify([r.game, team, r.map, side]);
        if (gameLineups.has(gameKey) && gameLineups.get(gameKey)
          !== lineup) throw new Error(`Lineup changes within game ${r.game} on ${side}`);
        gameLineups.set(gameKey, lineup);
        const patch = patches[r.game], key = JSON.stringify([team, r.map, patch, agents]);
        let group = grouped.get(key);
        if (!group) grouped.set(key, (group = { team, map: r.map, patch, agents, counts: emptyCounts() }));
        addRound(group.counts, r, grid, new Set([team]), played);
      }
    }
  }
  const files = new Map<string, SliceFile>();
  for (const { team, map, patch, agents, counts } of grouped.values()) {
    const key = `${team}|${map}`;
    let file = files.get(key);
    if (!file) files.set(key, (file = { version: 1, team, map, slices: [] }));
    const totals = (m: Counts['rounds']): Record<string, Tally> => Object.fromEntries([...m].map(([k, v]) => [
      k,
      [v.rounds, v.games.size]
    ]));
    const rows = (uses: Uses): SliceRow[] => [...uses].map(([k, cells]) => {
      const [t, m, side, player, agent, what] = k.split('|'), s = summarise(cells, maps[map].near);
      return [t, m, side, player, agent, what, s.cells, s.places, s.total];
    });
    file.slices.push({
      patch,
      agents,
      rounds: totals(counts.rounds),
      agentRounds: totals(counts.agentRounds),
      playerRounds: totals(counts.playerRounds),
      abilities: rows(counts.abilities),
      operator: rows(counts.operator)
    });
  }
  return [...files.values()].sort((a, b) => a.team.localeCompare(b.team) || a.map.localeCompare(b.map));
}
