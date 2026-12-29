// Boo's answers, part "plan": Our calls and sites. One case for each topic. The shared values come from boo-answers.ts.
import { type More } from './boo-more.ts';
import type { Topic } from './boo-topics.ts';
import { nice } from './cards.ts';
import { holding, counterOf } from './counters.ts';
import { SMOKES, splitDo } from './match-plan.ts';
import { callText, stays, type Ask } from './player-side.ts';
import { rankSites, siteWhy } from './site-choice.ts';
import { answerTopic, HEAD, list, low, up, type Asked, type Context } from './boo-answers.ts';

export function planAnswers(topic: Topic, q: Asked, c: Context): Ask | undefined {
  const {
    at, both, callAt, callOn, calls, comes, d, early, elsewhere, first, goInstead, h, hits, is, line, live, me, mine,
    missing, moves, o, onSide, only, say, second, sites, theirs, thing, toMe, top, wayFor, wholePart
  } = c;
  switch (topic) {
    case 'who_holds_site': if (missing) return say(missing);
      if (h.site) return say(`On defence, ${list(at(h.site).map((j) => (j === mine ? 'you' : j.name))) || 'nobody'} ${at(h.site).length === 1 && at(h.site)[0] !== mine ? 'holds' : 'hold'} ${h.site}.${mine?.post && mine.post !== h.site ? ` You hold ${mine.post}.` : ''}`);
      if (is(/\bmid\b/)) return answerTopic('mid', q);
    // falls through
    case 'everyone': return say(only === 0 && first ? `On attack we all start at ${first.site}${second ? `, and ${second.site} is the switch` : ''}.` : `On defence: ${sites.map((s) => `${list(at(s).map((j) => j.name)) || 'nobody'} at ${s}`).join('; ')}.`);
    case 'who_leads': { const l = calls.filter((x) => x.leader && (!h.call || x.n === h.call) && (only === null || x.attack === (only === 0))).map((x) => `${x.leader === mine ? 'you lead' : `${x.leader!.name} leads`} call ${x.n}`);
      return say(l.length ? `${up(list(l))}.` : 'Nobody leads that yet. Ask your coach.'); }
    case 'read_us': { const l = o.jobs.filter((j) => j.tell).slice(0, 2).map((j) => j.tell.replace(/^They can read your/, `They can read ${j === mine ? 'your' : `${j.name}'s`}`));
      return say(l.length ? `${l.join(' ')} Change these sometimes. We do not count which site we show too often.` : 'Nothing about us is clear enough to read here.'); }

    case 'call_n': { if (is(/\b(?:fourth|fifth|4th|5th|[4-9] calls)\b/)) return say(`The plan has ${calls.length} calls, not more.`);
      const x = calls.find((y) => y.n === h.call) ?? calls.find((y) => (only === 1 ? !y.attack : only === 0 ? y.attack : false));
      if (h.call && !x) return say(`There is no call ${h.call} in the match plan. It has ${calls.length}.`);
      // "What is my job on call 1": my part, not the whole call.
      const mineIn = x && mine && is(/\b(?:my (?:job|part|role|task)|do i|am i|i do|should i)\b/) ? (x.attack ? wholePart(mine, x.n) || undefined : line(1).split(/(?=Call \d)/).find((y) => new RegExp(`\\bcall ${x.n}\\b`, 'i').test(y))) : undefined;
      if (x && mineIn) { const w = stays(o, me, x.i) ? undefined : wayFor(x.i); return say(`Call ${x.n}, you${x.leader === mine ? ' lead' : ''}: ${low(mineIn.replace(HEAD, ''))} ${w && !mineIn.includes(w.from) ? `Way in: ${w.names.join(', then ')}.` : ''} ${x.attack && !stays(o, me, x.i) ? toMe(o.careful?.[x.i] ?? '').replace(/ ?You use [^.]+ goes? in\./, '') : ''}`); }
      if (x) return say(`${callText(o, x.i)}${mine && is(/\b(?:i|my|me|mine)\b/) ? ` You: ${low((line(x.attack ? 0 : 1).split(/(?=Call \d)/).find((y) => new RegExp(`\\bcall ${x.n}\\b`, 'i').test(y)) ?? line(x.attack ? 0 : 1)).replace(HEAD, ''))}` : ''}`); }
    // falls through
    case 'plan_short': { if (is(/\b(?:fourth|fifth|4th|5th)\b/)) return say(`The plan has ${calls.length} calls, not more.`);
      const hold = calls.filter((x) => !x.attack);
      return say([first && `Attack: ${first.site} first${second ? `, ${second.site} is the switch` : ''}.`, ...hold.map((x) => (/^plan\|/.test(x.c.habit) ? 'Defence: stay on your sites until you see three of them.' : `Defence: watch for ${x.c.title.replace(/ \(they \w+\)| on attack$/, '')}.`)),
        mine?.post && `You hold ${mine.post}.`].filter(Boolean).join(' ') || 'The plan has no calls yet.'); }
    case 'our_site': return say(first ? `${/^Look at (.+?) first\./.test(splitDo(first.c.detail)[0].replace(/^\S+ leads\. /, '')) ? `We look at ${splitDo(first.c.detail)[0].match(/Look at (.+?) first\./)![1]}, then go to ${first.site}.` : `${first.site} first.`}${` ${elsewhere(first.site)} when ${first.site} is full or they stop us there twice.`}` : 'The plan names no site yet. Ask your coach.');
    case 'can_we_go': { if (missing || !h.site) return say(missing ?? `The plan goes to ${list(hits.map((x) => x.site!)) || 'no site yet'}. Move only when somebody sees it is empty.`);
      if (is(/\bwhy\b/) && !callAt(h.site)) return say(`${h.site} is not in the plan as a site to go to${hits.some((y) => y.c.detail.includes(`Look at ${h.site} first`)) ? ', we only look there first' : ''}${rankSites(d, live, o.map).find((y) => y.site === h.site)?.rare ? ', because few teams go there together' : ''}. We go to ${list(hits.map((x) => x.site!))}. The coach can choose another site under Change the plan.`);
      // "Why C and not A": both sites are in the plan, so say why one of them is first.
      const why = first && /\bnot\b|\bnt\b|\bover\b|\bbefore\b|\binstead\b/.test(h.t) ? siteWhy(d, live, o.map, first.site!, null, o.team) : '';
      if (is(/\bwhy\b/) && why) return say(`We start at ${first!.site}: ${why.replace(' here,', ' there,')}${second ? ` ${second.site} is call ${second.n}: go there when ${first!.site} is full, or after they stop us there twice.` : ''} That is from past rounds, so test it in practice.`);
      if (is(/\bwhy\b/)) return answerTopic(callAt(h.site) && !is(/\bnot\b|\bnt\b/) ? 'why_call' : 'evidence', q);
      const x = callAt(h.site), look = hits.find((y) => y.c.detail.includes(`Look at ${h.site} first`)), inThere = !!look && /Go in there together/.test(splitDo(look.c.detail)[1]), r = rankSites(d, live, o.map).find((y) => y.site === h.site);
      return say(x ? `Yes, that is call ${x.n}. Look first: three or more there means go to ${elsewhere(h.site)}.` : look && !inThere ? `Not in the plan. Call ${look.n} only looks at ${h.site} first, then goes to ${look.site}.` : look ? `Only if it is nearly empty. Call ${look.n} looks at ${h.site} first: one defender or nobody there, go in together. More, go to ${look.site}.` : `It is not in the plan${r?.rare ? ', because few teams go there together' : ''}. If somebody sees it is empty, go fast and together. If not, go to ${first?.site ?? elsewhere(h.site)}.`); }
    case 'site_full': if (only !== 0 && mine?.post && (!h.site || h.site === mine.post) && is(/\b(?:just|only) me\b|\bi am alone\b|\bby myself\b|\b(?:them|they) (?:walk|come|run|push|are coming)\b/)) return answerTopic('they_rush', q);
      return say(h.site ? `Do not go to ${h.site}. ${goInstead(h.site)}` : first ? `Look at ${first.site} first: three or more there means go to ${elsewhere(first.site)}. Say it early, and go together.` : 'Look first, then choose the emptier site.');
    case 'call_failed': { const from = calls.find((x) => x.n === h.call)?.site ?? h.site ?? first?.site ?? null;
      if (first && only !== 1 && is(/\bwork(?:ed|s|ing)\b/) && !is(/\b(?:not|never|stop\w*|isnt|aint|wasnt) (?:\w+ )?work/)) return say(`Then keep it. The plan leaves ${first.site} only when it is full, or after they stop us there twice. They may expect it, so look first.`);
      const to = h.call && is(/\b(?:to|into) (?:the |our |plan |option )*(?:call|first|second|third|[123](?:st|nd|rd))\b/) ? hits.find((x) => x.n === h.call)
        : only !== 1 && (!h.call || h.call === first?.n) && is(/\bwhen\b/) && !is(/\bfail\w*|\bnot (?:work|come)|\bwrong\b|\bstop(?:s|ped)? us/) ? second : undefined;
      if (to && to === first && second) return say(`We start with call ${to.n}, ${to.site}. Go back to it when ${second.site} is full. Say it early, and go together.`);
      if (to && first && to !== first) return say(`Switch to call ${to.n}, ${to.site}, when ${first.site} is full (three or more of them there), or after they stop us there twice. ${/35 seconds/.test(to.c.detail) ? 'Switch with 35 seconds left. ' : ''}Say it early, and go together.`);
      return say(first ? `Then switch. ${goInstead(from)}` : 'The plan has no second site yet. Ask your coach.'); }
    case 'not_come': { const x = callOn(thing) ?? calls.find((y) => y.n === h.call) ?? (h.foe ? calls.find((y) => y.c.title.includes(d.players[h.foe!] ?? ' ')) : undefined) ?? (thing ? undefined : calls.find((y) => y.leader === mine && splitDo(y.c.detail)[1]) ?? calls.find((y) => splitDo(y.c.detail)[1])), no = splitDo(x?.c.detail ?? '')[1];
      return say(no ? up(no) : 'The plan has no call about that. Play your normal game, and say it early.'); }
    case 'against_ability': { if (h.foe && is(/\bsmok/)) { const a = theirs.filter((y) => SMOKES.has(y) && moves.some((z) => z.m.player === h.foe && z.m.ability === y)), near = moves.filter((z) => z.m.player === h.foe && a.includes(z.m.ability) && h.spots.includes(z.m.place))[0]?.m.ability ?? a[0], c = near ? callOn(near) : calls.find((y) => y.attack === (only !== 1) && [...SMOKES].some((z) => y.c.title.includes(nice(z))));
        if (c) return say(callText(o, c.i));
        if (near) return say(only !== 1 ? `${nice(near)} ends after about ${counterOf(near)?.seconds ?? 15} seconds: wait behind cover, then go together.` : `${holding(near)}`); }
      const x = callOn(thing);
      if (x) return say(callText(o, x.i));
      if (!thing) return h.foe || h.agent ? answerTopic('foe_does', q) : say('Which ability? Say its name, for example "their wall".');
      const c = counterOf(thing), w = nice(thing), idea = !c ? '' : c.how === 'wait' ? `${w} ends after about ${c.seconds} seconds: wait behind cover, then go together.` : c.how === 'break' ? `Shoot ${w}, then go.`
        : c.how === 'hide' ? `Shoot ${w} or hide from it. They have no second one for about ${c.seconds} seconds.` : c.how === 'once' ? `Step in and back out: ${w} closes for ${c.seconds} seconds and comes only once.` : `Walk past ${w}, because it hears running.`, where = onSide(moves.filter((y) => y.m.ability === thing));
      return say(`${idea || 'Say it early, and do not go through it alone.'}${where.length ? ` Expect ${top(where)}.` : ''}`); }
  }
}
