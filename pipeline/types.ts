// Shapes of a round and what happens in it.
export type Point = { x: number; y: number };
export type Cast = Point & { t: number; team: string; player: string; agent: string; ability: string };
export type Kill = {
  t: number;
  killer: string | null;
  killerTeam: string | null;
  victim: string;
  victimTeam: string;
  at: Point | null;
  from: Point | null
};
export type OpSample = Point & { t: number; team: string; player: string; agent: string };
export type Side = { team: string; name: string; loadout: number; agents: string[] };
/** One round. Times are seconds after the buy phase ends, so set-up casts have a negative time. */
export type Round = {
  series: string; session: number; game: string; map: string; date: string; round: number;
  attack: Side; defend: Side; winner: string | null; winType: string | null;
  plant: (Point & { t: number }) | null; end: number | null;
  kills: Kill[]; casts: Cast[]; operator: OpSample[];
};
export type SeriesResult = { series: string; rounds: Round[]; notes: string[] };
