// Training for our own players: what a player can ask Boo between two tries. Simple rules in this browser, like the ones for the coach.
import type { LiveData } from '../pipeline/live.ts';
import { nice, type Card } from './cards.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { CLOUD9_GC, type MapData, type UsualLine, type UsualPerson } from './data.ts';
import { usualTitle } from './usual.ts';
import { abilityKind } from './ability-kinds.ts';
import { hear, mended } from './listen.ts';
import { FEW, fresh, moveText, tell } from './live-logic.ts';
import { siteIn } from './sites.ts';
import { EXPECT, jobFor, PLAIN, SIDES, SMOKES, splitDo, weAttack, type Job } from './match-plan.ts';
import { situation, slang } from './situation.ts';
import { spoken } from './spoken.ts';

/** What Eka's match plan says right now, with the coach's own words. */
export type Orders = {
  team: string;
  map: string;
  calls: Card[];
  jobs: Job[];
  /** The counts behind each call. */ proofs?: string[];
  /** What their players do more often than others: first fights, the Operator, where they start. */ people?: UsualPerson[];
  /** The sites they planted at. */ sites?: UsualLine[];
  /** What they do in and after pistol rounds. */ pistol?: string[];
  /** What saving and buying did for all teams after a lost pistol. */ lostPistol?: string;
  /** What they buy after a lost round, in one or two sentences. */ money?: string | null
};
export type Ask = { kind: 'good' | 'bad' | 'undo' | 'job' | 'score' | 'none'; near?: string[] } | { kind: 'answer'; say: string };
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, to: 2, too: 2 };
/** "Who's" is "who is", also when the microphone leaves out the mark. */
const full = (s: string) => mended(s).replace(/\b(who|what|where|when|how)[’']?s\b/g, '$1 is').replace(/[’']re\b/g, ' are')
  .replace(/[’']ve\b/g, ' have').replace(/[’']m\b/g, ' am');
const plain = (s: string) => ` ${full(s).replace(/[’']/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(
  /\s+/g,
  ' '
).trim()} `;
const flat = (s: string) => plain(s).replaceAll(' ', '');

export const jobText = (o: Orders, player: string) => o.jobs.find((j) => j.player === player)?.text ?? '';
export const callText = (o: Orders, i: number) => {
  const c = o.calls[i];
  if (!c?.title.trim()) return `There is no call ${i + 1} in the match plan.`;
  const [we, no] = splitDo(c.detail);
  const out = no ? ` If it does not come, ${no}` : '';
  if (c.habit.startsWith(PLAIN)) return `Call ${i + 1}. ${we}`;
  if (weAttack(c.title) && /\b(?:look first|the switch)\b/i.test(we)) return `Call ${i + 1}. ${we} Watch for ${c.title.replace(' (they defend)', '')}.${out}`;
  return `Call ${i + 1}. ${we.includes(EXPECT) ? 'We expect' : 'If we see'} ${c.title}: ${we.replace(`${EXPECT}. `, '')}${out}`;
};
/** The result of a try, for the copying side and for our players. */
export const heardResult = (said: string): 'good' | 'bad' | null => {
  const t = plain(said);
  return /\b(didnt|did not|doesnt|not|never) (really )?(work|do|did|get)|\bfailed\b|\bmissed\b|\bno good\b|^ no $/.test(
    t) ? 'bad' : /\b(it |that )?worked\b|\bi did (it|my job)\b|^ (yes|done|good) $/.test(t) ? 'good' : null;
};

/** Short names players use for abilities. */
const SHORT: [RegExp, string][] = [[/\bcam(era)?s?\b/, 'spycam'], [/\b(trips?|tripwires?|trap ?wires?)\b/, 'trapwire'], [/\bcages?\b/, 'cyber-cage'],
  [/\bprowl(ers?|s)?\b/, 'prowler'], [/\b(darts?|recon)\b/, 'recon-bolt'], [/\bnades?\b|\bmoll(y|ies)\b/, 'nanoswarm'], [/\bclouds?\b/, 'poison-cloud']];
