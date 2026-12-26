// Shapes of the result files, and small helpers to read them.
import type { TypeMix } from './agent-types.ts';

export type Place = { name: string; kind: string; col: number; row: number };
export type MapInfo = {
  name: string;
  label: string;
  cell: number;
  cols: number;
  rows: number;
  outline: number[];
  places: Place[];
  near: number[];
  next: number[]
};
export type Tally = [rounds: number, games: number];
/** Cells and places are flat lists: id, rounds, games, id, rounds, games… */
export type Row = [team: string, map: string, side: string, player: string, agent: string, what: string, cells: number[], places: number[], total: Tally];
export type MapData = {
  minRounds: number; bands: string[]; placed: string[];
  maps: Record<string, MapInfo>;
  teams: Record<string, string>; players: Record<string, string>;
  /** Players in each team's most recent match. */
  lineup: Record<string, string[]>;
  spans: Record<string, { from: string; to: string; patches: string[] }>;
  rounds: Record<string, Tally>; agentRounds: Record<string, Tally>; playerRounds: Record<string, Tally>;
  /** Every team together, by `map|side|agent|ability`: rounds with that agent, and `place, rounds, place, rounds…` */
  league: Record<string, { rounds: number; places: number[] }>;
  abilities: Row[]; operator: Row[];
};
export const CLOUD9_GC = '3429';

/** One round to watch. `own` of `uses` counts the player's other matches; `others` is the share for other teams. */
export type WatchRound = {
  id: string; side: 'attack' | 'defend'; player: string; agent: string; ability: string; place: number; t: number;
  date: string; foe: string; number: number; patch: string; round: number; also: number[]; won: boolean;
  chance: number; own: number; uses: number; games: number; others: number; usual: number; usualShare: number;
  line: [seconds: number, chance: number][]; turn: { t: number; by: number };
};
type Won = [won: number, rounds: number];
export type WatchData = {
  rare: number;
  lists: Record<string, WatchRound[]>;
  wins: Record<string, { with: Won; without: Won }>
};

/** What a team usually does. `n` of `rounds`; `usual` is the share for other teams. */
export type UsualLine = { what: string; n: number; rounds: number; games: number; played: number; usual: number };
export type UsualPerson = UsualLine & {
  kind: 'first' | 'stand' | 'op';
  side: 'attack' | 'defend';
  player: string;
  agent: string;
  gap: number
};
export type UsualData = Record<string, {
  sites: UsualLine[];
  pace: UsualLine[];
  agents: [agent: string, matches: number][];
  matches: number;
  types: TypeMix;
  people: UsualPerson[]
}>;
export type UsualCheck =
  Record<'site' | 'pace' | 'first' | 'stand' | 'op', { tests: number; before: number; next: number; others: number }>
  & { agents: { tests: number; same: number; others: number } };
