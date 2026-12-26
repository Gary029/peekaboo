// The surprise score: how expected a choice was, from earlier matches.
type Table = Map<string, { n: number; choices: Map<string, number> }>;
const bump = (t: Table, key: string, choice: string) => {
  let row = t.get(key);
  if (!row) t.set(key, (row = { n: 0, choices: new Map() }));
  row.n++;
  row.choices.set(choice, (row.choices.get(choice) ?? 0) + 1);
};

/** Counts what each team does, and blends it with the league while the team's sample is small. */
export class Habits {
  private league: Table = new Map();
  private teams: Table = new Map();
  readonly k: number;

  constructor(k = 20) { this.k = k; }

  add(team: string, context: string, choice: string) {
    bump(this.league, context, choice);
    bump(this.teams, `${team}|${context}`, choice);
  }

  /** Chance from all teams. One spare count is kept for choices nobody has made yet, so nothing scores as impossible. */
  leagueChance(context: string, choice: string) {
    const row = this.league.get(context);
    if (!row) return 0.1;
    const kinds = row.choices.size + 1;
    return ((row.choices.get(choice) ?? 0) + 1 / kinds) / (row.n + 1);
  }

  chance(team: string, context: string, choice: string, k = this.k) {
    const row = this.teams.get(`${team}|${context}`);
    return ((row?.choices.get(choice) ?? 0) + k * this.leagueChance(context, choice)) / ((row?.n ?? 0) + k);
  }

  sample(team: string, context: string) { return this.teams.get(`${team}|${context}`)?.n ?? 0; }

  surprise(team: string, context: string, choice: string) { return -Math.log2(this.chance(team, context, choice)); }
}
