// After a practice round: one thing to do differently. And our defence call, played with five who hold their sites.
import { Floor, SPEED, TICK, type Meet } from './bots.ts';
import { nice } from './cards.ts';
import type { MapInfo } from './data.ts';
import { holdOf, weAttack } from './match-plan.ts';
import { aboutOf, cueOf, fullAt, MANY, playRound, afterSite, siteCell, walkPlan, type Acted, type CallOrders, type CallRun, type Round, type Setup } from './round.ts';

const said = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** Our defence call: each of the five stands on the site that their job names. Null when no job names one. */
export function runOfHold(g: MapInfo, floor: Floor, o: CallOrders, call: number): CallRun | null {
  const card = o.calls[call];
  if (!card?.title || weAttack(card.title)) return null;
  const at = o.jobs.map((j) => holdOf(j.text)), some = at.find(Boolean);
  if (!some) return null;
  const spot = (n: string) => g.places.findIndex((p) => p.name === n), sites = at.map((x) => x ?? some), about = aboutOf(card.habit), from = card.title.match(/ from (.+?)(?: \(they|$)/)?.[1],
    // "Look at B Ramp early. may2 there is one player": then the round is about that player at that place.
    person = about ? null : card.detail.match(/Look at (.+?) early\. (\S+) there\b/);
  if (sites.some((x) => spot(x) < 0)) return null;
  return { call, site: '', place: -1, names: o.jobs.map((j) => j.name), agents: o.jobs.map((j) => j.agent ?? undefined), first: Math.max(0, o.jobs.findIndex((j) => j.first.includes(call))), watcher: null,
    stops: sites.map((x) => [siteCell(g, floor, spot(x))]), look: null, peek: null, casts: [],
    hold: { sites, foe: about?.player ?? (person && spot(person[1]) >= 0 ? person[2] : ''), ability: about?.ability ?? null, place: person ? spot(person[1]) : from ? spot(from) : -1, unsure: o.jobs.filter((_, i) => !at[i]).map((j) => j.name) } };
}

/** Who holds a site, and who of the others can be there first. */
function helpFor(floor: Floor, c: CallRun, round: Pick<Round, 'ourPaths'>, g: MapInfo, site: string, t: number) {
  const cell = siteCell(g, floor, g.places.findIndex((p) => p.name === site)), k = Math.round(t / TICK),
    alive = (i: number) => round.ourPaths[i].length > k,
    far = c.names.flatMap((name, i) => (c.hold!.sites[i] === site || !alive(i) ? [] : [{ name, s: Math.round(floor.apart(round.ourPaths[i][Math.min(k, round.ourPaths[i].length - 1)], cell) / SPEED) }])).sort((a, b) => a.s - b.s);
  return { there: c.names.filter((_, i) => c.hold!.sites[i] === site && alive(i)), next: far[0] as { name: string; s: number } | undefined };
}

/** What came out of a round of our defence call. Nobody shoots, so it names no winner. */
export function resultOfHold(g: MapInfo, floor: Floor, c: CallRun, round: Pick<Round, 'ourPaths' | 'theirs' | 'meets'>, name: (p: string) => string): string[] {
  // A player marked as out has a shorter path, and holds nothing.
  const here = (i: number) => round.ourPaths[i].length >= round.theirs[0].path.length;
  const h = c.hold!, cue = h.foe ? cueOf(c, round.theirs, g.near, name) : null, full = fullAt(g, floor, round.theirs), met = round.meets[0], where = g.places[h.place]?.name;
  return [`${[...new Set(h.sites)].sort().map((x) => `${said(c.names.filter((_, i) => h.sites[i] === x && here(i))) || 'Nobody'} held ${x}`).join('. ')}.`,
    ...(h.foe && h.ability ? [cue === null ? `No ${nice(h.ability)}${where ? ` from ${where}` : ''} this time.` : `${name(h.foe)}'s ${nice(h.ability)} came${where ? ` from ${where}` : ''} after ${Math.round(cue)} seconds.`] : []),
    ...(h.foe && !h.ability ? [cue === null ? `${h.foe} was not at ${where} this time.` : `${h.foe} was at ${where} after ${Math.round(cue)} seconds: one player, not the team.`] : []),
    full ? `Three of them were near ${full.site} after ${Math.round(full.t)} seconds.` : 'They were never three near one site.',
    met ? `First meeting: ${c.names[met.ours]} and ${name(round.theirs[met.theirs].player)} near ${g.places[g.near[met.cell]].name}, after ${Math.round(met.t)} seconds.` : 'Nobody met them.'];
}

type Help = (place: string, busy: string[]) => { name: string; ability: string } | null;
/** One line after a round: what to do differently next time. `help` finds who of us can hide or blind a place. */
export function nextStep(g: MapInfo, floor: Floor, c: CallRun, round: Pick<Round, 'ourPaths' | 'theirs' | 'meets'>, a: Pick<Acted, 'casts'> & Partial<Pick<Acted, 'switchAt' | 'goAt'>>, name: (p: string) => string, help: Help): string {
  if (c.hold) {
    const full = fullAt(g, floor, round.theirs);
    if (!full) return 'Stay on your sites. This round gave no reason to move.';
    const { there, next } = helpFor(floor, c, round, g, full.site, full.t);
    return `Say "three at ${full.site[0]}" after ${Math.round(full.t)} seconds. ${there.length ? `${said(there)} must stay alive` : 'Nobody holds that site'}${next ? `${there.length ? ' for ' : ', and it takes '}about ${next.s} seconds until ${next.name} is there` : ''}.`;
  }
  // Only the way in counts: not the place where we look first, and not what comes after we stand on the site.
  const all = round.meets.filter((m) => m.ours !== c.watcher?.i).sort((x, y) => x.t - y.t), from = a.switchAt ?? a.goAt ?? 0, looked = c.look?.site ?? c.peek?.at,
    onWay = all.filter((m) => m.t >= from && !afterSite(c, round, g.near, m) && ![looked, c.look?.at].includes(g.places[g.near[m.cell]].name)), here = (m: Meet) => g.places[g.near[m.cell]].name, before = all.filter((m) => !afterSite(c, round, g.near, m)),
    met = onWay[0] ?? before.find((m) => ![looked, c.look?.at].includes(here(m))), early = before[0];
  if (!met && early) { const p = g.places[g.near[early.cell]].name; return `${c.names[early.ours]} met ${name(round.theirs[early.theirs].player)} near ${p}, where we only wanted to look. Look from further away, and go as soon as you know.`; }
  if (!met && all.length) return `We were at ${c.site} before we met anybody. Stay together there: ${name(round.theirs[all[0].theirs].player)} came after ${Math.round(all[0].t)} seconds.`;
  if (!met) return `Nobody met us, so this round shows no weak place. Try ${MANY} rounds to see where they usually stand.`;
  const place = g.places[g.near[met.cell]].name, foe = name(round.theirs[met.theirs].player), us = c.names[met.ours], cast = a.casts.find((x) => x.place === place), t = Math.round(met.t);
  if (met.blind) return `The flash worked: ${foe} was blind near ${place}. Go in right behind it, before it ends.`;
  const k = Math.round(met.t / TICK), at = (i: number) => round.ourPaths[i][Math.min(k, round.ourPaths[i].length - 1)],
    mates = c.names.flatMap((_, i) => (i === met.ours || i === c.watcher?.i ? [] : [floor.apart(at(i), at(met.ours))])).sort((x, y) => x - y);
  if (mates.length && mates[0] > 3) return `${us} was alone near ${place}: the next one of us was about ${Math.round(mates[0] * 4)} m away. Go closer together, so somebody can trade.`;
  const who = help(place, cast ? [cast.name] : []);
  if (cast) return `${foe} was still near ${place} after ${cast.name}'s ${cast.ability}. ${who ? `Add ${who.name}'s ${who.ability} there` : 'Look there first'}, just before ${t} seconds.`;
  return who ? `${who.name} uses ${who.ability} at ${place} just before ${t} seconds, because ${foe} was there.` : `Look at ${place} together before ${t} seconds, because ${foe} was there and nobody of us has a smoke or a flash for it.`;
}

/** Many rounds of our defence call: which site fills first, when, and how long the ones there wait for help. */
export function tryHoldMany(s: Setup, c: CallRun, home: number, rounds = MANY) {
  const paths = walkPlan(c.stops, home, s.floor), out = { rounds: 0, tried: 0, none: 0, sites: new Map<string, { n: number; t: number[]; help: string }>() }, name = (p: string) => s.d.players[p] ?? p;
  for (let seed = 1; out.rounds < rounds && out.tried < 8 * rounds; seed++) {
    const r = playRound({ ...s, plan: paths, casts: undefined }, seed, false);
    out.tried++;
    if (c.hold!.foe && cueOf(c, r.theirs, s.g.near, name) === null) continue;
    out.rounds++;
    const full = fullAt(s.g, s.floor, r.theirs);
    if (!full) { out.none++; continue; }
    const x = out.sites.get(full.site) ?? { n: 0, t: [], help: '' };
    x.n++; x.t.push(full.t);
    if (!x.help) { const h = helpFor(s.floor, c, r, s.g, full.site, 40); x.help = h.next ? `${said(h.there) || 'Nobody'} there, ${h.next.name} next after about ${h.next.s} seconds` : said(h.there); }
    out.sites.set(full.site, x);
  }
  return { ...out, sites: [...out.sites].map(([site, x]) => ({ site, n: x.n, t: x.t.sort((a, b) => a - b)[Math.floor(x.t.length / 2)], help: x.help })).sort((a, b) => b.n - a.n) };
}

/** The place where the first meetings of many rounds happen most, with the usual second. */
export function mostMet(g: MapInfo, firsts: Meet[]): { place: string; n: number; t: number } | null {
  const by = new Map<string, number[]>();
  for (const m of firsts) { const p = g.places[g.near[m.cell]].name; by.set(p, [...(by.get(p) ?? []), m.t]); }
  const best = [...by].sort((a, b) => b[1].length - a[1].length)[0];
  return best ? { place: best[0], n: best[1].length, t: best[1].sort((a, b) => a - b)[Math.floor(best[1].length / 2)] } : null;
}
