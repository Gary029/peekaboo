// Loads map counts for one patch or line-up when they are needed.
import type { Slice, SliceFile } from '../pipeline/slices.ts';

const comparePatch = (a: string, b: string) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  return (x[0] - y[0]) || ((x[1] ?? 0) - (y[1] ?? 0));
};

export function filterSlices(
  file: SliceFile,
  patch: string,
  lineup: string
): Pick<Slice, 'rounds' | 'agentRounds' | 'playerRounds' | 'abilities' | 'operator'> {
  const out: Pick<Slice, 'rounds' | 'agentRounds' | 'playerRounds' | 'abilities' | 'operator'> = {
    rounds: {},
    agentRounds: {},
    playerRounds: {},
    abilities: [],
    operator: []
  };
  for (const slice of file.slices) {
    if ((patch && comparePatch(slice.patch, patch) < 0) || (lineup && slice.agents?.join('|') !== lineup)) continue;
    for (const kind of ['rounds', 'agentRounds', 'playerRounds'] as const) for (const [key, count] of
      Object.entries(slice[kind])) {
      const total = out[kind][key] ??= [0, 0];
      total[0] += count[0];
      total[1] += count[1];
    }
    out.abilities.push(...slice.abilities);
    out.operator.push(...slice.operator);
  }
  return out;
}

export function sliceChoices(file: SliceFile, side: string): {
  patches: string[];
  lineups: { key: string; agents: string[]; rounds: number }[]
} {
  const patches = new Set<string>(), lineups = new Map<string, { key: string; agents: string[]; rounds: number }>();
  for (const slice of file.slices) {
    const rounds = slice.rounds[`${file.team}|${file.map}|${side}`]?.[0] ?? 0;
    if (!rounds) continue;
    patches.add(slice.patch);
    if (slice.agents) {
      const key = slice.agents.join('|'), choice = lineups.get(key) ?? { key, agents: slice.agents, rounds: 0 };
      choice.rounds += rounds;
      lineups.set(key, choice);
    }
  }
  return {
    patches: [...patches].sort(comparePatch),
    lineups: [...lineups.values()].sort((a, b) => b.rounds - a.rounds || a.key.localeCompare(b.key))
  };
}
