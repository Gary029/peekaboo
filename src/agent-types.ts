// The four agent types in VALORANT, checked against valorant-api.com on 25 December 2026. Add new agents here.
export const TYPES = ['Duelist', 'Initiator', 'Controller', 'Sentinel'] as const;
export type AgentType = (typeof TYPES)[number];
const OF: Record<AgentType, string> = {
  Duelist: 'hush iso jett neon phoenix raze reyna waylay yoru',
  Initiator: 'breach fade gekko kay/o skye sova tejo',
  Controller: 'astra brimstone clove harbor miks omen viper',
  Sentinel: 'chamber cypher deadlock killjoy sage veto vyse',
};
const byAgent = new Map(TYPES.flatMap((t) => OF[t].split(' ').map((a) => [a, t] as const)));
export const AGENTS = [...byAgent.keys()];
/** Null for an agent this list does not know yet. */
export const typeOf = (agent: string): AgentType | null => byAgent.get(agent) ?? null;

/** How many of each type a team brought, in the order of TYPES. Null when an agent is unknown. */
export function mixOf(agents: string[]): number[] | null {
  const types = agents.map(typeOf);
  return types.includes(null) ? null : TYPES.map((t) => types.filter((x) => x === t).length);
}

export const mixText = (mix: number[]) => TYPES.map((t, i) => [
  mix[i],
  t
] as const).filter(([n]) => n).map(([n, t]) => `${n} ${t}${n > 1 ? 's' : ''}`).join(', ');

/** `mixes`: the team's own mixes and in how many matches. `mean` and `others`: the average number of each type, for this team and for other teams on the map. */
export type TypeMix = {
  mixes: [mix: number[], matches: number][];
  matches: number;
  mean: number[];
  others: number[];
  otherMatches: number
};

export function countMixes(mine: string[][], others: string[][]): TypeMix {
  const a = mine.map(mixOf).filter((m) => m !== null), b = others.map(mixOf).filter((m) => m !== null);
  const mean = (list: number[][]) => TYPES.map((_, i) => (list.length ? +(list.reduce((s, m) => s + m[i], 0)
    / list.length).toFixed(2) : 0));
  const seen = new Map<string, number>();
  for (const m of a) seen.set(m.join(), (seen.get(m.join()) ?? 0) + 1);
  return {
    mixes: [...seen].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0])).map(([k, n]) => [
      k.split(',').map(Number), n
    ]), matches: a.length, mean: mean(a), others: mean(b), otherMatches: b.length
  };
}

const PLAN: Record<AgentType, string> = {
  Duelist: 'Duelists are made to go in first, so agree who helps whom when they rush.',
  Initiator: 'Initiators are made to find you, so do not hold the same spot every round.',
  Controller: 'Controllers are made to block your view, so agree what you do when the smokes land.',
  Sentinel: 'Sentinels are made to guard an area, so check for traps before you go in.',
};

/** One line for the coach: the type this team brings clearly more of than others, if there is one. */
export function typeAnswer(m: TypeMix, name: string): string | null {
  if (m.matches < 2 || m.otherMatches < 10) return null;
  const more = TYPES.map((t, i) => ({ t, by: m.mean[i] - m.others[i], us: m.mean[i], them: m.others[i] })).sort((
    a,
    b
  ) => b.by - a.by)[0];
  return more.by >= 0.5
    ? `${name} bring more ${more.t}s than average: ${more.us.toFixed(1)} a match, other teams ${more.them.toFixed(1)} (${m.otherMatches} line-ups). ${PLAN[more.t]}`
    : `${name} bring about the same mix of types as other teams here. Prepare for their habits below, not for the mix.`;
}