/** An ability somebody named, out of the ones that fit here. The longest name wins, then the short names, then "wall", "smoke" or "trap". */
function thingIn(said: string, from: string[]): string | null {
  const w = flat(said), t = plain(said);
  return from.filter((a) => w.includes(flat(nice(a)))).sort((a, b) => b.length - a.length)[0]
    ?? SHORT.find(([r, a]) => r.test(t) && from.includes(a))?.[1]
    ?? (/\bwall\b/.test(t) ? from.find((a) => abilityKind(a) === 'wall') : /\bflash\w*\b/.test(t) ? from.find((a) => abilityKind(a) === 'flash')
      : /\bsmok\w*\b/.test(t) ? from.find((a) => SMOKES.has(a))
      : /\btraps?\b/.test(t) ? from.find((a) => abilityKind(a) === 'trap') : undefined) ?? null;
}
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
/** The site in "they rush B" or "can we go C". On its own "a" is a small word, so it must follow a verb or end the question. */
const letterIn = (t: string) => t.match(/\b(?:rush\w*|push\w*|attack\w*|hit\w*|go|goes|going|come|coming|stack\w*|on|at|to|take|towards?|execut\w*|in) (?:on |at |to |up |in )?(a|b|c)(?: site)?\b(?! (?:lot|few|bit|smoke|wall|flash|trap|cam))/)?.[1].toUpperCase() ?? null;

export const DID_YOU_MEAN = 'I am not sure what you mean. Is it one of these?';
/** Questions Boo can answer, to offer when a sentence is not clear. The first one is what the button says. */
const KNOWN: [string, string][] = [
  ['What is my job?', 'job role do task what my remind'], ['Who trades me?', 'trade trades cover help behind who me'], ['Who goes in first?', 'first entry in front who goes'],
  ['Where do they plant?', 'where plant site they like attack go hit'], ['How fast are they?', 'fast slow speed time when they early late'], ['Who has the Operator?', 'operator op awp sniper gun long'],
  ['What if it does not come?', 'if not come happen else then backup'], ['How do they retake?', 'retake after plant spike back hold'], ['What can they read about me?', 'read know habit same predictable about me'],
  ['What is the plan?', 'plan calls game what team'], ['What do they do in the pistol?', 'pistol first round guns'], ['What is at A?', 'site at there trap setup place ability utility expect'],
  ['Where do I smoke?', 'smoke wall smokes block close'], ['What if they stack A?', 'stack full many players site'], ['What do they buy after a loss?', 'buy money eco save weapons loss']];
