// Where a call is played: the site a place belongs to, how rounds ended there, and which site each of us holds.
import type { SpikeData } from '../pipeline/spike-types.ts';
import { typeOf } from './agent-types.ts';
import { CLOUD9_GC, type MapData } from './data.ts';

type Spot = { col: number; row: number };
const far = (a: Spot, b: Spot) => Math.hypot(a.col - b.col, a.row - b.row);
/** The sites of a map, nearest to a place first. */
export const sitesFrom = (d: MapData, map: string, place: number): string[] => {
  const p = d.maps[map].places;
  return p.filter((x) => x.kind === 'site').sort((a, b) => far(a, p[place]) - far(b, p[place])).map((x) => x.name);
};
/** "A Lobby" belongs to A Site. A place without a letter belongs to the nearest site. */
export const siteOfPlace = (d: MapData, map: string, place: number): string => {
  const name = d.maps[map].places[place].name;
  return d.maps[map].places.find((x) => x.kind === 'site' && name.startsWith(`${x.name[0]} `))?.name ?? sitesFrom(d, map, place)[0];
};

/** The site a text sends us to: "Go to A Site", or in a coach's own words "hit B" or "opens B". */
export const siteIn = (text: string): string | null => {
  const m = text.match(/\b(?:go to|take) ([A-C]) Site\b/i) ?? text.match(/\b([A-C]) Site\b/)
    ?? text.match(/\b(?:go|to|hit|take|at|on|opens?|rush|onto|into) ([A-C])\b/);
  return m ? `${m[1].toUpperCase()} Site` : null;
};

/** After a plant at one site, this opponent won clearly more or fewer rounds than other teams. */
export type SiteFact = { site: string; wins: number; plants: number; usual: number; strong: boolean };
const PLANTS = 10, GAP = 0.2;
/** `side` is what the opponent does: they planted (attack), or they had to win the site back (defend). */
export function siteFacts(spike: SpikeData | null | undefined, team: string, map: string, side: 'attack' | 'defend'): SiteFact[] {
  const mine = spike?.teams[`${team}|${map}`]?.[side].sites ?? {}, all = spike?.all[map]?.sites ?? {};
  return Object.entries(mine).flatMap(([site, t]) => {
    const a = all[site];
    if (!a?.plants || t.plants < PLANTS) return [];
    const usual = side === 'attack' ? a.wins / a.plants : 1 - a.wins / a.plants, gap = t.wins / t.plants - usual;
    return Math.abs(gap) >= GAP ? [{ site, wins: t.wins, plants: t.plants, usual, strong: gap > 0 }] : [];
  }).sort((a, b) => Math.abs(b.wins / b.plants - b.usual) - Math.abs(a.wins / a.plants - a.usual));
}
export const factText = (f: SiteFact, side: 'attack' | 'defend') => `${side === 'attack' ? 'After planting' : 'After a plant against them'} at ${f.site} they won ${f.wins} of ${f.plants} rounds (all teams: ${Math.round(100 * f.usual)}%).`;

/** Which site each of us holds on defence: where they used their abilities most in our own rounds, with nobody missing from a site. */
export function posts(d: MapData, map: string, five: { player: string; agent: string | null }[]): Record<string, string> {
  const sites = d.maps[map].places.filter((x) => x.kind === 'site').map((x) => x.name).sort();
  const share = five.map((p) => {
    const n = Object.fromEntries(sites.map((s) => [s, 0]));
    for (const r of d.abilities) if (r[0] === CLOUD9_GC && r[1] === map && r[2] === 'defend' && r[3] === p.player && r[4] === p.agent)
      for (let i = 0; i < r[7].length; i += 3) n[siteOfPlace(d, map, r[7][i])] += r[7][i + 1];
    const all = Object.values(n).reduce((a, b) => a + b, 0);
    return sites.map((s) => (all ? n[s] / all : 0));
  });
  const max = Math.ceil(five.length / sites.length);
  let best: number[] = [], top = -1;
  const place = (at: number[], sum: number) => {
    if (at.length === five.length) {
      const count = sites.map((_, i) => at.filter((x) => x === i).length);
      if (sum > top && count.every((n) => n >= 1 && n <= max)) [best, top] = [at, sum];
      return;
    }
    for (let i = 0; i < sites.length; i++) place([...at, i], sum + share[at.length][i]
      // Two players of one kind on a site leave the other site without it.
      - (at.some((x, k) => x === i && five[k].agent && five[at.length].agent && typeOf(five[k].agent!) === typeOf(five[at.length].agent!)) ? 0.05 : 0));
  };
  place([], 0);
  return Object.fromEntries(five.map((p, i) => [p.player, sites[best[i]]]));
}
