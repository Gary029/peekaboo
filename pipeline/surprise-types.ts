// Shapes of Boo's unusual times and guns.
export type Band = 'before start' | '0-15 s' | '15-30 s' | '30-60 s' | 'later';
export type Sample = { n: number; total: number };
export type Surprise = {
  id: string; kind: 'time' | 'gun'; side: 'attack' | 'defend'; player: string; agent: string;
  ability: string | null; gun: string | null; place: number | null; t: number | null; carried: string[] | null;
  date: string; foe: string; number: number; patch: string; round: number; won: boolean | null;
  chance: number; own: Sample; others: Sample; games: number; usual: { what: string } & Sample;
};
export type OperatorCase = {
  side: 'attack' | 'defend';
  player: string;
  agent: string;
  ability: string;
  band: Band;
  with: Sample;
  without: Sample;
  gap: number
};
export type SurprisesData = {
  rare: number;
  bands: readonly string[];
  lists: Record<string, Surprise[]>;
  operator: Record<string, OperatorCase[]>;
  operatorCases: number
};