const SMALL = new Set(['what', 'where', 'who', 'when', 'do', 'they', 'is', 'my', 'me', 'at', 'in', 'if', 'not', 'the']);
/** The two known questions that share the most words with a sentence, the rarer words first. */
export function closest(said: string): string[] {
  const w = [...new Set(slang(plain(said)).trim().split(' '))];
  return KNOWN.map(([q, words]) => ({ q, n: words.split(' ').reduce((a, x) => a + (w.some((y) => y === x || (x.length > 3 && y.startsWith(x))) ? (SMALL.has(x) ? 0.3 : 1) : 0), 0) }))
    .filter((x) => x.n >= 0.6).sort((a, b) => b.n - a.n).slice(0, 2).map((x) => x.q);
}
/** An answer, or two questions that come close when the sentence is not clear. */
export function hearPlayer(d: MapData, live: LiveData, o: Orders, said: string, me = '', spike: SpikeData | null = null): Ask {
  const a = answerTo(d, live, o, said, me, spike), near = a.kind === 'none' ? closest(said) : [];
  return near.length ? { kind: 'none', near } : a;
}
function answerTo(d: MapData, live: LiveData, o: Orders, said: string, me: string, spike: SpikeData | null): Ask {
  const own_ = o.jobs.find((j) => j.player === me)?.name ?? '', t = slang(plain(said), own_).replace(/\bop\b/g, 'operator');
  if (!t.trim()) return { kind: 'none' };
  // Only the result of a try, without a question about what to do next.
  if (/^ (?:it |that |this )?(?:didnt|did not) (?:really )?work $/.test(plain(said))) return { kind: 'bad' };
  const leads = o.calls.flatMap((c, i) => {
    const l = o.jobs.find((j) => splitDo(c.detail)[0].startsWith(`${j.name} `));
    return c.title.trim() && l ? [{ i, name: l.name }] : [];
  });
  const call = t.match(/\bcall (?:number )?(one|two|three|to|too|[1-3])\b/);
  if (call) {
    const i = (NUM[call[1]] ?? Number(call[1])) - 1, l = leads.find((x) => x.i === i);
    return { kind: 'answer', say: l && /\bwho\b/.test(t) ? `${l.name} leads call ${i + 1}.` : callText(o, i) };
  }
  const mine = o.jobs.find((j) => j.player === me),
    // The job has a line for each side. A question can name one of them.
    asked = /\bdefen[cs]e\b|\bdefend/.test(t) ? SIDES[1] : /\bon attack\b|\bwhen we attack\b/.test(t) ? SIDES[0] : null,
    own = SIDES.filter((s) => (!asked || s === asked) && mine?.text.split('\n').some((l) => l.startsWith(s))),
    parts = (text: string) => text.split(/(?<=[.!?])\s+/).map((l) => l.replace(/^On \w+, (?:no call yet|(?:lead )?call \d(?: \([^)]*\))?): (.)|^Call \d(?:, you lead)?: (.)/,
      (_, x?: string, y?: string) => (x ?? y ?? '').toUpperCase())),
    each = (find: RegExp) => own.length ? own.flatMap((s) => {
      const l = parts(jobFor(mine!.text, s)).find((x) => find.test(x));
      return l ? [`${s}, ${/^[A-Z][a-z]/.test(l) ? l[0].toLowerCase() + l.slice(1) : l}`] : [];
    }) : parts(mine?.text ?? '').filter((x) => find.test(x)),
    answer = (say: string): Ask => ({ kind: 'answer', say });
  // What they did, per side. An opponent's name or agent in the question means it is about them, not about us.
  const moves = (['defend', 'attack'] as const).flatMap((side) => (live.moves[`${o.team}|${o.map}|${side}`]
    ?? []).map((m) => ({ m, side }))), words = flat(said);
  const top = (l: typeof moves) => [...l].sort((a, b) => b.m.n / b.m.rounds - a.m.n / a.m.rounds).slice(0, 2).map(({
    m,
    side
  }) => `${moveText(d, o.map, m)} when they ${side}, ${m.n} of ${m.rounds} rounds`).join(', and ');
  const theirSide = asked === SIDES[0] ? 'attack' : asked ? 'defend' : null, onSide = (l: typeof moves) => {
    const s = l.filter((x) => x.side === theirSide);
    return s.length ? s : l;
  }, foe = [...new Set(moves.map((x) => x.m.player))].find((p) => words.includes(flat(d.players[p] ?? p)));
  // A question about "me" needs to know who is asking.
  if (!mine && /\b(i|me|my)\b/.test(t) && !/\bmy job\b|\bi doing\b|\bi (?:am )?ready\b/.test(t) && /\b(who|what|where|when|how|which|do|am|should|can)\b/.test(t)
    && !/\bi (see|hear|meet|face|spot|expect)\b|\bi do $|\b(watch|look) out\b|\bi (watch for|expect)\b/.test(t) && !heardResult(said)) return answer('Which player are you? Choose your name on My page, then ask again.');
  const agents0 = new Set(moves.map((x) => x.m.agent));
  // Their own ability by a short name: "Sova drone", "swarm spots". When we counted no habit with it, that is the answer.
  const nick = ([[/\bdrone\b/, 'owl-drone'], [/\bswarm\w*\b/, 'nanoswarm'], [/\bshock\w*\b/, 'shock-bolt'], [/\bturret\b/, 'turret'], [/\balarm ?bot\b/, 'alarmbot']] as [RegExp, string][]).find(([r]) => r.test(t))?.[1],
    theirs = nick && !/\b(?:rotat\w*|bait|still go|or swap|against|beat|if)\b/.test(t) && !mine?.text.includes(nice(nick)) ? moves.filter((x) => x.m.ability === nick) : null;
  if (theirs) return answer(theirs.length ? `Expect ${top(onSide(theirs))}. Break it or keep out of its view before you go in.` : `We counted no clear habit with their ${nice(nick!)} here.`);
  const foeAgent_ = (a: string) => agents0.has(a);
  // The situation first: whose spike, how many are left, which site is full. A question that names one of their players goes to the rules below.
  const agents = new Set(moves.map((x) => x.m.agent)), aboutFoe = foe || [...agents].some((a) => (a !== mine?.agent || t.includes(` their${plain(a)}`)) && t.includes(plain(a)));
  const seen = (!aboutFoe || /\b(ult\w*|lockdown|operator|sentinel|duelist|initiator|controller|now|fifth|still go|rotat\w*|bait|retake\w*|post ?plant|scared|thinking)\b/.test(t)) && !/\b(?:does not|doesnt|do not|dont) (?:come|show|happen)|\bis no\b/.test(t)
    ? situation(d, live, o, slang(plain(said), own_), me, spike) : null;
  if (seen) return answer(seen);
  if (/\bwho is my trad\w*/.test(t)) return answerTo(d, live, o, 'who trades me', me, spike);
  const plays = /\btheir (\w+)/.exec(t)?.[1];
  if (plays && !foeAgent_(plays) && d.abilities.some((r) => r[4] === plays)) return answer(`I know no clear habit of their ${nice(plays)} here.`);
  if (/\bwho (is |can |will |goes |comes |plays )?(going |coming |playing )?((trad|back|cover|help)\w*|behind|with|next to) (me|for me)\b/.test(t)) {
    const said = each(/ trades you\.$/).join(' '),
      other = mine && !own.length && o.jobs.find((j) => j !== mine && new RegExp(`\\btrade ${mine.name}\\b`, 'i').test(j.text));
    return answer(said || (other ? `${other.name} trades you.` : mine?.post && asked === SIDES[1] ? `You are alone at ${mine.post}, so stay alive and call for help.`
      : 'The plan names nobody to trade you. Stay close to the others.'));
  }
  if (/\bwho (do|should) i (trade|follow|help|cover|back)\b/.test(t)) return answer(
    each(/\btrade [^ ]+/i).join(' ')
    || 'The plan names nobody for you. Stay close to your team.');
  const attack = o.calls.map((c, i) => ({ i, c, site: c.title.trim() ? siteIn(splitDo(c.detail)[0]) : null }))
      .filter((x) => x.c.title.trim() && weAttack(x.c.title)), sites = d.maps[o.map].places.filter((p) => p.kind === 'site').map((p) => p.name),
    ours = (p: Job | undefined) => (p?.agent ? [...new Set(d.abilities.filter((r) => r[0] === CLOUD9_GC && r[4] === p.agent).map((r) => r[5]))] : []),
    holds = (site: string) => o.jobs.filter((j) => j.post === site), named = o.jobs.find((j) => j !== mine && flat(said).includes(flat(j.name)));
  // "What if the wall does not come?" is about their ability, so the call about it answers before anything about our own smokes.
  if (/\b(if|when)\b.*\b(does not|doesnt|dont|do not|never|isnt|is not|is no|are no|didnt) ?(come|do|happen|there|use|show|go up|up)?\b/.test(t) && !/\b(i|we)\b/.test(t)) {
    const about = (c: Card) => d.abilities.find((r) => r[0] === o.team && flat(c.title).includes(flat(nice(r[5]))))?.[5] ?? '',
      things = o.calls.map(about), a = thingIn(said, things.filter(Boolean)),
      it = /\b(it|that|they|this)\b/.test(t) && !a, i = a ? things.indexOf(a) : it ? mine?.call ?? 0 : -1, no = splitDo(o.calls[i]?.detail ?? '')[1];
    return answer(no ? `${no[0].toUpperCase()}${no.slice(1)}` : 'The plan has no call about that. Play your normal game, and say it early.');
  }
  // "What do we do against their wall?": the call about it.
  if (/\b(against|beat|counter|deal with|play around|break|handle)\b/.test(t) && !/\bcall\b/.test(t)) {
    const about = o.calls.map((c) => d.abilities.find((r) => r[0] === o.team && flat(c.title).includes(flat(nice(r[5]))))?.[5] ?? ''),
      a = thingIn(said, about.filter(Boolean));
    if (a) return answer(callText(o, about.indexOf(a)));
    if (thingIn(said, [...new Set(d.abilities.map((r) => r[5]))])) return answer('The plan has no call about that. Play your normal game, and say it early.');
  }
  if (foe && !/\b(op|operator|awp|sniper)\b/.test(t)) {
    const all = onSide(moves.filter((x) => x.m.player === foe)), a = thingIn(said, [...new Set(all.map((x) => x.m.ability))]),
      stands = a ? [] : o.people?.filter((x) => x.kind === 'stand' && x.player === foe) ?? [];
    return answer(stands.length ? `${stands.map((x) => usualTitle(d, x).replace(': ', ' ')).join('. ')}.` : `Expect ${top(a ? all.filter((x) => x.m.ability === a) : all)}.`);
  }
  // One of their players without a clear habit.
  const other = (d.lineup[o.team] ?? []).find((p) => words.includes(flat(d.players[p] ?? p)));
  if (other && !foe) {
    const l = o.people?.filter((x) => x.player === other) ?? [];
    return answer(l.length ? `${l.map((x) => usualTitle(d, x).replace(': ', ' ')).join('. ')}. More than that is not clear from our counts.` : `I know no clear habit of ${d.players[other]} here.`);
  }
  // "Where does Viper wall on attack?": their Viper, unless the player who asks plays Viper.
  const foeAgent = [...new Set(moves.map((x) => x.m.agent))].find((a) => (a !== mine?.agent || t.includes(` their${plain(a)}`)) && new RegExp(`\\b${plain(a).trim()}\\b`).test(t));
  if (foeAgent && /\b(where|when|which|what|does|do|is|have|has|set)\b/.test(t) && !/\b(i|my|we|our)\b/.test(t)) {
    const l = letterIn(t), of = onSide(moves.filter((x) => x.m.agent === foeAgent)), here = of.filter((x) => l && d.maps[o.map].places[x.m.place].name.startsWith(`${l} `)), all = here.length ? here : of, a = thingIn(said, [...new Set(all.map((x) => x.m.ability))]);
    return answer(`Expect ${top(a ? all.filter((x) => x.m.ability === a) : all)}.`);
  }
  // "Am I alone on B?", "who holds C?"
  if (/\bam i alone\b|\bwho (?:else )?(?:is |are )?(?:hold\w*|play\w*|on|at)\b/.test(t) && !/\b(op|operator|smok\w*|they|their)\b/.test(t)) {
    const l = letterIn(t) ?? t.match(/\b(?:holds?|holding|plays?|playing) (a|b|c)\b/)?.[1].toUpperCase(), site = sites.find((s) => s[0] === l),
      at = site ?? mine?.post, five = at ? holds(at) : [], mates = five.filter((j) => j !== mine).map((j) => j.name);
    if (at && mine?.post === at) return answer(mates.length ? `${/\balone\b/.test(t) ? 'No, ' : ''}${list(mates)} ${mates.length > 1 ? 'hold' : 'holds'} ${at} with you on defence.` : `Yes, on defence you hold ${at} alone. Stay alive and call for help.`);
    if (at) return answer(`On defence, ${list(mates) || 'nobody'} ${mates.length > 1 ? 'hold' : 'holds'} ${at}.${/\bi\b/.test(t) && mine?.post ? ` The plan has you at ${mine.post}.` : ''}`);
  }
  // "Do I go first?"
  const uses = mine && thingIn(said, ours(mine));
  if (mine && !uses && /\b(do|am|should|where|when) .*\bi\b.*\b(first|entry|entries|entrying|in front)\b/.test(t)) {
    const l = attack.filter((x) => mine.first?.includes(x.i)).map((x) => `on call ${x.i + 1}${x.site ? ` at ${x.site}` : ''}`),
      others = o.jobs.flatMap((j) => { const c = attack.filter((x) => j !== mine && j.first?.includes(x.i)).map((x) => `call ${x.i + 1}`); return c.length ? [`${j.name} goes first on ${list(c)}.`] : []; });
    return answer(l.length ? `Yes, you go first ${list(l)}.` : `No. ${others.join(' ') || 'The plan has no call for our attack yet.'}`);
  }
  if (/\bpistol\b/.test(t) && /\bwe\b/.test(t) && /\b(los\w*|save|buy|after|eco|force)\b/.test(t) && o.lostPistol) return answer(o.lostPistol);
  // "They rush B": the player's own job at that moment, with a place and a teammate.
  if (/^ (?:a|b|c) rush\b|^ (?:if )?rush(?:ing)? (?:on |at )?(?:a|b|c)\b/.test(t) || /\bthey(?:re| are)? (?:all )?(?:just )?(rush|push|attack|come|coming|hit|go|going|execute)\w*\b/.test(t)) {
    const l = letterIn(t) ?? t.match(/^ (a|b|c) rush/)?.[1].toUpperCase(), site = sites.find((s) => s[0] === l);
    if (l && !site) return answer(`There is no ${l} on ${d.maps[o.map].name}.`);
    if (site && mine?.post) {
      const has = ours(mine), pick = (...k: string[]) => has.find((a) => k.includes(abilityKind(a)) && (k[0] !== 'smoke' || SMOKES.has(a)) && jobFor(mine.text, SIDES[1]).includes(nice(a)))
          ?? has.find((a) => jobFor(mine.text, SIDES[1]).includes(nice(a))),
        mates = holds(site).filter((j) => j !== mine).map((j) => j.name), use = pick('smoke', 'flash', 'trap', 'scout'),
        kind = use && (SMOKES.has(use) ? 'smoke' : abilityKind(use)), trap = kind === 'trap' || !use,
        with_ = kind === 'smoke' ? `Close the way in with ${nice(use!)}` : trap ? `Fall back${use ? ` behind your ${nice(use)}` : ''}` : `Use ${nice(use!)} as they come in`;
      return answer(mine.post === site
        ? `You hold ${site}${mates.length ? ` with ${list(mates)}` : ''}. ${with_}, stay alive and wait for the others.`
        : `If you see it is four or more, go to ${site} and meet ${list(mates) || 'the others'} first. ${trap ? 'Go' : `Use ${nice(use!)}, then go`} in together, not one by one.`);
    }
    return answer(site ? `${list(holds(site).map((j) => j.name)) || 'Nobody'} ${holds(site).length > 1 ? 'hold' : 'holds'} ${site}. The others come together, not one by one.`
      : 'Which site? Say for example "they rush A".');
  }
  if (/\bstack/.test(t)) {
    const l = letterIn(t), other = attack.find((x) => x.site && x.site[0] !== l);
    return answer(other ? `Then go to ${other.site}: that is call ${other.i + 1}.` : `Then go to ${sites.find((s) => s[0] !== l)}. Say it early, and go together.`);
  }
  if (!uses && !/\bif\b.*\b(?:dies|dead|down)\b/.test(t) && /\bwho .*\b(first|entry|entr(?:y|ies)|in front)\b/.test(t)) {
    const one = o.jobs.find((j) => attack.length > 1 && attack.every((x) => j.first?.includes(x.i)));
    if (one) return answer(`${one.name} goes in first on every call.`);
    const l = attack.flatMap((x) => o.jobs.filter((j) => j.first?.includes(x.i)).map((j) => `${j.name} on call ${x.i + 1}${x.site ? ` at ${x.site}` : ''}`));
    return answer(l.length ? `First in: ${list(l)}.` : 'The plan has no call for our attack yet. Ask your coach.');
  }
  if (/\b(which|what) sites?\b/.test(t) && !/\bthey|spike|bomb\b/.test(t)) return answer(
    attack.filter((x) => x.site).map((x) => `Call ${x.i + 1} goes to ${x.site}.`).join(' ') || 'The plan names no site yet. Ask your coach.');
  if (/\b(can|could|should) we (go|hit|take|rush|play)\b/.test(t) && letterIn(t)) {
    const l = letterIn(t), x = attack.find((y) => y.site?.[0] === l);
    return answer(x ? `Yes, that is call ${x.i + 1}. ${callText(o, x.i)}` : `No call goes to ${l} now. The plan has ${list(attack.filter((y) => y.site).map((y) => y.site!)) || 'no site yet'}. Ask your coach to change it.`);
  }
  // Somebody fell: what all teams' rounds say, and who steps up.
  if (/\b(first blood|we (?:lose|lost)|dies|die|dead|is down)\b/.test(t) && !/\b(pistol|round|half|map|match|game|spike)\b/.test(t)) {
    const pct = (k: string, us: 0 | 1) => { const [n, won] = live.alive.before[k]; return `${Math.round(100 * (us ? won : n - won) / n)}%`; },
      after = named?.first?.length ? o.jobs.find((j) => j !== named && jobFor(j.text, SIDES[0]).includes(`Trade ${named.name}.`)) : null;
    return answer(`${after ? `${after.name} goes in first then. ` : ''}Stay together and trade at once. Four against five won ${pct('4v5', 1)} on attack and ${pct('5v4', 0)} on defence, all teams.`);
  }
  if (/\b(eco|econ|economy|save|saving|buy|money)\b/.test(t) && /\b(they|their|them)\b/.test(t)) return answer(o.money
    || 'We have too few of their rounds to say what they buy.');
  if (/\blurk/.test(t)) return answer('Our data does not show who plays alone. Ask your coach.');
  if (/\b(do|have|has|got) they\b.*\b(op|operator|awp|sniper)\b|\bthey (have|got|play|use)\b.*\b(op|operator|awp|sniper)\b/.test(t) && !/\bif\b/.test(t)) {
    const p = o.people?.filter((x) => x.kind === 'op') ?? [];
    return answer(p.length ? `Yes. ${p.map((x) => usualTitle(d, x).replace(': ', ' ')).join('. ')}.` : 'Nobody stands out with the Operator here.');
  }
  if (/\bif\b.*\b(op|operator|awp|sniper)\b/.test(t)) {
    const i = o.calls.findIndex((c) => /Operator/.test(c.title));
    return answer(i >= 0 ? callText(o, i) : 'Do not cross the open view alone. Smoke or flash it first, and say where it is.');
  }
  // A player's own ability: the lines of their job with it, where they used it before, and a warning when others can read that.
  const tool = mine && /\b(i|my|me)\b/.test(t) && !/\b(see|they|their)\b/.test(t) ? thingIn(said, ours(mine)) : null;
  // Asked about an ability that belongs to a teammate's agent.
  if (mine && !tool && /\b(where|when|how) .*\bi\b/.test(t) && !/\b(see|they|their|smok\w*)\b/.test(t)) {
    const has = o.jobs.flatMap((j) => ours(j).map((a) => [j, a] as const)), a = thingIn(said, has.map((x) => x[1])),
      p = has.find((x) => x[1] === a)?.[0];
    if (a && p) return answer(`${p.name} has ${nice(a)}, not you. You play ${nice(mine.agent ?? 'another agent')}.`);
  }
  if (mine && tool && !/\bsmokes?\b/.test(t)) {
    const l = each(new RegExp(nice(tool))), stood = (['attack', 'defend'] as const).flatMap((side) => {
      const r = d.abilities.find((x) => x[0] === CLOUD9_GC && x[1] === o.map && x[2] === side && x[3] === me && x[4] === mine.agent && x[5] === tool);
      let at = -1, n = 4;
      if (r) for (let i = 0; i < r[7].length; i += 3) if (r[7][i + 1] > n) [at, n] = [r[7][i], r[7][i + 1]];
      return at < 0 ? [] : [`on ${side === 'attack' ? 'attack' : 'defence'} from ${d.maps[o.map].places[at].name}`];
    });
    return answer([...l.slice(0, 2), !l.length && tool !== 'spycam' && ['flash', 'scout'].includes(abilityKind(tool)) ? `On attack, use ${nice(tool)} just before ${named?.first?.length ? named.name : 'the first player'} goes in.` : '',
      stood.length ? `Until now you used it most ${list(stood)}.` : l.length ? ''
      : `The plan has nothing about your ${nice(tool)}. Ask your coach.`, mine.tell.includes(nice(tool)) ? 'They can read that, so change it sometimes.' : ''].filter(Boolean).join(' '));
  }
  // "Do I flash for yunie?" with an agent that has no flash, or no such line.
  if (mine && named && /\b(do|should|can) i\b/.test(t)) return answer(each(new RegExp(`\\b${named.name}\\b`)).join(' ')
    || `The plan does not link you and ${named.name} there. Ask your coach.`);
  if (named && /\b(what|where|does|doing|job|do|is)\b/.test(t) && !/\b(trad|cover|back|smok)/.test(t)) return answer(
    `${named.name}: ${asked ? jobFor(named.text, asked) : named.text.replace('\n', ' ')}`);
  if (/\bwhere .*\bi\b.*\b(stand|hold|play|be|go)\b/.test(t) && mine?.post && !asked?.includes('attack')) return answer(
    `On defence the plan has you at ${mine.post}. For the exact spot, ask your coach.`);
  if (/\bwho .*\blead/.test(t)) return answer(leads.map((l) => `${l.name} leads call ${l.i + 1}.`).join(' ')
    || 'Nobody leads a call yet.');
  if (/\bwhat (?:is|are) (?:the|our) (?:game |match )?(?:plan|calls?|calls)\b/.test(t)) return answer(
    o.calls.flatMap((c, i) => (c.title.trim() ? [`Call ${i + 1} is ${c.title}.`] : [])).join(' ') || 'The plan has no calls yet.');
  if (/\bpistol\b/.test(t)) return answer((/\blos|\bafter\b/.test(t) ? o.pistol?.at(-1) : o.pistol?.slice(0, 2).join(' ')) || 'We know too little about their pistol rounds. Ask your coach.');
  if (/\bread\b.*\b(?:me|my|i)\b|\bmy habits?\b/.test(t)) return answer(mine?.tell || 'Nothing about you is clear here.');
  if (/\b(where|when|what|who|have) .*\b(smok(?:es?|ing)|wall)\b/.test(t) && !/\b(they|see|their)\b/.test(t)) {
    const kinds = new Set(d.abilities.filter((r) => ['smoke', 'wall'].includes(abilityKind(r[5]))).map((r) => nice(r[5])));
    const smokes = (text: string) => parts(text).filter((l) => /^smoke /i.test(l) || (/^(Use|Keep|Put) /.test(l) && [...kinds].some((k) => l.includes(k)))),
      line = own.length ? own.flatMap((s) => smokes(jobFor(mine!.text, s)).slice(0, 1).map((x) => `${s}, ${x[0].toLowerCase()}${x.slice(1)}`)) : smokes(mine?.text ?? ''), other = o.jobs.find((j) => j !== mine && smokes(j.text).length);
    if (!line.length) return answer(other ? `${list(o.jobs.filter((j) => j !== mine && smokes(j.text).length).map((j) => j.name))} can smoke.` : 'The plan has no smoke. Agree it with your coach.');
    // Where they stood most often for a smoke, from our own rounds. We do not know where it landed.
    const stood = (['attack', 'defend'] as const).flatMap((side) => {
      const m = (live.moves[`${CLOUD9_GC}|${o.map}|${side}`] ?? []).filter((x) => x.player === me && x.agent === mine!.agent
        && kinds.has(nice(x.ability))).sort((a, b) => b.n / b.rounds - a.n / a.rounds)[0];
      return m ? [`When we ${side}, you often stand at ${d.maps[o.map].places[m.place].name} for it.`] : [];
    });
    const read = [...kinds].some((k) => mine!.tell.includes(k)) ? ['They can read that, so change it sometimes.'] : [];
    return answer([...line, ...stood, ...read].join(' '));
  }
  if (/\bwho .*\b(op|operator|awp|sniper)\b/.test(t)) {
    const p = o.people?.filter((x) => x.kind === 'op') ?? [];
    return answer(p.length ? `${p.map((x) => usualTitle(d, x).replace(': ', ' ')).join('. ')}.`
      : 'Nobody stands out with the Operator here.');
  }
  // The spike: where they plant, and what they do once it is down.
  if (/\b(where|what site|which site)\b.*\b(they|spike|bomb)\b.*\b(plant|attack|go|going)\b/.test(t)) {
    const top = [...o.sites ?? []].sort((a, b) => b.n - a.n)[0];
    return answer(top && top.rounds >= FEW ? `They planted most at ${top.what[0]}: ${top.n} of ${top.rounds} rounds.`
      : 'We have too few of their plants here.');
  }
  if (/\bplant(?:ed|ing|s)?\b|\bretake|\b(?:spike|bomb)\b.*\bdown\b/.test(t)) {
    const we = /\bwe (?:have |just )*plant|\bthey retake/.test(t);
    return answer(`${we ? 'Hold two different angles on the spike.' : 'Meet first, then go in together.'} ${tell({ data: d, live, spike,
      team: o.team, map: o.map }, { ...fresh(we ? 'defend' : 'attack'), plant: '?' }).say.split(/(?<=[.!?]) +/)[0]}`);
  }
  if (mine && asked && /\b(what|job|do)\b/.test(t)) return answer(jobFor(mine.text, asked));
  // "What should I watch out for?"
  if (/\b(watch out|look out|watch for|careful|expect|worry|danger\w*)\b/.test(t) && moves.length && !/\b(at|on|near) (a|b|c)\b/.test(t)) return answer(`Expect ${top(onSide(moves))}.`);
  if (/\bshould i\b/.test(t)) return answer('The plan does not say that. Ask your coach.');
  const r = heardResult(said);
  if (r) return { kind: r };
  if (/\bundo\b|\btake (that|it) back\b/.test(t)) return { kind: 'undo' };
  if (/\bmy job\b|\bwhat (do|should) i do $|\bremind me\b|\b(next|new) (try|round)\b|\bagain\b|\brepeat\b|\bunderstand\b|\bready\b/.test(t)) return { kind: 'job' };
  if (/\bhow (am|are|many)\b|\bscore\b|\bam i doing\b/.test(t)) return { kind: 'score' };
  // "What if I see the Alarmbot?": first a call about it, then where they use it.
  const thing = [...new Set(moves.map((x) => x.m.ability))].filter((a) => words.includes(flat(nice(a)))).sort((
    a,
    b
  ) => b.length - a.length)[0];
  if (thing) {
    const i = o.calls.findIndex((c) => flat(c.title).includes(flat(nice(thing))));
    return {
      kind: 'answer',
      say: i >= 0 ? callText(o, i) : `Expect ${top(moves.filter((x) => x.m.ability
        === thing))}. The plan has no call for it, so ask your coach.`
    };
  }
  if (foeAgent) return answer(`Expect ${top(moves.filter((x) => x.m.agent === foeAgent))}.`);
  if (/\bmid\b/.test(t)) {
    const mid = moves.filter((x) => x.m.rounds >= FEW && /^Mid\b/.test(d.maps[o.map].places[x.m.place].name));
    return answer(mid.length ? `In the middle, expect ${top(mid)}.` : 'I know no habit of theirs in the middle.');
  }
  const { place, site } = hear(d, o.map, fresh('defend'), said).now;
  if (place !== null || site) {
    const name = (i: number) => d.maps[o.map].places[i].name,
      there = moves.filter((x) => (place !== null ? x.m.place === place : name(x.m.place).startsWith(`${site} `))),
      at = place !== null ? name(place) : site;
    return {
      kind: 'answer',
      say: there.length ? `At ${at}, expect ${top(there)}.` : `I know no habit of theirs at ${at}.`
    };
  }
  return { kind: 'none' };
}

/** True when the microphone probably heard Boo: nearly all words are in what Boo just said. */
export function isEcho(said: string, boo: string): boolean {
  const w = plain(said).trim().split(' '),
    b = new Set(plain(`${boo} ${spoken(boo).join(' ')}`).trim().split(' ')); // the voice uses shorter words than the page
  return w.length >= 4 && w.filter((x) => b.has(x)).length / w.length >= 0.8;
}
