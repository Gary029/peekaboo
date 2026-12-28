// What to practise first, and how long. The order of the maps comes from the data; the minutes are our own suggestion, not a tested recipe.
import type { LiveData } from '../pipeline/live.ts';
import type { Card } from './cards.ts';
import { EXPECT, PLAIN, splitDo, weAttack } from './match-plan.ts';
import type { MapData } from './data.ts';
import { ENOUGH_GOOD, TRIES } from './training.ts';

export const HOURS = [1, 2, 4, 6, 10] as const;
export type MapOrder = { map: string; name: string; games: number; met: string | null; out: boolean };

/** Maps the opponent played most come first, because they are more likely to come up. */
export function mapOrder(d: MapData, live: LiveData, team: string, out: Set<string>, chosen = ''): MapOrder[] {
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
  }).filter((x) => x.games > 0 || x.map === chosen).sort((a, b) => Number(a.out) - Number(b.out) || b.games - a.games
    || a.name.localeCompare(b.name));
}

export type Block = {
  minutes: number;
  what: string;
  how: string;
  done: string;
  kind: 'watch' | 'walk' | 'run' | 'pistol' | 'scrim' | 'talk'
};
/** How often the copying side does it: 7 of 10, or 9 of 10 when they do it in most rounds. The other tries come without it. */
const SHOW = 7, SURE_SHOW = 9;
/** Ten tries of our own calls: what the copying side shows, how often, and what counts as done. */
export function callDrills(calls: Card[], most: (c: Card) => boolean = () => false, /** False when we have no rounds of theirs here: then Boo has nothing to read out. */ script = true): Block[] {
  const l = calls.filter((c) => c.title.trim());
  return l.map((c, i) => {
    const what = c.title.replace(/ \((?:they|we) \w+\)$/, '').replace(/ on (?:attack|defence)$/, ''), n = c.detail.includes(EXPECT) || most(c) ? SURE_SHOW : SHOW, plain = c.habit.startsWith(PLAIN), no = splitDo(c.detail)[1];
    return { kind: 'run', minutes: 0, what: `Call ${i + 1}: ${what}, ${TRIES} tries`,
      how: plain ? `Two or three teammates ${weAttack(c.title) ? 'defend' : 'attack'} and choose a site in secret.${script ? ' Boo reads the script to them only.' : ' We have none of their rounds here, so Boo has no script: the coach tells them what to do.'}`
        : `Two or three teammates copy it in ${n} tries and leave it out in ${TRIES - n}. ${script ? 'Only Boo and they' : 'Only they'} know which. Stop a try once the choice is made, and start again: under a minute each.`,
      done: `We said early what we saw, and did the right half of the call in ${ENOUGH_GOOD} of ${TRIES}.${no && !plain ? ` Without it, that is: ${no}` : ''}` };
  });
}
const prep = (map: string, calls: number, drills: Block[] = []): Block[] => [
  {
    kind: 'watch',
    minutes: 10,
    what: `Watch ${map}`,
    how: 'The coach shows two or three rounds for each call, and our last game against them if there is one. No more.',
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
  ...drills.length ? drills.map((b, i) => ({ ...b, minutes: Math.floor(25 / drills.length) + Number(i < 25 % drills.length) })) : [{
    kind: 'run' as const,
    minutes: 25,
    what: `Run their round ${TRIES} times`,
    how: 'Two or three teammates copy the opponent. Boo reads the script to them only. The others do not know what comes.',
    done: `Our answer works in ${ENOUGH_GOOD} of ${TRIES} tries. If not, change the answer, not the players.`
  }],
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
export function practicePlan(hours: number, maps: MapOrder[], map: string, calls: Card[], most?: (c: Card) => boolean, script = true): {
  hour: number;
  blocks: Block[]
}[] {
  const drills = callDrills(calls, most, script), open = maps.find((m) => m.map === map), pool = maps.filter((m) => m !== open && (!m.out || maps.every((x) => x.out))),
    names = [...(open ? [open] : []), ...pool].slice(0, 3).map((m) => m.name), here = open?.name;
  // The number of calls is only known for the map that is open.
  const steps: Block[][] = names.flatMap((n) => [prep(n, n === here ? drills.length : 0, n === here ? drills : []), scrim(n, false)]);
  for (let i = 0; names.length && steps.length < hours; i++) steps.push(scrim(names[i % names.length], true));
  return steps.slice(0, hours).map((blocks, i) => ({ hour: i + 1, blocks }));
}

export const scrims = (plan: { blocks: Block[] }[]) => plan.flatMap((x) => x.blocks).filter((b) => b.kind
  === 'scrim').length;
