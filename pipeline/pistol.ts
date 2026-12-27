// The pistol round and the two rounds after it, for each team. Pure functions, so tests can feed made-up rounds. Only counts and short round lists are published.
import type { Grid } from './map-counts.ts';
import { cellOf, turn } from './map-counts.ts';
import { ownSpawn } from '../src/cards.ts';
import { startDays } from './look-back.ts';
import type { Round } from './types.ts';

/** Team gear above this in the round after a lost pistol means they bought. Real teams are almost always far below or far above it. */
export const BOUGHT = 8000;
/** A pistol habit: seen this often, in this many pistol rounds, and this much more than others on the agent. */
export const PISTOLS = 3, OFTEN = 0.6, MORE = 0.25, OTHERS = 30;
/** Pure movement, and things dropped in the team's own spawn, give a coach nothing to answer. */
const MOVES = new Set([
  'high-gear',
  'tailwind',
  'updraft',
  'drift',
  'fast-lane',
  'refract',
  'gatecrash',
  'shrouded-step',
  'dimensional-drift'
]);
export const isPistol = (n: number) => n === 1 || n === 13;

/** Only the latest few rounds are published, as a place to start watching. The rounds behind the counts stay on this computer. */
export const WATCH = 3;

export type AfterLoss = { halves: number; win2: number; win3: number };
export type PistolUse = {
  player: string;
  agent: string;
  ability: string;
  place: number;
  n: number;
  pistols: number;
  otherN: number;
  others: number
};
export type PistolWatch = { date: string; foe: string; number: number; round: number; won: boolean };
export type PistolSide = {
  pistols: number;
  won: number;
  sites: Record<string, number>;
  uses: PistolUse[];
  watch: PistolWatch[]
};
export type PistolTeam = {
  pistols: number;
  won: number;
  afterWin: { halves: number; win2: number };
  afterLoss: { halves: number; bought: number }
};
export type PistolData = {
  all: { pistols: number; win2: number; saved: AfterLoss; bought: AfterLoss };
  teams: Record<string, PistolTeam>; sides: Record<string, PistolSide>;
};
export type PistolMap = Grid & { near: number[]; places: { name: string; kind: string; col: number; row: number }[] };
export type PistolInput = {
  /** Every valid round on any map, for results and gear. */ all: Round[];
  /** Rounds on the current versions of our maps, for places. */ current: Round[];
  maps: Record<string, PistolMap>; teams: string[]; lineups: Record<string, string[]>;
  /** `game|team` to the five who played, with their agents. */ fives: Map<string, Map<string, string>>;
  /** Which map of the series a game was. */ numbers: Map<string, number>;
};
const gameKey = (r: Round) => `${r.series}|${r.game}|${r.session}`;

export type Half = {
  team: string;
  game: string;
  date: string;
  won: boolean;
  gear: number;
  win2: boolean | null;
  win3: boolean | null
};

/** One line per team and half: who won the pistol, what they had in the next round, and who won rounds two and three. A match can end 13-0, right after round 13, so those can be missing. */
export function halvesOf(rounds: Round[]): Half[] {
  const out: Half[] = [];
  for (const rs of Map.groupBy(rounds, gameKey).values()) {
    const by = new Map(rs.map((r) => [r.round, r]));
    for (const p of [1, 13]) {
      const [a, b, c] = [by.get(p), by.get(p + 1), by.get(p + 2)];
      if (!a?.winner) continue;
      for (const team of [a.attack.team, a.defend.team]) {
        const gear = !b ? 0 : b.attack.team === team ? b.attack.loadout : b.defend.team === team ? b.defend.loadout : 0;
        out.push({
          team,
          game: a.game,
          date: a.date,
          won: a.winner === team,
          gear,
          win2: b?.winner ? b.winner === team : null,
          win3: c?.winner ? c.winner === team : null
        });
      }
    }
  }
  return out;
}

export type PistolRow = {
  team: string;
  player: string;
  agent: string;
  map: string;
  side: 'attack' | 'defend';
  game: string;
  date: string;
  keys: Set<string>
};

/** One line per player and pistol round, with every `ability|place` they used, set-up included. */
export function rowsOf(input: Pick<PistolInput, 'current' | 'maps' | 'fives'>): PistolRow[] {
  const out: PistolRow[] = [];
  for (const r of input.current) {
    const grid = input.maps[r.map];
    if (!isPistol(r.round) || !grid) continue;
    for (const side of ['attack', 'defend'] as const) for (const [player, agent] of
    input.fives.get(`${r.game}|${r[side].team}`) ?? []) {
      if (!agent) continue;
      const keys = new Set<string>();
      for (const c of r.casts) if (c.player === player && c.team === r[side].team && c.ability && (r.end === null || c.t
        <= r.end)) {
        const cell = cellOf(turn(c), grid);
        if (cell !== null && grid.near[cell] >= 0 && !MOVES.has(c.ability) && !ownSpawn(
          side,
          grid.places[grid.near[cell]].name
        )) keys.add(`${c.ability}|${grid.near[cell]}`);
      }
      out.push({
        team: r[side].team,
        player,
        agent,
        map: r.map,
        side,
        game: `${r.game}|${r.round}`,
        date: r.date,
        keys
      });
    }
  }
  return out;
}

