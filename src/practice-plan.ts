// What to practise first, and how long. The order of the maps comes from the data; the minutes are our own suggestion, not a tested recipe.
import type { LiveData } from '../pipeline/live.ts';
import type { MapData } from './data.ts';
import { ENOUGH_GOOD, TRIES } from './training.ts';

export const HOURS = [1, 2, 4, 6, 10] as const;
export type MapOrder = { map: string; name: string; games: number; met: string | null; out: boolean };

/** Maps the opponent played most come first, because they are more likely to come up. */
export function mapOrder(d: MapData, live: LiveData, team: string, out: Set<string>): MapOrder[] {
  return Object.keys(d.maps).filter((m) => !m.includes('-before-')).map((map) => {
    const games = Math.max(...(['attack', 'defend'] as const).map((s) => d.rounds[`${team}|${map}|${s}`]?.[1] ?? 0)),
      m = live.meetings[team]?.find((x) => x.map === map);
    return {
      map,
      name: d.maps[map].name,
      games,
      met: m ? `${m.us > m.them ? 'We won' : 'We lost'} ${m.us}-${m.them}` : null,
      out: out.has(map)
    };
  }).filter((x) => x.games > 0).sort((a, b) => Number(a.out) - Number(b.out) || b.games - a.games
    || a.name.localeCompare(b.name));
}

export type Block = {
  minutes: number;
  what: string;
  how: string;
  done: string;
  kind: 'watch' | 'walk' | 'run' | 'pistol' | 'scrim' | 'talk'
};
const prep = (map: string, calls: number): Block[] => [
  {
    kind: 'watch',
    minutes: 10,
    what: `Watch ${map}`,
    how: 'The coach shows our last game and two or three rounds for each call. No more.',
    done: 'Every player can say the calls in their own words.'
  },
  {
    kind: 'walk',
    minutes: 10,
    what: 'Walk through it',
    how: `Custom game, no time limit. Go to ${calls
      ? `each place of the ${calls === 1 ? 'call' : `${calls} calls`}`
      : 'the places in its match plan'} and try the answer slowly.`,
    done: 'Everyone knows where they stand and who leads.'
  },
  {
    kind: 'run',
    minutes: 25,
    what: `Run their round ${TRIES} times`,
    how: 'Two or three teammates copy the opponent. Boo reads the script to them only. The others do not know what comes.',
    done: `Our answer works in ${ENOUGH_GOOD} of ${TRIES} tries. If not, change the answer, not the players.`
  },
  {
    kind: 'pistol',
    minutes: 10,
    what: 'Pistol round, 5 times',
    how: 'Three on their usual side, two with something else. Then play the next round too.',
    done: 'We have one plan for the pistol and one for the round after it.'
  },
  {
    kind: 'talk',
    minutes: 5,
    what: 'Choose',
    how: 'Keep the calls that worked. Drop the rest.',
    done: 'At most three calls are left.'
  },
];
const scrim = (map: string, again: boolean): Block[] => [
  {
    kind: 'scrim',
    minutes: 50,
    what: `${again ? 'One more scrim' : 'One scrim'} on ${map}`,
    how: 'Play our own game. Use a call only when the moment comes up.',
    done: 'We noticed each moment, even when the answer failed.'
  },
  {
    kind: 'talk',
    minutes: 10,
    what: 'Talk about two rounds',
    how: 'One that worked and one that did not.',
    done: 'One change, written in the plan.'
  },
];

/** Hours of one hour each: prepare the map that is open, then play it, then the maps they played most. */
export function practicePlan(hours: number, maps: MapOrder[], map: string, calls: number): {
  hour: number;
  blocks: Block[]
}[] {
  const open = maps.find((m) => m.map === map), pool = maps.filter((m) => m !== open && (!m.out || maps.every((x) => x.out))),
    names = [...(open ? [open] : []), ...pool].slice(0, 3).map((m) => m.name), here = open?.name;
  // The number of calls is only known for the map that is open.
  const steps: Block[][] = names.flatMap((n) => [prep(n, n === here ? calls : 0), scrim(n, false)]);
  for (let i = 0; names.length && steps.length < hours; i++) steps.push(scrim(names[i % names.length], true));
  return steps.slice(0, hours).map((blocks, i) => ({ hour: i + 1, blocks }));
}

export const scrims = (plan: { blocks: Block[] }[]) => plan.flatMap((x) => x.blocks).filter((b) => b.kind
  === 'scrim').length;
