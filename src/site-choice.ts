// Which site we go to first, and which one is the switch. From all teams' rounds: how attackers did at each site when they went together,
// and how much the number of defenders there early changed that. Then what this opponent does after a plant.
import type { LiveData } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { CLOUD9_GC, type MapData } from './data.ts';
import { siteFacts } from './sites.ts';

/** Rounds and attacker wins. `few`: nobody or one defender near the site at 20 seconds. `many`: three or more. */
export type SiteCount = { all: [number, number]; few: [number, number]; many: [number, number] };
/** Three attackers near a site at `AT` seconds count as going there together. */
export const TOGETHER = 3, AT = 25, SEEN = 20;
/** Teams seldom go to such a site together, so a good result there says little. */
const RARE = 0.05, FACT = 0.1;
export const share = ([n, w]: [number, number]) => (n ? w / n : 0);

export type Choice = { site: string; rare: boolean; wins: number; strong: boolean | null; ours: boolean | null };
/** Our sites, the best first. An opponent's clear result after a plant moves a site by ten points, and so does our own. */
export function rankSites(d: MapData, live: LiveData | null | undefined, spike: SpikeData | null | undefined, team: string, map: string): Choice[] {
  const sites = d.maps[map].places.filter((p) => p.kind === 'site').map((p) => p.name).sort(), n = live?.sites?.[map] ?? {},
    total = sites.reduce((a, s) => a + (n[s]?.all[0] ?? 0), 0), theirs = siteFacts(spike, team, map, 'defend'), own = siteFacts(spike, CLOUD9_GC, map, 'attack');
  const worth = (c: Choice) => c.wins - (c.strong === null ? 0 : c.strong ? FACT : -FACT) + (c.ours === null ? 0 : c.ours ? FACT : -FACT) - (c.rare ? 1 : 0);
  return sites.map((site) => ({
    site, rare: total > 0 && (n[site]?.all[0] ?? 0) / total < RARE, wins: n[site] ? share(n[site].all) : 0,
    strong: theirs.find((f) => f.site === site)?.strong ?? null, ours: own.find((f) => f.site === site)?.strong ?? null
  })).sort((a, b) => worth(b) - worth(a));
}

const pct = (v: number) => `${Math.round(100 * v)}%`;
/** The numbers behind a site, for the page. */
export function siteProof(live: LiveData | null | undefined, map: string, site: string): string {
  const s = live?.sites?.[map]?.[site];
  if (!s || s.all[0] < 50) return '';
  return `All teams: when three or more attackers were near ${site} at ${AT} seconds, they won ${pct(share(s.all))} of ${s.all[0].toLocaleString('en-GB')} rounds.${s.few[0] >= 20
    && s.many[0] >= 20 ? ` With one defender or nobody there at ${SEEN} seconds: ${pct(share(s.few))}. With three or more: ${pct(share(s.many))}.` : ''}`;
}
