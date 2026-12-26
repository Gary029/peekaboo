// What a coach can decide once the spike is down. Counts come from spike.json; nothing here predicts a round.
import { blended, nice, type Card } from './cards.ts';
import type { MapData } from './data.ts';
import type { SpikeAbility, SpikeData, Tally } from '../pipeline/spike-types.ts';

export type Goal = 'retake' | 'hold';
/** Fewer rounds than this are never shown as a share. */
export const ENOUGH = 15;
export type Step = { diff: number; label: string; wins: number; rounds: number };
const WORDS: Record<number, string> = {
  [-2]: '2 or more fewer',
  [-1]: '1 fewer',
  0: 'Even',
  1: '1 more',
  2: '2 or more more'
};

/** Rounds won by the defenders (retake) or attackers (hold), by how many more players they had when the spike went down. */
export function steps(advantage: Record<string, Tally> | undefined, goal: Goal): Step[] {
  const out = [-2, -1, 0, 1, 2].map((diff) => ({ diff, label: WORDS[diff], wins: 0, rounds: 0 }));
  for (const [k, t] of Object.entries(advantage ?? {})) {
    const mine = goal === 'hold' ? Number(k) : -Number(k), s = out[Math.max(-2, Math.min(2, mine)) + 2];
    s.rounds += t.plants;
    s.wins += goal === 'hold' ? t.wins : t.plants - t.wins;
  }
  return out;
}

export const share = (s: { wins: number; rounds: number }) => (s.rounds >= ENOUGH ? s.wins / s.rounds : null);

export type After = {
  player: string;
  agent: string;
  ability: string;
  n: number;
  rounds: number;
  usual: number;
  others: number;
  place: string | null;
  gap: number
};
/** The file stores the rows in a short form. */
export const allRows = (d: SpikeData): SpikeAbility[] => [
  ...d.abilities, ...Object.entries(d.sparseAbilities ?? {}).flatMap(([k, list]) => {
    const [team, map, side, player, agent] = JSON.parse(k) as [string, string, 'attack' | 'defend', string, string];
    return list.map(([site, ability, n, games, rounds, otherN, others, place, placeN, habit]) => ({
      team,
      map,
      side,
      player,
      agent,
      site,
      ability,
      n,
      games,
      rounds,
      otherN,
      others,
      place,
      placeN,
      habit
    }));
  })
];

/** The abilities a team's players use after a plant, all sites together, the ones they use more than others first. */
export function afterPlant(d: SpikeData, team: string, map: string, side: 'attack' | 'defend'): After[] {
  const rows = allRows(d).filter((a) => a.team === team && a.map === map && a.side === side), out: After[] = [];
  // Every site where this player played the agent has a row, also when the ability was never used there.
  for (const same of Map.groupBy(rows, (a) => `${a.player}|${a.agent}`).values()) {
    // A site where nobody else played this agent has nothing to compare with, so it is left out on both sides.
    for (const uses of Map.groupBy(same.filter((a) => a.others), (a) => a.ability).values()) {
      const sum = (list: Iterable<SpikeAbility>, f: 'n' | 'rounds' | 'otherN' | 'others') => [...list].reduce((
        s,
        a
      ) => s + a[f], 0);
      const n = sum(uses, 'n'), rounds = sum(uses, 'rounds'), others = sum(uses, 'others');
      // Other teams' share site by site, weighted by the sites this player really played, so both sides cover the same sites.
      const usual = rounds ? uses.reduce((s, a) => s + a.rounds * a.otherN / a.others, 0) / rounds : 0;
      if (rounds < ENOUGH || others < 50 || n < 5 || !uses.some((a) => a.games >= 2)) continue;
      const top = [...uses].sort((a, b) => b.placeN - a.placeN)[0];
      out.push({
        player: uses[0].player,
        agent: uses[0].agent,
        ability: uses[0].ability,
        n,
        rounds,
        usual,
        others,
        place: top.placeN >= n / 2 ? top.place : null,
        gap: blended(n, rounds, usual) - usual
      });
    }
  }
  return out.filter((a) => a.n / a.rounds >= 0.2).sort((a, b) => b.gap - a.gap).slice(0, 6);
}

const pct = (v: number) => `${Math.round(100 * v)}%`;

/** The plain answer at the top: one line for the coach, one for the players. */
export function decide(
  s: Step[],
  goal: Goal,
  map: string,
  top: { name: string; what: string; clear: boolean } | null
): { coach: string; player: string } {
  const even = share(s[2]), down = share(s[1]);
  const coach = even === null || down === null ? `There are too few planted rounds on ${map} to answer this.`
    : goal === 'retake'
      ? `Agree the rule before the match. On ${map}, teams won ${pct(even)} of retakes with even numbers and ${pct(down)} with one player fewer. Decide now if you still go when you are one down, or save the guns.`
      : `Trade before you plant. On ${map}, teams won ${pct(even)} after planting with even numbers and ${pct(down)} with one player fewer.`;
  const usual = top
    && `Nobody on their team has a clear habit here. The most common so far is ${top.name}'s ${top.what}, about as often as other teams use it.`;
  const player = top?.clear ? (goal === 'retake'
      ? `Expect ${top.name}'s ${top.what}. Wait for it or make them use it early, then go in together.`
      : `Expect ${top.name}'s ${top.what} when they come back to the site. Hold from a place it does not reach.`)
    : goal === 'retake'
      ? `Meet up first and go in together. ${usual ?? ''}`.trim()
      : `Hold two different angles on the spike. ${usual ?? ''}`.trim();
  return { coach, player };
}

export function spikeCard(d: MapData, map: string, a: After, goal: Goal): Card {
  const who = d.players[a.player] ?? a.player, what = nice(a.ability);
  return {
    kind: 'rehearse',
    habit: '',
    title: `${goal === 'retake' ? 'Retake' : 'Hold'} against ${who}'s ${what}`.slice(0, 80),
    detail: goal === 'retake'
      ? `Start with the spike down on ${d.maps[map].name}. One of us copies ${who} and uses ${what}${a.place
        ? ` from ${a.place}`
        : ''}. Retake five times: three even, two with one player fewer. Say "go" or "save" out loud.`
      : `Start with the spike down on ${d.maps[map].name}. One of us copies ${who} and uses ${what} to come back in. Hold five times and change one position each time.`
  };
}