/** What one player repeats in pistol rounds, next to others on the same agent, map and side. */
export function usesOf(mine: PistolRow[], others: PistolRow[]): Omit<PistolUse, 'player' | 'agent'>[] {
  if (mine.length < PISTOLS || others.length < OTHERS) return [];
  return [...new Set(mine.flatMap((r) => [...r.keys]))].flatMap((k) => {
    const n = mine.filter((r) => r.keys.has(k)).length, otherN = others.filter((r) => r.keys.has(k)).length;
    if (n / mine.length < OFTEN || n / mine.length - otherN / others.length < MORE) return [];
    const [ability, place] = k.split('|');
    return [{ ability, place: Number(place), n, pistols: mine.length, otherN, others: others.length }];
  });
}

export function siteOf(r: Round, grid: PistolMap): string | null {
  const cell = r.plant && r.plant.t >= 0 && r.end !== null && r.plant.t <= r.end ? cellOf(turn(r.plant), grid) : null;
  if (cell === null) return null;
  const x = (cell % grid.cols) + 0.5,
    y = Math.floor(cell / grid.cols) + 0.5,
    far = (p: { col: number; row: number }) => Math.hypot(p.col - x, p.row - y);
  return grid.places.filter((p) => p.kind === 'site').reduce((a, b) => (far(b) < far(a) ? b : a)).name;
}

export function countPistol(input: PistolInput): PistolData {
  const same = (game: string, team: string) => [
    ...(input.fives.get(`${game}|${team}`)?.keys() ?? [])
  ].filter((p) => input.lineups[team].includes(p)).length >= 3;
  const halves = halvesOf(input.all),
    rows = rowsOf(input),
    out: PistolData = {
      all: {
        pistols: 0,
        win2: 0,
        saved: { halves: 0, win2: 0, win3: 0 },
        bought: { halves: 0, win2: 0, win3: 0 }
      }, teams: {}, sides: {}
    };
  for (const h of halves) {
    if (h.won && h.win2 !== null) {
      out.all.pistols++;
      out.all.win2 += Number(h.win2);
    }
    if (h.won || h.gear <= 0 || h.win2 === null || h.win3 === null) continue; // both later rounds are needed to compare fairly
    const t = out.all[h.gear > BOUGHT ? 'bought' : 'saved'];
    t.halves++;
    t.win2 += Number(h.win2);
    t.win3 += Number(h.win3);
  }
  for (const team of input.teams) {
    const mine = halves.filter((h) => h.team === team && same(h.game, team)),
      won = mine.filter((h) => h.won),
      next = won.filter((h) => h.win2 !== null),
      lost = mine.filter((h) => !h.won && h.gear > 0);
    out.teams[team] = {
      pistols: mine.length,
      won: won.length,
      afterWin: { halves: next.length, win2: next.filter((h) => h.win2).length },
      afterLoss: { halves: lost.length, bought: lost.filter((h) => h.gear > BOUGHT).length }
    };
    for (const map of Object.keys(input.maps)) for (const side of ['attack', 'defend'] as const) {
      const list = input.current.filter((r) => r.map === map && isPistol(r.round) && r[side].team === team && r.winner
        && same(r.game, team));
      if (!list.length) continue;
      const s: PistolSide = {
        pistols: list.length,
        won: list.filter((r) => r.winner === team).length,
        sites: {},
        uses: [],
        watch: []
      };
      for (const r of list) {
        if (side === 'attack') {
          const site = siteOf(r, input.maps[map]);
          if (site) s.sites[site] = (s.sites[site] ?? 0) + 1;
        }
        s.watch.push({
          date: startDays(input.current).get(r.game)!,
          foe: r[side === 'attack' ? 'defend' : 'attack'].name,
          number: input.numbers.get(r.game) ?? 0,
          round: r.round,
          won: r.winner === team
        });
      }
      s.watch = s.watch.sort((a, b) => b.date.localeCompare(a.date) || b.number - a.number).slice(0, WATCH);
      const here = rows.filter((r) => r.map === map && r.side === side);
      for (const own of
        Map.groupBy(here.filter((r) => r.team === team && input.lineups[team].includes(r.player) && same(r.game.split(
          '|')[0], team)), (r) => `${r.player}|${r.agent}`).values()) {
        const { player, agent } = own[0];
        for (const u of usesOf(
          own,
          here.filter((r) => r.agent === agent && r.team !== team && r.player !== player)
        )) s.uses.push({ player, agent, ...u });
      }
      const gap = (u: PistolUse) => u.n / u.pistols - u.otherN / u.others;
      s.uses.sort((a, b) => gap(b) - gap(a));
      out.sides[`${team}|${map}|${side}`] = s;
    }
  }
  return out;
}
