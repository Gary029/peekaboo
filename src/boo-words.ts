// What a sentence names: a site, a player, an agent, an ability, a side, a number. The trained model sees only a mark for each,
// so it learns "who trades [teammate]" once and not once per name.
import type { MapData } from './data.ts';
import { CLOUD9_GC } from './data.ts';
import { abilityKind } from './ability-kinds.ts';
import { typeOf } from './agent-types.ts';
import { nice } from './cards.ts';
import { mended } from './listen.ts';
import { SMOKES, splitDo, weAttack, type Job } from './match-plan.ts';
import type { Orders } from './player-side.ts';
import { siteIn } from './sites.ts';
import { letterOfText, slang } from './slang.ts';

const plain = (s: string) => ` ${mended(s).toLowerCase().replace(/\b(who|what|where|when|how|that|it|he|she|there)[’']?s\b/g, '$1 is').replace(/[’']re\b/g, ' are')
  .replace(/[’']ve\b/g, ' have').replace(/[’']m\b/g, ' am').replace(/[’']ll\b/g, ' will').replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
/** "Jazzyk1ns" and "jazzy kins" are one name. */
const name = (s: string) => s.toLowerCase().replace(/1/g, 'i').replace(/0/g, 'o').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/[^a-z]/g, '');
const near = (a: string, b: string): boolean => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  // Two letters the wrong way round, as in "sarei", count as one mistake too.
  return (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)) || a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
};
/** Real words that are one letter away from a name. */
const COMMON_WORD = new Set(['their', 'there', 'these', 'then', 'them', 'they', 'meta', 'serie', 'june', 'tune']);
/** Where a name is in the words: [first word, number of words]. One wrong letter is fine in a long name, and so is a short form. */
function find(words: string[], who: string): [number, number] | null {
  const n = name(who);
  if (n.length < 3) return null;
  for (const size of [3, 2, 1]) for (let i = 0; i + size <= words.length; i++) {
    const w = name(words.slice(i, i + size).join(''));
    if (w === n || w === `${n}s` || (n.length >= 5 && w.length >= 4 && w === n.slice(0, -1)) || (n.length >= 6 && w.length >= 6 && near(w, n)) || (size === 1 && n.length === 5 && w.length >= 4 && w[0] === n[0] && !COMMON_WORD.has(w) && near(w, n)) || (size === 1 && n.length === 6 && w.length === 5 && w.slice(0, 2) === n.slice(0, 2) && !COMMON_WORD.has(w) && near(w, n)) || (size === 1 && w.length >= 4 && w.length <= 6 && n.length >= 6 && n.startsWith(w.slice(0, 4)))) return [i, size];
  }
  return null;
}
const SHORT: [RegExp, string][] = [[/\bcam(?:era)?s?\b/, 'spycam'], [/\b(?:trips?|trip ?wires?|trap ?wires?)\b/, 'trapwire'], [/\bcages?\b/, 'cyber-cage'], [/\bprowl(?:ers?|s)?\b/, 'prowler'],
  [/(?<!shock )\bdarts?\b|\brecon\b/, 'recon-bolt'], [/\b(?:nades?|moll(?:ys?|ies)|swarms?|swarm grenades?|nanos?)\b/, 'nanoswarm'], [/\b(?:poison|clouds?|orb smoke)\b/, 'poison-cloud'], [/\bdrones?\b/, 'owl-drone'],
  [/\bshock\w*\b/, 'shock-bolt'], [/\b(?:alarm ?bots?|bots?)\b/, 'alarmbot'], [/\bturrets?\b/, 'turret'], [/\b(?:toxic|screen|viper wall)\b/, 'toxic-screen'], [/\bhaunts?\b/, 'haunt'], [/\bvines?\b/, 'razorvine'],
  [/\brose\b/, 'arc-rose'], [/\bcurve ?balls?\b/, 'curveball'], [/\b(?:tp|teleports?)\b/, 'shrouded-step'], [/\b(?:slides?|sprint)\b/, 'high-gear']];
const KIND: [RegExp, (a: string) => boolean][] = [[/\bwalls?\w*\b/, (a) => abilityKind(a) === 'wall'], [/\bsmok\w*\b/, (a) => SMOKES.has(a)], [/\bflash\w*\b|\bblinds?\b/, (a) => abilityKind(a) === 'flash'],
  [/\btraps?\b|\bset ?ups?\b/, (a) => abilityKind(a) === 'trap'], [/\bscout\w*\b|\bscans?\b/, (a) => abilityKind(a) === 'scout']];

export type Heard = {
  /** The sentence in plain words. */ t: string; /** The same with a mark for each name, for the model. */ marked: string;
  site: string | null; letter: string | null; place: number | null; /** Every place in the sentence. */ spots: number[]; side: 'attack' | 'defend' | null; call: number | null; count: [number, number] | null;
  mate: Job | null; foe: string | null; /** An agent, and who plays it. */ agent: string | null; type: string | null;
  /** Abilities that the words can mean, the closest first. */ things: string[]; /** Those said by name, not only by kind. */ named: string[]
};
const EVERY = (d: MapData) => [...new Set(d.abilities.map((r) => r[5]))].sort((a, b) => b.length - a.length);
/** The names of the places, the longest first. "Sewer" is enough for "A Short (Sewer)", and so is the last word when only one place has it. */
const COMMON = new Set(['back', 'site', 'spawn', 'bottom', 'drop', 'door', 'doors', 'main', 'long', 'short', 'link', 'lobby']);
function placeNames(d: MapData, map: string): { i: number; n: string }[] {
  const all = d.maps[map].places.map((p, i) => ({ i, name: p.name, n: p.name.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim() })).filter((p) => !/ (?:site|spawn)$/.test(p.n)),
    tail = (n: string) => n.split(' ').at(-1)!, extra = all.filter((p) => { const w = tail(p.n); return w !== p.n && w.length > 3 && !COMMON.has(w) && all.filter((x) => tail(x.n) === w).length === 1; });
  return [...all.filter((p) => p.n.length > 3), ...all.flatMap((p) => (p.name.includes('(') ? [{ i: p.i, n: p.name.replace(/ *\(.*/, '').toLowerCase() }] : [])), ...extra.map((p) => ({ i: p.i, n: tail(p.n) }))]
    .map(({ i, n }) => ({ i, n })).sort((a, b) => b.n.length - a.n.length);
}
export function listen(d: MapData, o: Orders, said: string, me: string): Heard {
  const mine = o.jobs.find((j) => j.player === me), t = slang(plain(said), mine?.name).replace(/ not [abc](?: site)?(?= (?:go |its |it is )?(?:[bc]\b|a(?: site)? $))/, '').replace(/ (?:rather than|instead of) (?:going |to )?[abc](?: site)?(?= )/, ''), words = t.trim().split(' '), mark = [...words];
  const take = (who: string, as: string) => { const at = find(words, who); if (!at) return false; for (let k = 0; k < at[1]; k++) mark[at[0] + k] = k ? '' : as; return true; };
  // The name of their team means "they".
  for (const x of (d.teams[o.team] ?? '').split(' ').filter((y) => y.length > 4)) { const i = words.indexOf(x.toLowerCase()); if (i >= 0) mark[i] = 'they'; }
  const foe = (d.lineup[o.team] ?? []).find((p) => take(d.players[p] ?? p, 'xfoe')) ?? null, others = o.jobs.filter((j) => j !== mine);
  let mate = others.find((j) => take(j.name, 'xmate')) ?? null, agent: string | null = null;
  const theirs = new Set(d.abilities.filter((r) => r[0] === o.team && r[1] === o.map).map((r) => r[4]));
  for (const a of new Set(d.abilities.map((r) => r[4]))) {
    const i = words.findIndex((w) => w === a || w === `${a}s`);
    if (i < 0) continue;
    agent = a;
    const our = others.find((j) => j.agent === a), my = mine?.agent === a, before = words.slice(Math.max(0, i - 2), i);
    const theirOnly = before.some((w) => ['their', 'enemy', 'they'].includes(w)) || (theirs.has(a) && !our && !my), ourOnly = !theirOnly && (before.some((w) => ['our', 'my'].includes(w)) || !theirs.has(a));
    mark[i] = theirOnly ? 'xfoe' : my ? 'xself' : ourOnly ? 'xmate' : 'xagent';
    if (!theirOnly && our) mate ??= our;
  }
  // Abilities: the full name first, then short names, then the kind.
  const all = EVERY(d), full = all.filter((a) => t.includes(` ${nice(a).toLowerCase().replace(/[^a-z ]/g, ' ')}`)), short = SHORT.filter(([r]) => r.test(t)).map(([, a]) => a),
    kinds = KIND.filter(([r]) => r.test(t)).flatMap(([, f]) => all.filter(f)), things = [...new Set([...full, ...short, ...kinds])];
  // Whose ability it is says a lot about the question: "haunt timing" is about us, "turret spot" about them.
  const ourTools = new Set(o.jobs.flatMap((j) => ownAbilities(d, j))), theirTools = new Set(d.abilities.filter((r) => r[0] === o.team && r[1] === o.map).map((r) => r[5])),
    whose = (a: string) => (ourTools.has(a) === theirTools.has(a) ? 'xability' : ourTools.has(a) ? 'xours' : 'xtheirs');
  for (const a of full) take(nice(a), whose(a));
  if (!full.length) for (const [r, a] of SHORT) { const w = t.match(r)?.[0].split(' ')[0], i = w ? mark.indexOf(w) : -1; if (i >= 0) mark[i] = whose(a); }
  // "Not call 1, call 2": the one they do not mean is left out.
  const meant = t.replace(/\b(?:not|no) (?:the )?(?:call (?:one|two|three|[1-3])|(?:first|second|third) (?:call|one))\b(?=.*\b(?:call|first|second|third)\b)/, '');
  const letter = letterOfText(t) ?? t.match(/\b(d|e) (?:site|main|long)\b/)?.[1].toUpperCase() ?? null, sites = d.maps[o.map].places.filter((p) => p.kind === 'site').map((p) => p.name),
    places = placeNames(d, o.map), heardAt = places.filter((p) => t.includes(` ${p.n} `)), spots = heardAt.filter((p, k) => !heardAt.slice(0, k).some((x) => x.n.includes(p.n))).map((p) => p.i).filter((x, k, l) => l.indexOf(x) === k),
    place = spots[0] ?? null, call = meant.match(/\bcall (?:number )?(one|two|three|to|too|[1-3])\b|\b(first|second|third|1st|2nd|3rd) (?:att?ac?k )?(?:call|one|option|strat|play)\b/)
      ?? meant.match(/\b(?:option|number|plan) (one|two|three|[1-3])\b/);
  const num: Record<string, number> = { one: 1, two: 2, to: 2, too: 2, three: 3, first: 1, second: 2, third: 3, '1st': 1, '2nd': 2, '3rd': 3, four: 4, five: 5 },
    c = t.match(/\b([1-5]|one|two|three|four|five) ?(?:of us )?(?:v|vs|versus|on|against) ?([1-5]|one|two|three|four|five)\b/), n = (x: string) => num[x] ?? Number(x);
  // "They have 5 alive and we have 3", "theyre 5 left im 1": numbers without "against".
  const left = t.match(/\bthey (?:are |have |got |still have )?(?:still )?([1-5]|one|two|three|four|five)\b(?! (?:rounds?|times?|seconds?)).{0,24}?\b(?:we|i) (?:are |am |have |got |only have )?(?:just |only )?([1-5]|one|two|three|four|five)\b(?! (?:rounds?|times?|seconds?))/),
    right = t.match(/\b(?:we|i) (?:are |am |have |got )?(?:just |only )?([1-5]|one|two|three|four|five)\b(?! (?:rounds?|times?|seconds?)).{0,24}?\bthey (?:are |have |got |still have )?(?:still )?([1-5]|one|two|three|four|five)\b(?! (?:rounds?|times?|seconds?))/);
  // "Three of them walk in and it is just me".
  const lone = /\b(?:just|only|it is) me\b|\bi am (?:all )?alone\b/.test(t) ? t.match(/\b(two|three|four|five|[2-5]) (?:of them|of their|players|enemies)\b/) : null;
  if (letter) { const l = letter.toLowerCase(), i = l === 'a' ? words.findIndex((w, k) => w === 'a' && letterOfText(` ${words.slice(Math.max(0, k - 1), k + 2).join(' ')} `) === 'A') : words.indexOf(l); if (i >= 0) mark[i] = 'xsite'; }
  if (place !== null) take(heardAt[0].n.replace(/^[abc] /, ''), 'xplace');
  // "Where does Evv dart from on defence?": then they defend, so we attack.
  const them = (foe || /\b(?:they|their|them)\b/.test(t) || mark.includes('xfoe')) && !/\b(?:we|i|my|our|us|me)\b/.test(t) ? /\bon (?:pistol |eco )?attack\b|\battack pistol\b/.test(t) ? 'defend' : /\bon (?:pistol |eco )?defen[cs]e\b|\bdefen[cs]e pistol\b/.test(t) ? 'attack' : null : null;
  // "How do I stop them taking A": they come, so we defend.
  const stopThem = /\b(?:stop|keep) (?:them|her|him|it) (?:from )?(?:tak|com|gett|push|hitt|plant|rush|enter)\w*/.test(t);
  const attack = /\b(?:we|i|us) (?:are |am )?(?:on |to )?(?:attack|go|hit|push|execute|entry)\w*|\bour attack\b|\bthey (?:are )?(?:on )?defen|\bon (?:the )?(?:attack|hit|exec\w*|entry)\b|\b(?:for|on|in|before|during) (?:an? |the |our |my |this )?(?:[abc] )?(?:site )?(?:hit|exec\w*|entry|take)\b|\b(?:for|on) (?:a |the |our )?[abc] go\b|\bmy (?:slide|entry|dash)\b|\bwhen we (?:get|enter|come)\b/.test(t) && !/\bthey (?:are )?(?:on )?attack/.test(t),
    defend = /\b(?:we|i|us) (?:are |am )?(?:on )?(?:defen|hold|anchor)\w*|\bthey (?:are )?(?:on )?(?:attack|hit|rush|push|come)\w*|\bon defen[cs]e\b|\bdefen[cs]e\b/.test(t);
  // "Where do I go on defence": the side by its name counts more than the word "go".
  const byName = (r: string) => new RegExp(`\\b(?:on|in|for|during|our|my) (?:the )?${r}`).test(t) && !new RegExp(`\\bthey (?:are |play |start )?(?:on )?${r}`).test(t),
    onDefence = byName('defen'), onAttack = byName('attack'), named = onDefence === onAttack ? null : onDefence ? 'defend' : 'attack';
  // "On the A Site call": the call that goes there.
  const goes = t.match(/\bthe ([abc]) (?:site )?(?:call|one|play)\b|\b([abc]) site (?:call|play)\b/), goesTo = goes ? o.calls.findIndex((x) => weAttack(x.title) && siteIn(splitDo(x.detail)[0]) === `${(goes[1] ?? goes[2]).toUpperCase()} Site`) + 1 : 0;
  return {
    t, marked: mark.filter(Boolean).map((w) => (c && c[0].split(' ').includes(w) ? 'xnumber' : w)).join(' '), letter, site: sites.find((s) => s[0] === letter) ?? siteIn(said), place, spots,
    side: stopThem ? 'defend' : them ?? named ?? (attack ? 'attack' : defend ? 'defend' : null), call: call ? num[call[1] ?? call[2]] ?? Number(call[1]) : goesTo || null, count: c ? [n(c[1]), n(c[2])] : left ? [n(left[2]), n(left[1])] : right ? [n(right[1]), n(right[2])] : lone ? [1, n(lone[1])] : null, mate, foe, agent,
    type: t.match(/\b(sentinel|duelist|initiator|controller|smoker)s?\b/)?.[1]?.replace('smoker', 'controller') ?? (/\b(?:play\w*|has|have|do\w*|who) smokes?\b.*\b(?:them|their|they)\b/.test(t) ? 'controller' : null) ?? (/\btheir entry\b/.test(t) ? 'duelist' : null), things, named: [...new Set([...full, ...short])]
  };
}
/** Abilities that one of our players has with this agent. */
export const ownAbilities = (d: MapData, j: Pick<Job, 'agent'> | null | undefined): string[] => (j?.agent
  ? [...new Set(d.abilities.filter((r) => r[0] === CLOUD9_GC && r[4] === j.agent).map((r) => r[5]))] : []);
export const isType = (agent: string, type: string) => typeOf(agent)?.toLowerCase() === type;
