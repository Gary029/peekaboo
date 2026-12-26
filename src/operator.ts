// Who holds the Operator, on which agent, in which part of the round and from where.
import type { Row, Tally } from './data.ts';

export type Holder = {
  player: string;
  agent: string;
  rounds: number;
  /** One entry for each part of the round: in how many rounds, and the place seen most. */
  bands: { n: number; place: number; at: number }[]
};
const FEW = 3; // fewer rounds than this in every part is not worth a line

/** Players with an Operator on one side of one map, the most frequent first. A player on two agents gets two lines. */
export function holders(
  d: { operator: Row[]; playerRounds: Record<string, Tally> },
  base: string,
  bands: number,
  minRounds: number
): Holder[] {
  const found = new Map<string, Holder>();
  for (const [team, map, side, player, agent, band, , places, [n]] of d.operator) {
    if (`${team}|${map}|${side}` !== base || player === '*') continue;
    const rounds = d.playerRounds[`${base}|${player}|${agent}`]?.[0] ?? 0;
    if (rounds < minRounds) continue;
    let h = found.get(`${player}|${agent}`);
    if (!h) found.set(`${player}|${agent}`, h = {
      player,
      agent,
      rounds,
      bands: Array.from({ length: bands }, () => ({ n: 0, place: -1, at: 0 }))
    });
    const b = h.bands[Number(band)];
    b.n = n;
    for (let i = 0; i < places.length; i += 3) if (places[i + 1] > b.at) [b.place, b.at] = [places[i], places[i + 1]];
  }
  const most = (h: Holder) => Math.max(...h.bands.map((b) => b.n));
  return [...found.values()].filter((h) => most(h) >= FEW).sort((a, b) => most(b) / b.rounds - most(a) / a.rounds);
}
