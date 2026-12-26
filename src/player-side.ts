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
import { EXPECT, jobFor, SIDES, SMOKES, splitDo, weAttack, type Job } from './match-plan.ts';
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
  /** What they buy after a lost round, in one or two sentences. */ money?: string | null
};
export type Ask = { kind: 'good' | 'bad' | 'undo' | 'job' | 'score' | 'none' } | { kind: 'answer'; say: string };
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
  return `Call ${i + 1}. ${we.includes(EXPECT) ? 'We expect' : 'If we see'} ${c.title}: ${we.replace(`${EXPECT}. `, '')}${no ? ` If it does not come, ${no}` : ''}`;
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
    ?? (/\bwall\b/.test(t) ? from.find((a) => abilityKind(a) === 'wall') : /\bsmokes?\b/.test(t) ? from.find((a) => SMOKES.has(a))
      : /\btraps?\b/.test(t) ? from.find((a) => abilityKind(a) === 'trap') : undefined) ?? null;
}
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
/** The site in "they rush B" or "can we go C". On its own "a" is a small word, so it must follow a verb or end the question. */
const letterIn = (t: string) => t.match(/\b(?:rush|push|attack|hit|go|goes|going|come|coming|stack|stacking|on|at|to|take|towards?|execute|ing|es|in) (?:on |at |to |up |in )?(a|b|c)(?: site)?\b(?! (?:lot|few|bit|smoke|wall|flash|trap|cam))/)?.[1].toUpperCase() ?? null;

export function hearPlayer(d: MapData, live: LiveData, o: Orders, said: string, me = '',
  spike: SpikeData | null = null): Ask {
  const t = plain(said);
  if (!t.trim()) return { kind: 'none' };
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
  if (/\bwho (is |can |will )?(trad|back|cover|help)\w* (me|for me)\b/.test(t)) {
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
  // "They rush B": the player's own job at that moment, with a place and a teammate.
  if (/\bthey(?:re| are)? (?:all )?(rush|push|attack|come|coming|hit|go|going|execute)\w*\b/.test(t)) {
    const l = letterIn(t), site = sites.find((s) => s[0] === l);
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
  if (/\bwho .*\b(first|entry|entr(?:y|ies)|in front)\b/.test(t)) {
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
  if (/\b(first blood|we (?:lose|lost)|dies|die|dead|is down)\b/.test(t)) {
    const pct = (k: string, us: 0 | 1) => { const [n, won] = live.alive.before[k]; return `${Math.round(100 * (us ? won : n - won) / n)}%`; },
      after = named?.first?.length ? o.jobs.find((j) => j !== named && jobFor(j.text, SIDES[0]).includes(`Trade ${named.name}.`)) : null;
    return answer(`${after ? `${after.name} goes in first then. ` : ''}Stay together and trade at once. Four against five won ${pct('4v5', 1)} on attack and ${pct('5v4', 0)} on defence, all teams.`);
  }
  if (/\b(eco|econ|economy|save|saving|buy|money)\b/.test(t) && /\b(they|their|them)\b/.test(t)) return answer(o.money
    || 'We have too few of their rounds to say what they buy.');
  if (/\blurk/.test(t)) return answer('Our data does not show who plays alone. Ask your coach.');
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
    return answer([...l.slice(0, 2), !l.length && ['flash', 'scout'].includes(abilityKind(tool)) ? 'On attack, use it just before the first player goes in.' : '',
      stood.length ? `Until now you used it most ${list(stood)}.` : l.length ? ''
      : `The plan has nothing about your ${nice(tool)}. Ask your coach.`, mine.tell.includes(nice(tool)) ? 'They can read that, so change it sometimes.' : ''].filter(Boolean).join(' '));
  }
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
      line = smokes(own.length ? own.map((s) => jobFor(mine!.text, s)).join('\n') : mine?.text ?? ''), other = o.jobs.find((j) => j !== mine && smokes(j.text).length);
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
  if (/\bshould i\b/.test(t)) return answer('The plan does not say that. Ask your coach.');
  const r = heardResult(said);
  if (r) return { kind: r };
  if (/\bundo\b|\btake (that|it) back\b/.test(t)) return { kind: 'undo' };
  if (/\bmy job\b|\bwhat (do|should) i do $|\bremind me\b|\b(next|new) (try|round)\b|\bagain\b|\brepeat\b|\bunderstand\b|\bready\b/.test(t)) return { kind: 'job' };
  if (/\bhow (am|are|many)\b|\bscore\b|\bam i doing\b/.test(t)) return { kind: 'score' };
  // "What if I see the Alarmbot?": first a call about it, then where they use it.
  const moves = (['defend', 'attack'] as const).flatMap((side) => (live.moves[`${o.team}|${o.map}|${side}`]
    ?? []).map((m) => ({ m, side }))), words = flat(said);
  const top = (l: typeof moves) => [...l].sort((a, b) => b.m.n / b.m.rounds - a.m.n / a.m.rounds).slice(0, 2).map(({
    m,
    side
  }) => `${moveText(d, o.map, m)} when they ${side}, ${m.n} of ${m.rounds} rounds`).join(', and ');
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
  const who = [...new Set(moves.map((x) => x.m.player))].find((p) => words.includes(flat(d.players[p] ?? p)));
  if (who) {
    const stands = o.people?.filter((x) => x.kind === 'stand' && x.player === who) ?? [];
    return answer(stands.length ? `${stands.map((x) => usualTitle(d, x).replace(': ', ' ')).join('. ')}.`
      : `Expect ${top(moves.filter((x) => x.m.player === who))}.`);
  }
  const agent = [...new Set(moves.map((x) => x.m.agent))].find((a) => new RegExp(`\\b${plain(a).trim()}\\b`).test(t));
  if (agent) return answer(`Expect ${top(moves.filter((x) => x.m.agent === agent))}.`);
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
