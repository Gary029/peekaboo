// Which site we go to first, and which one is the switch. From all teams' rounds: how attackers did at each site when they went together,
// and how much the number of defenders and set-ups there early changed that.
import type { LiveData } from '../pipeline/live.ts';
import type { MapData } from './data.ts';

/** Rounds and attacker wins. `few`: nobody or one defender near the site at 20 seconds. `many`: three or more. */
export type SiteCount = { all: [number, number]; few: [number, number]; many: [number, number] };
/** Three attackers near a site at `AT` seconds count as going there together. */
export const TOGETHER = 3, AT = 25, SEEN = 20;
/** A site is open when nobody or one defender is near it at `SEEN` seconds. */
export const OPEN = 1;
/** Rounds of today's five that we need, how many of them must have played, and how far above other teams a site must be (`npm run check:open`). */
export const KNOWN = 20, SAME = 4, MORE = 0.1;
/** `sites`: rounds in which the site was open for this team, and the share for all other teams. */
export type OpenCount = { rounds: number; sites: Record<string, [open: number, others: number]> };
/** Teams seldom go to such a site together, so a good result there says little. */
const RARE = 0.05;
const pct = (v: number) => `${Math.round(100 * v)}%`;
export const share = ([n, w]: [number, number]) => (n ? w / n : 0);

/** How this team guards a site early, next to other teams. It partly comes back in later matches, but attackers did not win more
 * because of it (`npm run check:open`). So it does not choose the site: it only says what to expect when we look there. */
export function guard(live: LiveData | null | undefined, team: string, map: string, site: string): { lean: 'open' | 'held' | 'same'; share: number; others: number; rounds: number } | null {
  const o = live?.open?.[`${team}|${map}`], s = o?.sites[site];
  if (!o || !s || o.rounds < KNOWN) return null;
  const share = s[0] / o.rounds, more = Number((share - s[1]).toFixed(6)); // 0.6 - 0.5 is a little less than 0.1
  return { lean: more >= MORE ? 'open' : more <= -MORE ? 'held' : 'same', share, others: s[1], rounds: o.rounds };
}
/** The same in one line for the call. */
export function guardText(live: LiveData | null | undefined, team: string, map: string, site: string): string {
  const g = guard(live, team, map, site);
  if (!g) return live?.open ? 'We have too few rounds of their five today to say how they guard it.' : '';
  const n = `one defender or nobody early in ${pct(g.share)} of ${g.rounds} rounds, other teams ${pct(g.others)}`;
  return g.lean === 'open' ? `They leave it open more than others: ${n}.` : g.lean === 'held' ? `But they guard it more than others: ${n}. Be ready to switch.` : `They guard it like other teams: ${n}.`;
}
export type Choice = { site: string; rare: boolean; wins: number };
/** Our sites, the best first, from all teams' rounds. What one opponent did after a plant is not used: it did not come back in later matches. */
export function rankSites(d: MapData, live: LiveData | null | undefined, map: string): Choice[] {
  const sites = d.maps[map].places.filter((p) => p.kind === 'site').map((p) => p.name).sort(), n = live?.sites?.[map] ?? {},
    total = sites.reduce((a, s) => a + (n[s]?.all[0] ?? 0), 0);
  return sites.map((site) => ({ site, rare: total > 0 && (n[site]?.all[0] ?? 0) / total < RARE, wins: n[site] ? share(n[site].all) : 0 }))
    .sort((a, b) => Number(a.rare) - Number(b.rare) || b.wins - a.wins);
}

const START = ['attackers who went in together won', 'Attackers who went in together won'];
/** Why the first call goes to this site and not to the other one, in one line. `home`: the site where their habit is. */
export function siteWhy(d: MapData, live: LiveData | null | undefined, map: string, site: string, home?: string | null, team = ''): string {
  const n = live?.sites?.[map] ?? {}, all = rankSites(d, live, map).filter((x) => (n[x.site]?.all[0] ?? 0) >= 50), me = all.find((x) => x.site === site), other = all.find((x) => x.site !== site && !x.rare);
  if (!me || me.rare || !other) return '';
  const a = pct(me.wins), b = pct(other.wins), close = Math.abs(me.wins - other.wins) < 0.03, theirs = team ? ` ${guardText(live, team, map, site)}` : '';
  if (me.wins >= other.wins) return `${START[0]} ${a} here, ${b} at ${other.site}${close ? ', nearly the same' : ''} (all teams).${theirs}`.trimEnd();
  return `${home === other.site ? `their habit is at ${other.site}. ${START[1]}` : START[0]} ${a} here, ${b} at ${other.site} (all teams).${theirs}`.trimEnd();
}
/** The same for the call itself: one line, with this opponent in it whenever we counted enough. */
export function siteShort(d: MapData, live: LiveData | null | undefined, map: string, site: string, home: string | null, team: string): string {
  const l = rankSites(d, live, map).filter((x) => !x.rare), me = l.find((x) => x.site === site), other = l.find((x) => x.site !== site), g = guard(live, team, map, site);
  if (!me?.wins || !other) return '';
  const start = me.wins >= other.wins ? `best over all teams (${pct(me.wins)}, ${other.site} ${pct(other.wins)})` : home === other.site ? `their habit is at ${home}` : other.wins - me.wins < 0.03 ? `nearly as good as ${other.site} over all teams`
      : `${pct(me.wins)} over all teams, less than ${other.site} (${pct(other.wins)})`,
    n = g && `one defender or nobody early in ${pct(g.share)} of ${g.rounds} rounds, others ${pct(g.others)}`;
  return !g ? `${start}. Too few of their rounds here to say more.` : g.lean === 'open' ? `${start}. They also leave it open more than others: ${n}.`
    : g.lean === 'held' ? `${start}. But they guard it more than others: ${n}.` : `${start}. They guard it as much as other teams do.`;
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
