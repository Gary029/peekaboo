// Which site we go to first, and which one is the switch. From all teams' rounds: how attackers did at each site when they went together,
// and how much the number of defenders and set-ups there early changed that.
import type { LiveData } from '../pipeline/live.ts';
import type { MapData } from './data.ts';

/** Rounds and attacker wins. `few`: nobody or one defender near the site at 20 seconds. `many`: three or more. */
export type SiteCount = { all: [number, number]; few: [number, number]; many: [number, number] };
/** Three attackers near a site at `AT` seconds count as going there together. */
export const TOGETHER = 3, AT = 25, SEEN = 20;
/** Teams seldom go to such a site together, so a good result there says little. */
const RARE = 0.05;
export const share = ([n, w]: [number, number]) => (n ? w / n : 0);

export type Choice = { site: string; rare: boolean; wins: number };
/** Our sites, the best first, from all teams' rounds. What one opponent did after a plant is not used: it did not come back in later matches. */
export function rankSites(d: MapData, live: LiveData | null | undefined, map: string): Choice[] {
  const sites = d.maps[map].places.filter((p) => p.kind === 'site').map((p) => p.name).sort(), n = live?.sites?.[map] ?? {},
    total = sites.reduce((a, s) => a + (n[s]?.all[0] ?? 0), 0);
  return sites.map((site) => ({ site, rare: total > 0 && (n[site]?.all[0] ?? 0) / total < RARE, wins: n[site] ? share(n[site].all) : 0 }))
    .sort((a, b) => Number(a.rare) - Number(b.rare) || b.wins - a.wins);
}

const pct = (v: number) => `${Math.round(100 * v)}%`;
const START = ['attackers who went in together won', 'Attackers who went in together won'];
/** Why the first call goes to this site and not to the other one, in one line. `home`: the site where their habit is. */
export function siteWhy(d: MapData, live: LiveData | null | undefined, map: string, site: string, home?: string | null): string {
  const n = live?.sites?.[map] ?? {}, all = rankSites(d, live, map).filter((x) => (n[x.site]?.all[0] ?? 0) >= 50), me = all.find((x) => x.site === site), other = all.find((x) => x.site !== site && !x.rare);
  if (!me || me.rare || !other) return '';
  const a = pct(me.wins), b = pct(other.wins), close = Math.abs(me.wins - other.wins) < 0.03;
  if (me.wins >= other.wins) return `${START[0]} ${a} here, ${b} at ${other.site}${close ? ', nearly the same' : ''} (all teams).`;
  return `${home === other.site ? `their habit is at ${other.site}. ${START[1]}` : START[0]} ${a} here, ${b} at ${other.site} (all teams).`;
}
/** The numbers behind a site, for the page. */
export function siteProof(live: LiveData | null | undefined, map: string, site: string): string {
  const s = live?.sites?.[map]?.[site];
  if (!s || s.all[0] < 50) return '';
  return `All teams: when three or more attackers were near ${site} at ${AT} seconds, they won ${pct(share(s.all))} of ${s.all[0].toLocaleString('en-GB')} rounds.${s.few[0] >= 20
    && s.many[0] >= 20 ? ` With one defender or nobody there at ${SEEN} seconds: ${pct(share(s.few))}. With three or more: ${pct(share(s.many))}.` : ''}`;
}

/** Why a call says "look first": rounds with one defender or nobody at the site, without a set-up there and with two or more. */
export type LookCount = { none: [number, number]; set: [number, number] };
export const lookProof = (live: LiveData | null | undefined): string => {
  const l = live?.look;
  return l && l.none[0] >= 100 && l.set[0] >= 100 ? `Why look first: with one defender or nobody at a site, attackers won ${pct(share(l.none))} when nothing was set up there, and ${pct(share(l.set))} with two or more traps or cameras (all teams).` : '';
};
