// Boo's answers, part "rest": Ways in, the spike, single situations and what to buy. One case for each topic. The shared values come from boo-answers.ts.
import type { Topic } from './boo-topics.ts';
import { ownAbilities } from './boo-words.ts';
import { useOf } from './ability-use.ts';
import { gameFact } from './game-facts.ts';
import { nice } from './cards.ts';
import { FEW } from './live-logic.ts';
import { SMOKES, splitDo } from './match-plan.ts';
import { stays, type Ask } from './player-side.ts';
import { usualTitle } from './usual.ts';
import { answerTopic, list, low, sentences, up, type Asked, type Context } from './boo-answers.ts';

export function restAnswers(topic: Topic, q: Asked, c: Context): Ask | undefined {
  const {
    alive, at, both, callAt, called, calls, comes, d, early, first, firstOf, h, inShort, is, key, line, mates, me, mine,
    moment, mostly, moves, o, only, other, ownTool, places, say, second, sites, stood, theirs, toMe, top, wayFor
  } = c;
  switch (topic) {
    case 'spike_who': return say(`The plan does not name who carries it. ${first ? `Our idea: not ${o.jobs.find((j) => j.first?.includes(first.i))?.name ?? 'the first one in'}, who goes in first. ` : ''}Give it to somebody in the middle of the group, and say it if you drop it.`);
    case 'my_way': {
      if (only === 1) return answerTopic('they_come', q);
      const w = wayFor(h.call ? h.call - 1 : h.site ? callAt(h.site)?.i : undefined) ?? (h.site || h.call ? undefined : o.ways?.[0]), other = h.spots.find((i) => w && !w.names.includes(called(i)));
      if (h.spots.length > 1 && !h.spots.some((i) => w?.steps.includes(i)) && is(/\bsafe|\bempt/)) return answerTopic('they_push', q);
      const asked = calls.find((x) => x.n === h.call);
      if (!w && asked) return say(`Call ${asked.n}: ${splitDo(asked.c.detail)[0]}${asked.attack ? ' We name no other way in for it.' : ''}`);
      if (!w) return say(h.site && !callAt(h.site) ? `The plan does not go to ${h.site}.${first ? ` We go to ${first.site} first.` : ''}` : 'The plan names no way in yet. Ask your coach.');
      const lead = firstOf(w.call), rest = o.ways!.find((x) => x !== w);
      return say(`${other !== undefined ? `Not through ${called(other)}. ` : ''}Call ${w.call + 1}: ${w.names.join(', then ')}, onto ${w.site}. ${lead === mine ? 'You go in first.' : `${lead?.name ?? 'The first one'} goes in first, so stay close behind.`} ${toMe(o.careful?.[w.call] ?? '') || o.onWays?.[w.call] || (rest && !h.site && !h.call ? `Call ${rest.call + 1} goes in from ${rest.from}.` : '')}`);
    }
    case 'they_come': { const l = (h.site ? [h.site] : mine?.post ? [mine.post] : sites).flatMap((s) => { const c = comes(s); return c ? [`At ${s} most of them come in from ${c.from}: ${c.share} of their players, in ${c.rounds} rounds with three or more there.${c.next ? ` Some come from ${c.next}.` : ''}`] : []; });
      return say(l.length ? l.join(' ') : `We have too few of their attacks${h.site ? ` on ${h.site}` : ''} to say which way they come.`); }
    case 'they_push': {
      if (!early || early.rounds < FEW) return say('We have too few of their defence rounds to say where they are early.');
      if (h.spots.length > 1) { const l = [...h.spots].sort((a, b) => stood(a) - stood(b)), n = (i: number) => (stood(i) ? `${stood(i)} of ${early.rounds} rounds` : 'almost never');
        return say(`${called(l[0])} was emptier early: somebody stood there ${stood(l[0]) ? `in ${n(l[0])}` : n(l[0])}, and at ${called(l[1])} ${stood(l[1]) ? `in ${n(l[1])}` : n(l[1])}. It can change, so look first.`); }
      const i = h.spots[0], use = i === undefined ? [] : moves.filter((x) => x.side === 'defend' && x.m.place === i);
      if (i !== undefined) return say(`${stood(i) ? `One of them was at ${called(i)} early in ${stood(i)} of ${early.rounds} defence rounds.` : `They were almost never at ${called(i)} early, in ${early.rounds} defence rounds.`}${use.length ? ` Expect ${top(use).split(', and ')[0]}.` : ''}`);
      const where = is(/\b(?:stand\w*|sit\w*|hold\w*|positions?|set up)\b/); // where they are counts the sites too, where they push does not
      const l = early.places.filter(([k]) => (places[k].kind === 'area' || (where && places[k].kind === 'site')) && (!h.letter || places[k].name.startsWith(`${h.letter} `))).slice(0, 3);
      return say(l.length ? `Early on defence, one of them was most often at ${list(l.map(([k, n], x) => `${called(k)} (${n}${x ? '' : ` of ${early.rounds} rounds`})`))}. Early means 5 to 20 seconds in.` : 'No early place of theirs stands out.');
    }
    case 'round_start': { const w = wayFor(mine!.call ?? undefined) ?? o.ways?.[0];
      return say([only !== 1 && (w ? `On attack, start with the others on the way in for call ${w.call + 1}: ${w.names[0]}. Do not go ahead alone.` : 'On attack, start together and do not go ahead alone.'),
        only !== 0 && `On defence, be at ${mine!.post ?? 'your site'} first. ${sentences(line(1)).filter((x) => /^(?:Take one|Keep|Use)/.test(x)).slice(0, 1).join('') || 'Set up, then stay alive.'}`].filter(Boolean).join(' ')); }
    case 'my_pistol': { const them = o.pistol?.find((y) => y.startsWith(only === 1 ? 'When they attack' : 'When they defend'));
      return say(`The plan has no special pistol job for you, so keep your normal one. ${only === 1 ? `Hold ${mine!.post ?? 'your site'}.` : first ? `${mine!.first?.includes(first.i) ? 'Go in first' : 'Go in together'} at ${first.site}.` : ''} ${them ? sentences(them).slice(0, 1).join(' ') : ''}`); }
    case 'our_lurk': { const w = o.jobs.find((j) => /watch our back|look back/.test(line(0, j)));
      return say(`${w ? `${w === mine ? 'You watch' : `${w.name} watches`} our back on attack.` : 'The plan names nobody to watch our back. Agree it before the round.'} Nobody goes off alone in this plan.`); }
    case 'real_or_fake': { const show = calls.find((x) => /^Show two early/.test(inShort(x.c)) && (!h.call || x.n === h.call)), two = show && [o.jobs.find((j) => j.first?.includes(show.i))?.name, o.jobs.find((j) => /Show early with them/.test(j.text))?.name].filter(Boolean);
      return say(show ? `Call ${show.n} shows two early${two?.length === 2 ? `, ${two.join(' and ')},` : ''} so they use their ability. Then we really go to ${show.site ?? 'the site'}.` : `We really go${first && only !== 1 ? ` to ${first.site}` : ''}. The plan has no fake.`); }
    case 'nobody_there': { const w = o.calls.map((_, i) => ({ i, at: mine ? stays(o, me, i) : null })).find((x) => x.at && h.spots.some((s) => places[s].name === x.at));
      if (w) return say(`Good, then nobody comes from behind. Stay at ${w.at} and keep watching while the others go: that is your job on call ${w.i + 1}. Our idea: go to them when they plant or call you.`);
      return say(only === 1 ? `Stay at ${mine?.post ?? 'your site'}. Quiet can mean that they wait, so do not walk out to look.` : `Then the site can be nearly empty. Our idea: go in together, plant, and leave one player looking back.${second ? ' If it is a trap, switch early.' : ''}`); }
    case 'game_fact': if (h.things.length && is(/\blasts?\b|\bhow long\b/)) return answerTopic('what_is_it', q);
      return say(gameFact(h.t));
    case 'they_ult': return say('We do not count ultimates. Our idea: say before the round which ones they have, do not all stand in one place, and go after they used one.');
    case 'keep_dying': { const i = h.spots[0], n = i === undefined ? 0 : stood(i), t = both.map((k) => line(k).match(/([^ .]+) trades you\./)?.[1]).find(Boolean);
      return say(`Do not look there first in the next round: come later, or from another side. ${t ? `Ask ${t} to come with you and trade.` : 'Ask somebody to come with you and trade.'}${n && early ? ` One of them was at ${called(i)} early in ${n} of ${early.rounds} rounds.` : ''}`); }
    case 'tool_lost': { const a = ownTool();
      return say(`Say it at once, because somebody is close to ${a ? `your ${nice(a)}` : 'it'}. Do not go and look alone. ${only === 0 ? 'Stay with the group.' : `Stay behind cover at ${mine?.post ?? 'your site'} until help comes.`}`); }
    case 'help_late': return say(`Our idea: wait behind cover until it is there, then go in together. If it does not come, say so${second ? ` and switch to ${second.site}` : ' and choose again'}. Do not go in one by one.`);
    case 'my_move': { const a = ownTool();
      return say(`The plan does not say. Our idea: ${a && useOf(a, moment) ? `${useOf(a, moment)}. Stay close enough that somebody can trade you.` : 'go in with the others, so somebody can trade you, and keep your fast move to get out.'}${is(/\bbehind\b|\bflank/) ? ' Behind them you are alone.' : ''}`); }
    case 'info_or_hold': return say(`${only === 0 ? 'Go with the group. Look only together.' : `Hold ${mine!.post ?? 'your site'}.`} ${sentences(line(1)).filter((x) => /^(?:Take one|Keep|Use)/.test(x)).slice(0, 1).join('')} Staying alive is worth more than one kill.`);
    case 'agent_change': { const all = (h.foe ? [h.foe] : d.lineup[o.team] ?? []).map((p) => { const n = new Map<string, number>(); for (const [k, v] of Object.entries(d.playerRounds)) { const x = k.split('|'); if (k.startsWith(`${key}|`) && x[3] === p && x[4]) n.set(x[4], (n.get(x[4]) ?? 0) + v[0]); } return { p, l: [...n].sort((a, b) => b[1] - a[1]) }; }).filter((x) => x.l.length),
        more = all.filter((x) => x.l.length > 1);
      return say(!all.length ? 'We have too few of their rounds here to say.' : more.length ? `Yes, some do here. ${more.slice(0, 3).map((x) => `${d.players[x.p] ?? x.p}: mostly ${nice(x.l[0][0])}, also ${list(x.l.slice(1, 3).map((y) => nice(y[0])))}.`).join(' ')}` : `Not on this map in our data. ${all.length === 1 ? `${d.players[all[0].p] ?? all[0].p} always played ${nice(all[0].l[0][0])}.` : 'Each of them kept one agent.'}`); }
    case 'mate_alone': { const m = h.mate, by = m && ([0, 1] as const).map((k) => line(k, m).match(/([^ .]+) trades you\./)?.[1] ?? o.jobs.find((j) => line(k, j).includes(`Trade ${m.name}.`))?.name).find(Boolean);
      return say(`Go with ${m?.name ?? 'them'} and trade at once. ${by ? `In the plan ${by === mine?.name ? 'you trade' : `${by} trades`} ${m!.name}. ` : ''}After the round, ask for one thing: wait until we all go.`); }
    case 'target': { const l = (o.people ?? []).filter((x) => x.kind === 'first').slice(0, 2);
      return say(`We do not say who is weak. ${l.length ? l.map((x) => `${usualTitle(d, x).replace(': ', ' ')}.`).join(' ') : ''} Look for the one who stands alone, and go together.`); }
    case 'rotate_way': { const s = h.site && h.site !== mine?.post ? h.site : null, lane = comes(s)?.from;
      return say(`The plan names no way for it. Our idea: go behind our own sites, not through a place where nobody of us is${lane ? `, and not through ${lane}, where most of them come in` : ''}. Meet ${s && list(mates(s)) || 'the others'} first, then go in together.`); }
    case 'their_setup': {
      if (h.foe) return answerTopic('foe_does', q);
      if (!early || early.rounds < FEW) return say('We have too few of their defence rounds to say how they spread.');
      const l = sites.map((s) => ({ s, n: Math.max(0, ...early.places.filter(([k]) => places[k].name === s).map(([, n]) => n)) })).sort((a, b) => b.n - a.n), one = l.find((x) => x.s === h.site);
      return say(`${one ? `Early, one of them was on ${one.s} in ${one.n} of ${early.rounds} defence rounds. ` : ''}${one ? 'The others: ' : 'Early on defence, one of them was on '}${list(l.filter((x) => x !== one).map((x, i) => `${x.s} in ${x.n}${i || one ? '' : ` of ${early.rounds} rounds`}`))}. ${l[0].n - l.at(-1)!.n < early.rounds * 0.15 ? 'That is close to even, so look first.' : `So ${l.at(-1)!.s} was empty most often. Look first.`}`); }
    case 'once_inside': { const s = h.site ?? first?.site, x = moves.filter((y) => y.side === 'defend' && y.m.rounds >= FEW && s && places[y.m.place].name === s);
      return say(`The plan stops at the way in. Our idea: the first player looks at one side, the second at the other, the close corners first. Then take cover, and do not run to the back alone.${x.length ? ` Watch for ${top(x).split(', and ')[0]}.` : ''}`); }
    case 'what_buy': { const n = h.t.match(/\b(\d)(?: (\d))? ?k\b/), t = h.t.match(/\b(\d) ?thousand\b/), c = n ? Number(`${n[1]}.${n[2] ?? 0}`) * 1000 : t ? Number(t[1]) * 1000 : Number(h.t.match(/\b\d{3,4}\b/)?.[0] ?? NaN),
        rifle = 'a Vandal or Phantom (2,900)', idea = is(/\bpistol\b/) && !is(/\bafter\b|\bwin\b|\bwon\b|\blos/) ? `You have 800 credits. Light armor costs 400, and the rest is for abilities${ownAbilities(d, mine).some((a) => SMOKES.has(a)) ? ': your smokes first' : ''}.`
          : c >= 3900 ? `${up(rifle)} and heavy armor (1,000).` : c >= 3300 ? `${up(rifle)} and light armor (400).` : c >= 2900 ? `${up(rifle)} leaves nothing for armor, so ask a teammate to buy for you, or take a cheaper gun and armor.` : c ? 'That is not enough for a rifle and armor. Save together, or all buy a cheap gun and light armor.'
            : is(/\bsheriff\b/) && is(/\bshorty\b/) ? 'the Sheriff when you look over a long way, the Shorty when you hold a close corner.' : is(/\beco\b|\bsav(?:e|ing)\b|\bbroke\b/) ? `your abilities first${mine ? `, ${ownAbilities(d, mine).slice(0, 1).map(nice)} before the others` : ''}, then a cheap pistol. Keep enough so that everybody can buy a rifle next round.`
            : is(/\bbonus\b|\bkeep\b|\bwin\b|\bwon\b/) ? 'Keep the gun you have for one more round, and buy armor and abilities.' : `${up(rifle)} with armor when everybody can. If two of us cannot, save together.`;
      return say(`The plan does not say what to buy, your coach decides. Our idea: ${low(idea).replace(/^(?=You\b)/, '')}`); }
    case 'comms': return say(`Say three short things: where, how many, and which ability you saw or used. For example "three C Long, wall is up".${mine && calls.some((x) => x.leader === mine) ? ` You lead call ${list(calls.filter((x) => x.leader === mine).map((x) => String(x.n)))}, so you also say when we go.` : ''} After you die, say it once, then be quiet.`);
    case 'worked': return { kind: 'good' };
    case 'failed': return { kind: 'bad' };
    case 'undo': return { kind: 'undo' };
    case 'score': return { kind: 'score' };
    case 'next': return { kind: 'job' };
  }
}
