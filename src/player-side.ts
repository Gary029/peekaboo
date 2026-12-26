// Training for our own players: what a player can ask Boo between two tries. Simple rules in this browser, like the ones for the coach.
import type { LiveData } from '../pipeline/live.ts';
import { nice, type Card } from './cards.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { CLOUD9_GC, type MapData, type UsualLine, type UsualPerson } from './data.ts';
import { usualTitle } from './usual.ts';
import { abilityKind } from './ability-kinds.ts';
import { hear, mended } from './listen.ts';
import { FEW, fresh, moveText, tell } from './live-logic.ts';
import { EXPECT, jobFor, SIDES, splitDo, type Job } from './match-plan.ts';
import { spoken } from './spoken.ts';

/** What Eka's match plan says right now, with the coach's own words. */
export type Orders = {
  team: string;
  map: string;
  calls: Card[];
  jobs: Job[];
  /** The counts behind each call. */ proofs?: string[];
  /** What their players do more often than others: first fights, the Operator, where they start. */ people?: UsualPerson[];
  /** The sites they planted at. */ sites?: UsualLine[]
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
  return `Call ${i + 1}. ${we.includes(EXPECT) ? 'We expect' : 'If we see'} ${c.title}: ${we}${no ? ` If it does not come, ${no}` : ''}`;
};
/** The result of a try, for the copying side and for our players. */
export const heardResult = (said: string): 'good' | 'bad' | null => {
  const t = plain(said);
  return /\b(didnt|did not|doesnt|not|never) (really )?(work|do|did|get)|\bfailed\b|\bmissed\b|\bno good\b|^ no $/.test(
    t) ? 'bad' : /\b(it |that )?worked\b|\bi did (it|my job)\b|^ (yes|done|good) $/.test(t) ? 'good' : null;
};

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
    parts = (text: string) => text.split(/(?<=[.!?])\s+/).map((l) => l.replace(/^On \w+, (?:no call yet|(?:lead )?call \d(?: \([^)]*\))?): (.)/,
      (_, x: string) => x.toUpperCase())),
    each = (find: RegExp) => own.length ? own.flatMap((s) => {
      const l = parts(jobFor(mine!.text, s)).find((x) => find.test(x));
      return l ? [`${s}, ${/^Trade /.test(l) ? `t${l.slice(1)}` : l}`] : [];
    }) : parts(mine?.text ?? '').filter((x) => find.test(x)),
    answer = (say: string): Ask => ({ kind: 'answer', say });
  if (/\bwho (is |can |will )?(trad|back|cover|help)\w* (me|for me)\b/.test(t)) {
    const said = each(/ trades you\.$/).join(' '),
      other = mine && !own.length && o.jobs.find((j) => j !== mine && new RegExp(`\\btrade ${mine.name}\\b`, 'i').test(j.text));
    return answer(said || (other ? `${other.name} trades you.` : 'You go in second, so nobody is named to trade you. Stay together.'));
  }
  if (/\bwho (do|should) i (trade|follow|help|cover|back)\b/.test(t)) return answer(
    each(/\btrade [^ ]+/i).join(' ')
    || 'The plan names nobody for you. Stay close to your team.');
  if (/\bwho .*\blead/.test(t)) return answer(leads.map((l) => `${l.name} leads call ${l.i + 1}.`).join(' ')
    || 'Nobody leads a call yet.');
  if (/\bwhat (?:is|are) (?:the|our) (?:game |match )?(?:plan|calls?|calls)\b/.test(t)) return answer(
    o.calls.flatMap((c, i) => (c.title.trim() ? [`Call ${i + 1} is ${c.title}.`] : [])).join(' ') || 'The plan has no calls yet.');
  if (/\bpistol\b/.test(t)) return answer('The plan has no pistol round. Ask your coach.');
  if (/\bread\b.*\b(?:me|my|i)\b|\bmy habits?\b/.test(t)) return answer(mine?.tell || 'Nothing about you is clear here.');
  if (/\b(where|when|what|who|have) .*\b(smokes?|wall)\b/.test(t) && !/\b(they|see|their)\b/.test(t)) {
    const kinds = new Set(d.abilities.filter((r) => ['smoke', 'wall'].includes(abilityKind(r[5]))).map((r) => nice(r[5])));
    const smokes = (text: string) => parts(text).filter((l) => /^smoke /i.test(l) || (/^(Use|Keep|Put) /.test(l) && [...kinds].some((k) => l.includes(k)))),
      line = smokes(own.length ? own.map((s) => jobFor(mine!.text, s)).join('\n') : mine?.text ?? ''), other = o.jobs.find((j) => j !== mine && smokes(j.text).length);
    if (!line.length) return answer(other ? `${other.name} has the smoke.` : 'The plan has no smoke. Agree it with your coach.');
    // Where they stood most often for a smoke, from our own rounds. We do not know where it landed.
    const stood = (['attack', 'defend'] as const).flatMap((side) => {
      const m = (live.moves[`${CLOUD9_GC}|${o.map}|${side}`] ?? []).filter((x) => x.player === me && x.agent === mine!.agent
        && kinds.has(nice(x.ability))).sort((a, b) => b.n / b.rounds - a.n / a.rounds)[0];
      return m ? [`When we ${side}, you often stand at ${d.maps[o.map].places[m.place].name} for it.`] : [];
    });
    return answer([...line, ...stood].join(' '));
  }
  if (/\b(if|when) (it|that|they|this) (does not|doesnt|dont|do not|never|isnt) (come|do|happen|there|use|show)/.test(t)) {
    const no = splitDo(o.calls[mine?.call ?? 0]?.detail ?? '')[1];
    return answer(no ? `If it does not come, ${no}` : 'The plan does not say that. Play your normal game.');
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
    return answer(tell({ data: d, live, spike, team: o.team, map: o.map },
      { ...fresh(we ? 'defend' : 'attack'), plant: '?' }).say.split(/(?<=[.!?]) +/)[0]);
  }
  // "They rush B, what do I do?" is about their attack, so the job for our attack would be the wrong answer.
  if (/\bthey (?:are |re )?(rush|push|attack|come|coming|hit|go|execute)\w*\b/.test(t)) {
    const i = o.calls.findIndex((c) => /\(they attack\)|on attack$/.test(c.title));
    return answer(i >= 0 ? callText(o, i) : 'The plan has no call for their attack, so ask your coach.');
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
  const list = (l: typeof moves) => [...l].sort((a, b) => b.m.n / b.m.rounds - a.m.n / a.m.rounds).slice(0, 2).map(({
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
      say: i >= 0 ? callText(o, i) : `Expect ${list(moves.filter((x) => x.m.ability
        === thing))}. The plan has no call for it, so ask your coach.`
    };
  }
  const who = [...new Set(moves.map((x) => x.m.player))].find((p) => words.includes(flat(d.players[p] ?? p)));
  if (who) {
    const stands = o.people?.filter((x) => x.kind === 'stand' && x.player === who) ?? [];
    return answer(stands.length ? `${stands.map((x) => usualTitle(d, x).replace(': ', ' ')).join('. ')}.`
      : `Expect ${list(moves.filter((x) => x.m.player === who))}.`);
  }
  const agent = [...new Set(moves.map((x) => x.m.agent))].find((a) => new RegExp(`\\b${plain(a).trim()}\\b`).test(t));
  if (agent) return answer(`Expect ${list(moves.filter((x) => x.m.agent === agent))}.`);
  const { place, site } = hear(d, o.map, fresh('defend'), said).now;
  if (place !== null || site) {
    const name = (i: number) => d.maps[o.map].places[i].name,
      there = moves.filter((x) => (place !== null ? x.m.place === place : name(x.m.place).startsWith(`${site} `))),
      at = place !== null ? name(place) : site;
    return {
      kind: 'answer',
      say: there.length ? `At ${at}, expect ${list(there)}.` : `I know no habit of theirs at ${at}.`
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
