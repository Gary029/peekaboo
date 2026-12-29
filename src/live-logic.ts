// Boo's answer during a round: the state, the odds and the words.
import type { Signs } from '../pipeline/live.ts';
import type { LiveData, Move } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { nice } from './cards.ts';
import type { MapData, UsualLine } from './data.ts';
import { guess, reasonText, standing, standKey, type SiteModel } from './site-model.ts';
import { afterPlant } from './spike-logic.ts';

export const MIN_LIKE = 30;
/** The seconds that have their own table. */
export const ASKED = [15, 25, 35, 45];
export type Likely = {
  site: string;
  share: number;
  n: number;
  rounds: number;
  all: number;
  rest: [site: string, share: number][]
};

/** The site that most often followed the same signs, out of the rounds with a plant. `all` also counts rounds without one. */
export function likely(table: Signs | undefined, state: string, letters: string[]): Likely | null {
  const row = table?.[state];
  if (!row) return null;
  const list = letters.map((l) => [l, row[l] ?? 0] as [string, number]).sort((a, b) => b[1] - a[1]),
    rounds = list.reduce((n, x) => n + x[1], 0);
  if (!rounds) return null;
  return {
    site: list[0][0],
    share: list[0][1] / rounds,
    n: list[0][1],
    rounds,
    all: rounds + (row['-'] ?? 0),
    rest: list.slice(1).map(([l, n]) => [l, n / rounds])
  };
}

/** What we know about the round so far. `side` is the opponent's. `near` counts their abilities by site letter. */
export type Now = {
  side: 'attack' | 'defend';
  t: number | null;
  near: Record<string, number>;
  us: number;
  them: number;
  plant: string | null;
  place: number | null;
  site: string | null;
  /** When abilities were reported. `ours` and `theirs` count players killed near a site. `sure`: they were new when they were reported. */
  seen: { letter: string; t: number | null; n: number; sure: boolean }[];
  /** Players killed near a site. */ ours: Record<string, number>;
  theirs: Record<string, number>;
  /** Opponents standing near each site, and the second it was told. It gets old fast. */ stand: Record<string, number>;
  stoodAt: number | null;
  /** They told the time as on the game's clock, which counts down. */ down?: boolean
};
export const fresh = (side: Now['side']): Now => ({
  side,
  t: null,
  near: {},
  us: 5,
  them: 5,
  plant: null,
  place: null,
  site: null,
  seen: [],
  ours: {},
  theirs: {},
  stand: {},
  stoodAt: null
});

/** Puts `n` opponents near a site. Nobody stands twice: when there are more than are alive, the others move there. */
export function putAt(now: Now, letter: string, n: number): Now {
  const stand = { ...now.stand, [letter]: Math.max(0, Math.min(now.them, n)) };
  let over = Object.values(stand).reduce((a, b) => a + b, 0) - now.them;
  for (const l of Object.keys(stand)) if (l !== letter && over > 0) {
    const less = Math.min(stand[l], over);
    stand[l] -= less;
    over -= less;
  }
  return { ...now, stand, stoodAt: now.t };
}

export const FEW = 15;
export type Told = { say: string; facts: string[]; clear: boolean };
type Sources = {
  data: MapData;
  live: LiveData;
  spike: SpikeData | null;
  team: string;
  map: string;
  model?: SiteModel | null;
  /** The sites this opponent planted at. */ sites?: UsualLine[]
};
/** The odds are the same for every opponent, and the page must say so. Mixing in an opponent's own rounds did not make them better (`npm run check:team`). */
export function whose(name: string, map: string, sites: UsualLine[] = []): string {
  const all = sites.reduce((n, s) => n + s.n, 0);
  return `These odds are from all teams, not only ${name}. ${all >= FEW
    ? `${name} on ${map} planted at ${sites.map((s) => `${s.what[0]} ${s.n}`).join(', ')} times.`
    : `We have too few plants by ${name} on ${map} to compare.`}`;
}
/** At least this share of the planted rounds, or we say that it is open. */
export const CLEAR = 0.65;
/** After a plant: this far above other teams, or it is not a habit. */
const PLANT_GAP = 0.1; // the same line as on the spike screen
const pct = (v: number) => `${Math.round(100 * v)}%`,
  clock = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
