// Shapes of the spike results.
import type { Grid } from './map-counts.ts';
import type { Round } from './types.ts';

export type SpikeRound = {
  round: Round;
  plants: number | null;
  roster: Record<string, { team: string; agent: string }> | null
};
export type SpikeMap = Grid & { near: number[]; places: { name: string; kind: string }[] };
export type SpikeInput = {
  rounds: SpikeRound[];
  maps: Record<string, SpikeMap>;
  lineups: Record<string, string[]>;
  fives: Map<string, Set<string>>
};
export type Tally = { plants: number; wins: number };
export type TeamSide = Tally & {
  rounds: number;
  sites: Record<string, Tally>;
  times?: Record<string, Record<string, Tally>>;
  cells?: Record<string, number>
};
export type SpikeAbility = {
  team: string;
  map: string;
  side: 'attack' | 'defend';
  player: string;
  agent: string;
  ability: string;
  site: string;
  n: number;
  games: number;
  rounds: number;
  otherN: number;
  others: number;
  place: string | null;
  placeN: number;
  habit: boolean
};
/** JSON-encoded team/map/side/player/agent key; rows hold site, ability, n, games, rounds, otherN, others, place, placeN, habit. */
export type SparseAbility = [string, string, number, number, number, number, number, string | null, number, boolean];
export type SpikeData = {
  all: Record<string, { advantage: Record<string, Tally>; sites: Record<string, Tally> }>;
  teams: Record<string, { attack: TeamSide; defend: TeamSide }>;
  abilities: SpikeAbility[];
  sparseAbilities?: Record<string, SparseAbility[]>;
  invalid: {
    duplicatePlants: number;
    duplicateUnknown: number;
    negativePlant: number;
    latePlant: number;
    afterEndPlant: number;
    invalidPlant: number;
    unknownEnd: number;
    afterEndUses: number;
    missingRoster: number;
    outsideGrid: number
  }
};
