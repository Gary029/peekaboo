// What to show when we have few rounds of an opponent: their players on other maps, and what players of their agents often do here.
import { DEFENCE_ONLY, findHabits, nice, ownSpawn, type Habit } from './cards.ts';
import type { MapData } from './data.ts';

/** Clear habits of the same players on the other maps. */
export const elsewhere = (d: MapData, team: string, map: string): Habit[] => Object.keys(d.maps).filter((m) => m !== map
  && !m.includes('-before-')).flatMap((m) => findHabits(d, team, m)).sort((a, b) => b.gap - a.gap);

const SHARE = 0.25, ROUNDS = 150;
/** The agent a player used most on this map, or on any map when there is nothing here. */
function agentOf(d: MapData, team: string, map: string, player: string): string | null {
  const here = new Map<string, number>(), all = new Map<string, number>();
  for (const [k, [n]] of Object.entries(d.playerRounds)) {
    const [t, m, , p, a] = k.split('|');
    if (t !== team || p !== player || !a) continue;
    all.set(a, (all.get(a) ?? 0) + n);
    if (m === map) here.set(a, (here.get(a) ?? 0) + n);
  }
  return [...(here.size ? here : all)].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
/** Not about this team: the place players of an agent use most for an ability on this map, for the agents this team plays. */
export function manyDo(d: MapData, team: string, map: string): Habit[] {
  const placed = new Set(d.placed), out: Habit[] = [], seen = new Set<string>();
  for (const player of d.lineup[team] ?? []) {
    const agent = agentOf(d, team, map, player);
    if (!agent || seen.has(agent)) continue;
    seen.add(agent);
    for (const side of ['defend', 'attack'] as const) {
      const found: Habit[] = [];
      for (const [k, l] of Object.entries(d.league)) {
        const [m, s, a, ability] = k.split('|');
        if (m !== map || s !== side || a !== agent || l.rounds < ROUNDS || !(placed.has(ability) || DEFENCE_ONLY.has(ability))) continue;
        for (let i = 0; i < l.places.length; i += 2) if (l.places[i + 1] / l.rounds >= SHARE
          && !ownSpawn(side, d.maps[map].places[l.places[i]].name)) found.push({
          id: ['many', team, map, side, player, agent, ability, l.places[i]].join('|'), team, map, side,
          player: `Many ${nice(agent)} players`, agent, ability, place: l.places[i], n: l.places[i + 1], rounds: l.rounds,
          games: 0, played: 0, usual: 0, others: 0, gap: 0
        });
      }
      const top = found.sort((a, b) => b.n / b.rounds - a.n / a.rounds)[0];
      if (top) out.push(top);
    }
  }
  return out.sort((a, b) => b.n / b.rounds - a.n / a.rounds);
}
export const isMany = (h: Pick<Habit, 'id'>) => h.id.startsWith('many|');
export function manyProof(d: MapData, h: Habit): string {
  const player = h.id.split('|')[4];
  return `Not a habit of this team. ${d.players[player] ?? player} plays ${nice(h.agent)}, and all ${nice(h.agent)} players in our data did this in ${Math.round(100 * h.n / h.rounds)}% of ${h.rounds.toLocaleString('en-GB')} rounds.`;
}