export const lettersFor = (d: MapData, map: string) => d.maps[map].places.filter((p) => p.kind
  === 'site').map((p) => p.name[0]).sort();
const letterAt = (d: MapData, m: Move, map: string) => {
  const n = d.maps[map].places[m.place].name;
  return lettersFor(d, map).find((l) => n.startsWith(`${l} `)) ?? null;
};
export const moveText = (d: MapData, map: string, m: Move) => `${d.players[m.player]
?? m.player}'s ${nice(m.ability)} at ${d.maps[map].places[m.place].name}`;
const often = (m: Move) => `${m.n} of ${m.rounds} rounds${m.rounds < FEW ? ' (few rounds)' : ''}`,
  when = (m: Move) => (m.t[2] <= 0 ? 'before the round starts' : `usually by ${clock(m.t[2])}`);

/** The table for this second. When nobody said the time, the most careful one is used. */
export function nowLikely(
  tables: Record<string, Signs> | undefined,
  state: string,
  letters: string[],
  t: number | null
): (Likely & { at: number }) | null {
  const near = t === null ? ASKED : [ASKED.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a))];
  return near.flatMap((at) => {
    const l = likely(tables?.[at], state, letters);
    return l && l.rounds >= MIN_LIKE ? [{ ...l, at }] : [];
  }).sort((a, b) => a.share - b.share)[0] ?? null;
}

/** The counts for their biggest group. Four at one site is rarer than three, and then the counts are too few. The smaller group says at least as much, so it is used. */
export function groupLikely(tables: Record<string, Signs> | undefined, full: string | null, letters: string[], t: number | null): { key: string; crowd: Likely & { at: number } } | null {
  if (!full) return null;
  for (const key of [full, ...[5, 4, 3].filter((n) => n < Number(full.slice(1))).map((n) => `${full[0]}${n}`)]) {
    const crowd = nowLikely(tables, key, letters, t);
    if (crowd) return { key, crowd };
  }
  return null;
}
type Lean = { site: string; share: number };
/** The one rule for naming a site. The first is what Boo goes by, the others are counts of the same moment. When they point somewhere else clearly enough, no site is named.
 *  `npm run check:site` tests this same function. */
export function settle(first: Lean, others: (Lean | null)[]): { clear: boolean; split: string[] } {
  const enough = first.share >= CLEAR, counted = others.filter((c): c is Lean => !!c && c.share >= CLEAR),
    against = counted.some((c) => c.site !== first.site && (c.share >= first.share || enough));
  return { clear: enough && !against, split: against ? [...new Set([first, ...counted].map((c) => c.site))] : [] };
}

/** The answer to "what is likely now?". Every number is a count of past rounds; when they do not agree, it says so. */
export function tell({ data: d, live, spike, team, map, model, sites }: Sources, now: Now): Told {
  const name = d.teams[team],
    letters = lettersFor(d, map),
    moves = live.moves[`${team}|${map}|${now.side}`] ?? [],
    weAttack = now.side === 'defend',
    facts: string[] = [];
  const count = live.alive[now.plant ? 'after' : 'before'][weAttack
    ? `${now.us}v${now.them}`
    : `${now.them}v${now.us}`];
  if (count && count[0] >= MIN_LIKE && (now.plant || now.us !== now.them)) {
    const won = weAttack ? count[1] : count[0] - count[1];
    facts.push(`${now.us} of us against ${now.them}${now.plant ? ' after the plant' : ''}: teams in our place won ${pct(
      won / count[0])} of ${count[0].toLocaleString('en-GB')} rounds (all teams, four maps).`);
  }
  const extra = facts[0] ? ` ${now.us} against ${now.them} was won ${facts[0].match(/\d+%/)![0]} of the time.` : '';
  if (now.plant) {
    const top = spike ? afterPlant(spike, team, map, now.side)[0] : undefined;
    if (top) facts.push(`${d.players[top.player]
    ?? top.player} used ${nice(top.ability)} after ${top.n} of ${top.rounds} plants${top.place
      ? `, most often at ${top.place}`
      : ''}.`);
    // Something other teams do as often is a fact below, not the headline.
    const clear = !!top && top.gap >= PLANT_GAP;
    return {
      say: clear && top ? `Expect ${d.players[top.player] ?? top.player}'s ${nice(top.ability)}${top.place
        ? ` at ${top.place}`
        : ''}.${extra}` : `I have no clear habit for ${name} after a plant.${extra}`, facts, clear
    };
  }
  const at = now.place;
  if (now.side === 'defend') {
    const letter = at !== null
      ? letters.find((l) => d.maps[map].places[at].name.startsWith(`${l} `)) ?? null
      : now.site;
    const here = moves.filter((m) => (at !== null && m.place === at) || (letter !== null && letterAt(d, m, map)
      === letter)).slice(0, 3), list = here.length ? here : at === null && letter === null ? moves.slice(0, 3) : [];
    facts.push(...list.map((m) => `${moveText(d, map, m)} (on ${nice(m.agent)}): ${often(m)}, ${when(m)}.`));
    return {
      say: list.length
        ? `${list[0].rounds < FEW
          ? 'I only have a few rounds, but look for'
          : 'Look for'} ${list.slice(0, 2).map((m) => moveText(d, map, m)).join(' and ')}.${extra}`
        : `I do not know what ${name} usually have there.${extra}`,
      facts,
      clear: list.length > 0 && list[0].rounds >= FEW
    };
  }
  // Our plan moves at three near one site, and the counts can be less sure than that: then one goes, the others wait.
  const three = Object.values(now.stand).some((x) => x >= 3) ? ' Three is the sign in our plan: send one to help, the others wait for a fourth or the spike.' : '';
  const state = letters.map((l) => Math.min(3, now.near[l] ?? 0)).join(''),
    all = nowLikely(live.signs[map], state, letters, now.t),
    own = likely(live.teams[`${team}|${map}`], state, letters);
  const group = standing(now, letters),
    told = groupLikely(live.stand?.[map], group && standKey(group, letters), letters, now.t),
    key = told?.key ?? null,
    crowd = told?.crowd ?? null,
    crowdText = crowd
      && `Their biggest group is ${key === standKey(group!, letters) ? '' : 'at least '}${key!.slice(1)} near ${key![0]}: ${crowd.site} in ${crowd.n.toLocaleString('en-GB')} of ${crowd.rounds.toLocaleString(
        'en-GB')} planted rounds like that at about ${clock(crowd.at)} (all teams).`;
  const placed = Object.values(now.stand).reduce((a, b) => a + b, 0), none = letters.filter((l) => !now.stand[l]);
  if (placed >= now.them && none.length) facts.push(`All ${now.them} are placed, and nobody is near ${none.join(' or ')} now. ${none.join(' and ')} still ${none.length > 1 ? 'have' : 'has'} a chance because teams often move before they plant.`);
  const next = (site: string | null) => moves.filter((m) => m.t[2] >= (now.t ?? 0) && m.t[1] > 5 && (site === null
    || letterAt(d, m, map) === site)).sort((a, b) => a.t[1] - b.t[1])[0];
  if (!/^0+$/.test(state) || crowd) facts.push(whose(name, d.maps[map].name, sites));
  if (own && own.rounds
    >= FEW) facts.push(`${name} themselves: ${own.site} in ${own.n} of ${own.rounds} planted rounds like this.`);
  // With positions, the model and the counts are averaged, so the answer cannot fall far below the count shown under it.
  const g = guess(model, map, now, letters, key ? (at) => {
    const c = likely(live.stand?.[map]?.[at], key, letters);
    return c && c.rounds >= MIN_LIKE ? letters.map((l) => (l === c.site ? c.share : c.rest.find((x) => x[0] === l)![1]))
      : null;
  } : undefined);
  if (g) {
    const clear = g.share >= CLEAR,
      m = next(clear ? g.site : null),
      rest = g.rest.map(([l, v]) => `${l} ${pct(v)}`).join(', ');
    const counted = [all, crowd].filter((c) => c && c.share >= CLEAR) as Likely[],
      { split, clear: sure } = settle(g, [all, crowd]),
      most = Math.max(...counted.filter((c) => c.site === g.site).map((c) => c.share), 0);
    facts.unshift(`Boo's small model${g.alone === undefined ? '' : ' and the counts together'}, if they plant: ${g.site} ${pct(g.share)}, ${rest}.${g.reasons.length
      ? ` It leaned on: ${g.reasons.map(reasonText).join(', ')}.`
      : ''}${now.t === null ? ' Say the time for a closer answer.' : ''}`);
    if (crowdText) facts.splice(1, 0, crowdText);
    if (all) facts.splice(
      1,
      0,
      `Counts to compare: ${all.site} in ${all.n.toLocaleString('en-GB')} of ${all.rounds.toLocaleString('en-GB')} planted rounds with these abilities at about ${clock(
        all.at)} (all teams). ${pct((all.all - all.rounds) / all.all)} of such rounds had no plant.`
    );
    if (m) facts.push(`${moveText(d, map, m)}: ${often(m)}, usually between ${Math.max(0, Math.round(m.t[0]))} and ${Math.round(m.t[2])} seconds in.`);
    return {
      say: split.length
        ? `The signs do not agree: ${split.join(' or ')}. Do not rotate yet.${extra}`
        : !clear && most ? `Maybe ${g.site}: ${pct(g.share)} to ${pct(most)}. Wait for one more sign.${extra}` : clear
        ? `Likely ${g.site}, about ${pct(g.share)} if they plant.${m ? ` Next, watch for ${moveText(
        d,
        map,
        m
      )}.` : ''}${extra}` : `Still open. ${g.site} is only ${pct(g.share)}, so do not rotate yet.${three}${extra}`, facts, clear: sure
    };
  }
  // Without the trained model, a told group says more than the abilities do.
  if (crowd) {
    const clear = crowd.share >= CLEAR, m = next(clear ? crowd.site : null);
    facts.unshift(`${crowdText}${now.t === null ? ' Say the time for a closer answer.' : ''} ${pct((crowd.all
      - crowd.rounds) / crowd.all)} of such rounds had no plant.`);
    if (m) facts.push(`${moveText(d, map, m)}: ${often(m)}, usually between ${Math.max(0, Math.round(m.t[0]))} and ${Math.round(m.t[2])} seconds in.`);
    return {
      say: clear ? `Likely ${crowd.site}, ${pct(crowd.share)} of planted rounds like this.${m
        ? ` Next, watch for ${moveText(d, map, m)}.`
        : ''}${extra}` : `Still open. ${crowd.site} was only ${pct(crowd.share)}, so do not rotate yet.${three}${extra}`,
      facts,
      clear
    };
  }
  if (/^0+$/.test(state) || !all) {
    const m = next(now.site) ?? next(null);
    if (m) facts.push(`${moveText(d, map, m)}: ${often(m)}, usually between ${Math.max(0, Math.round(m.t[0]))} and ${Math.round(m.t[2])} seconds in.`);
    return {
      say: `${placed ? `${letters.filter((l) => now.stand[l]).map((l) => `${now.stand[l]} of them near ${l}`).join(', ')}. ${Object.values(now.stand).some((n) => n >= 3) ? now.side === 'attack' ? 'Three or more is the sign to help there. ' : 'Three or more means that site is full. ' : ''}We have too few rounds like this for a chance.` : /^0+$/.test(state) ? 'No sign yet.' : 'Too few rounds like this to say.'}${m
        ? ` Watch for ${moveText(d, map, m)}.`
        : ''}${extra}`, facts, clear: false
    };
  }
  facts.unshift(`${all.site} in ${all.n.toLocaleString('en-GB')} of ${all.rounds.toLocaleString('en-GB')} planted rounds with these signs at about ${clock(
    all.at)} (all teams).${now.t === null ? ' Say the time for a closer answer.' : ''} ${pct((all.all - all.rounds)
    / all.all)} of such rounds had no plant.`);
  const clear = all.share >= CLEAR, m = next(clear ? all.site : null);
  if (m) facts.push(`${moveText(d, map, m)}: ${often(m)}, usually between ${Math.max(0, Math.round(m.t[0]))} and ${Math.round(m.t[2])} seconds in.`);
  return {
    say: clear ? `Likely ${all.site}, ${pct(all.share)} of planted rounds like this.${m
      ? ` Next, watch for ${moveText(d, map, m)}.`
      : ''}${extra}` : `Still open. ${all.site} was only ${pct(all.share)}, so do not rotate yet.${three}${extra}`, facts, clear
  };
}
