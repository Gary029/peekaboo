// Boo's answers, part "them": What they do, and what to do when they do it. One case for each topic. The shared values come from boo-answers.ts.
import { abilityKind } from './ability-kinds.ts';
import type { Topic } from './boo-topics.ts';
import { isType, ownAbilities } from './boo-words.ts';
import { useOf } from './ability-use.ts';
import { operatorSpot } from './way-in.ts';
import { nice } from './cards.ts';
import { holding } from './counters.ts';
import { FEW } from './live-logic.ts';
import { SMOKES } from './match-plan.ts';
import { callText, stays, type Ask } from './player-side.ts';
import { myPage } from './my-page.ts';
import { lastNote, usualTitle } from './usual.ts';
import { answerTopic, BUY_OP, holds, list, type Asked, type Context } from './boo-answers.ts';

export function themAnswers(topic: Topic, q: Asked, c: Context): Ask | undefined {
  const {
    alive, at, both, called, calls, comes, d, down, eachOf, early, first, h, hits, is, line, live, mates, me, mine, missing,
    mostly, moves, o, onSide, only, operator, ownTool, pace, people, places, planted, say, second, sites, spike, spikeSide,
    theirSide, theirs, thing, top, waits
  } = c;
  switch (topic) {
    case 'they_plant': return say(`${is(/\bnext\b/) ? 'Nobody can know the next round. ' : ''}${missing ?? planted()}`);
    case 'they_speed': return say(pace());
    case 'they_op': return say(`${is(/\bstill up\b|\bright now\b|\bthis round\b|\balive\b/) ? 'I do not see the live game. ' : ''}${operator()}`);
    case 'against_op': if (is(BUY_OP)) return say(`The plan gives nobody of us an Operator. It costs 4,700 credits. ${mine?.first?.length ? 'On attack you go in first, so a rifle fits better. ' : ''}Our idea: buy one only when everybody else can still buy a rifle, and use it on defence${mine?.post ? ` at ${mine.post}` : ''}. Agree it with your coach.`);
    { const x = calls.find((y) => /Operator/.test(y.c.title) && (only === null || y.attack === (only === 0))); return say(`${x ? callText(o, x.i) : 'Do not cross that view alone. Smoke or flash it first.'} ${x ? '' : operator()}`); }
    case 'their_team': case 'their_type': {
      const all = (d.lineup[o.team] ?? []).map((p) => ({ p, a: mostly(p) })), some = h.type ? all.filter((x) => x.a && isType(x.a, h.type!)) : h.agent ? all.filter((x) => x.a === h.agent) : h.foe ? all.filter((x) => x.p === h.foe) : all, name = (x: typeof all[0]) => `${d.players[x.p] ?? x.p}${x.a ? ` (mostly ${nice(x.a)} here)` : ''}`;
      return say(some.length ? `${h.type ? `Their ${h.type}: ` : some === all ? 'Their last five in our data: ' : ''}${list(some.map(name))}. It can change.` : `I know no ${h.type ?? nice(h.agent ?? 'player')} of theirs here.`);
    }
    case 'foe_does': case 'foe_ability': {
      // "Evv plays Viper, right?": the player and the agent do not belong together.
      if (h.foe && h.agent && mostly(h.foe) && mostly(h.foe) !== h.agent) { const by = (d.lineup[o.team] ?? []).find((p) => mostly(p) === h.agent), x = moves.filter((y) => y.m.agent === h.agent && (!h.things.length || h.things.includes(y.m.ability)));
        return say(`${d.players[h.foe]} is mostly on ${nice(mostly(h.foe)!)} here.${by ? ` ${d.players[by]} plays ${nice(h.agent)}.` : ''}${x.length ? ` Expect ${top(onSide(x))}.` : ''}`); }
      const foe = h.foe ?? (h.agent ? (d.lineup[o.team] ?? []).find((p) => mostly(p) === h.agent) ?? null : null);
      const a = thing && (theirs.includes(thing) || topic === 'foe_ability') ? thing : null, near = moves.filter((x) => (!h.site || places[x.m.place].name.startsWith(`${h.letter} `)) && (!a || h.things.includes(x.m.ability))),
        by = near.filter((x) => (h.foe ? x.m.player === h.foe && (!h.agent || x.m.agent === h.agent) : h.agent ? x.m.agent === h.agent : true)), who = foe ? d.players[foe] ?? foe : h.agent ? `their ${nice(h.agent)}` : null;
      // "How do I stop their Neon": what we can do, not only what they did.
      if (!a && is(/\bhow (?:do|can|should|to)\b.*\b(?:stop|beat|fight|counter|deal|handle|punish)\b/) && who) { const own = ownAbilities(d, mine).find((x) => ['trap', 'smoke', 'burn', 'flash', 'scout', 'wall'].includes(abilityKind(x))), use = own && useOf(own, 'defend');
        return say(`Our idea: do not meet ${who} alone in the open. Stay behind cover with a teammate close, so one of you trades.${use ? ` Your ${nice(own)}: ${use}.` : ''} ${foe ? people(foe)[0] ?? '' : ''}`); }
      const stands = foe && !a && !is(/\b(?:util\w*|abilit\w*|stuff|set ?ups?|put|puts|use|uses)\b/) ? people(foe, h.agent) : [];
      const none = theirSide && by.length && !by.some((x) => x.side === theirSide) ? `We counted nothing clear when they ${theirSide}.` : '';
      if (stands.length || by.length) return say([none, ...(by.length ? stands.slice(0, 1) : stands), by.length && (a || !stands.length) ? `Expect ${eachOf(by)}.` : by.length ? `Expect ${top([...by].sort((x, y) => y.m.n / y.m.rounds - x.m.n / x.m.rounds).slice(0, 1))}.` : '', is(/\bmoves?\b|\bsame\b/) && !stands.length ? by.some((x) => x.m.n >= x.m.rounds / 2) ? 'That is most rounds, not every round.' : 'So they change it: no place is used in most rounds.' : ''].filter(Boolean).join(' '));
      if (!who && !a) return answerTopic(h.site ? 'at_site' : 'watch_for', q);
      if (a && who) { const any = moves.filter((x) => (h.foe ? x.m.player === h.foe : x.m.agent === h.agent)); if (any.length) return say(`We counted no clear ${nice(a)} habit there. Expect ${top(onSide(any))}.`); }
      return say(`We counted no clear habit ${a ? `with ${nice(a)}` : `of ${who}`}${h.site ? ` at ${h.site}` : ''} here.`);
    }
    case 'at_site': { if (missing) return say(missing);
      // What waits for us at a site is what they do on defence, unless the question says another side.
      const all = moves.some((x) => x.side === 'defend') && only !== 1 ? moves.filter((x) => x.side === 'defend') : moves,
        here = all.filter((x) => (h.place !== null ? x.m.place === h.place : h.site ? places[x.m.place].name.startsWith(`${h.letter} `) : true)), name = h.place !== null ? places[h.place].name : h.site,
        start = (o.people ?? []).filter((x) => x.kind === 'stand' && x.side !== (only === 1 ? 'defend' : '') && (x.what === name || (h.site && h.place === null && x.what.startsWith(`${h.letter} `)))).slice(0, 1).map((x) => `${usualTitle(d, x).replace(': ', ' ')}.`);
      const [spot] = only !== 1 && is(/\bplay|\bstand|\bsit|\bhold|\bwho|\bmany\b|\bcareful|\bwatch out|\bdanger|\bsafe|\brisk/) ? (early?.places ?? []).filter(([i]) => (h.place !== null ? i === h.place : places[i].kind === 'area' && (!h.letter || places[i].name.startsWith(`${h.letter} `)))) : [];
      if (spot) start.push(`Early, one of them was at ${called(spot[0])} in ${spot[1]} of ${early!.rounds} rounds.`);
      const op = only !== 1 && h.place !== null ? (o.people ?? []).find((x) => { const i = x.kind === 'op' && x.side === 'defend' ? operatorSpot(d, o.team, o.map, x) : null; return i !== null && called(i) === called(h.place!); }) : undefined;
      if (op) start.push(`${usualTitle(d, op).replace(': ', ' ')}, seen most there${lastNote(op)}.`);
      return say([here.length ? `${name ? `At ${name}, expect` : 'Expect'} ${top(onSide(here))}.` : '', ...start].filter(Boolean).join(' ') || `I know no habit of theirs at ${name ?? 'that place'}.${h.place !== null && moves.some((x) => places[x.m.place].name[0] === name?.[0] && / /.test(name)) ? ` Near it, expect ${top(onSide(moves.filter((x) => places[x.m.place].name.startsWith(`${name![0]} `))))}.` : ''}`); }
    case 'their_side': { if (theirSide === 'attack') return say(`On attack, expect ${top(moves.filter((x) => x.side === 'attack' && x.m.rounds >= 20)).replaceAll(' when they attack', '') || 'no clear ability habit'}. ${planted()}`);
      const l = moves.filter((x) => x.side === 'defend' && x.m.rounds >= 20), [busy] = (early?.places ?? []).filter(([i]) => places[i].kind === 'area').sort((a, b) => b[1] - a[1]), op = (o.people ?? []).some((x) => x.kind === 'op' && x.side === 'defend');
      return say(`On defence, expect ${top(l).replaceAll(' when they defend', '') || 'no clear ability habit'}. ${busy && early!.rounds >= FEW ? `Early, one of them was at ${called(busy[0])} in ${busy[1]} of ${early!.rounds} rounds.` : ''} ${op ? (o.people ?? []).filter((x) => x.kind === 'op' && x.side === 'defend').slice(0, 1).map((x) => { const i = operatorSpot(d, o.team, o.map, x); return `${usualTitle(d, x).replace(': ', ' ')}${i !== null ? `, seen most at ${called(i)}` : ''}${lastNote(x)}.`; }).join('') : ''}`); }
    case 'mid': { if (!is(/\bmid|\bmiddle/) && h.spots.length) return answerTopic((o.ways ?? []).some((w) => h.spots.some((i) => w.names.includes(called(i)))) ? 'my_way' : 'at_site', q);
      const l = moves.filter((x) => x.m.rounds >= FEW && /^Mid\b/.test(places[x.m.place].name));
      return say(`${l.length ? `In the middle, expect ${top(onSide(l))}.` : 'We counted no clear habit of theirs in the middle.'}${is(/\bwe|i|our|who\b/) ? ' The plan puts nobody of us there: agree with your coach who looks first.' : ''}`); }
    case 'watch_for': if (h.place !== null) return answerTopic('at_site', q);
      // The same as "Who I watch" on My page.
      { const w = mine && !h.site && !h.foe ? myPage(d, {}, o, me, live)?.watch : null;
        if (w) return say(`${w.title.replace(/ \(they (attack|defend)\)$/, ', when they $1')}. ${w.we.replace(`${mine!.name} (${nice(mine!.agent ?? '')}) leads.`, 'You lead.')}`); }
      return say(moves.length ? `Expect ${top(onSide(moves))}.${/They can read/.test(mine?.tell ?? '') && is(/\bmy|me\b/) ? '' : first && only !== 1 ? ` We still start at ${first.site}.` : ''}` : 'No habit of theirs stands out here.');
    case 'their_money': if (is(/\bpistols?\b/) && o.pistol?.length) return say(o.pistol.at(-1)!);
      return say(o.money || 'We have too few of their rounds to say what they buy.');
    case 'their_pistol': if (is(/\bwins?\b|\bwon\b|\bwinning\b/) && is(/\bhow (?:often|many|much|good)\b|\brate\b|\bpercent|\busually\b/) && !is(/\bafter\b/) && o.pistolWins) return say(o.pistolWins);
      if (only === 1 && !is(/\blos|\bafter\b|\bwin|\bwon|\bsecond\b/) && o.pistol?.[0]?.startsWith('When they defend')) {
      const x = o.pistol.find((y) => y.startsWith('When they attack')); return say(x ?? 'We counted nothing clear for their pistol round on attack.'); }
      return say((is(/\blos|\bafter\b|\bwin|\bwon|\bsecond\b/) ? o.pistol?.at(-1) : o.pistol?.slice(0, 2).join(' ')) || 'We know too little about their pistol rounds. Ask your coach.');
    case 'weak_site': return say(`Past results at one site did not come back in later matches, so I cannot name a weak site.${first ? ` The plan goes to ${first.site} first.` : ''}`);
    case 'fake_lurk': { const w = o.jobs.find((j) => /watch our back/.test(line(0, j)));
      return say(`Our counts do not show fakes, or who walks alone.${w ? ` On attack, ${w === mine ? 'you watch' : `${w.name} watches`} our back.` : ''} ${only === 0 ? '' : 'Wait for a second sign before you leave your site.'}`); }

    case 'they_rush': {
      if (missing) return say(missing);
      if (mine && is(/\bsmok/) && ownAbilities(d, mine).some((x) => SMOKES.has(x))) return answerTopic('my_smoke', q);
      // "They hit A and I am on C": the site they hit, not mine.
      const hit = h.t.match(/\b(?:hit|hits|hitting|rush|rushes|rushing|push|pushing|attack|attacking|execute|executing|go|going|on) (?:onto |to |on )?([abc])\b/)?.[1].toUpperCase(), s = sites.find((x) => x[0] === hit) ?? h.site ?? mine?.post;
      if (!s || !mine?.post) return say(s ? `${list(at(s).map((j) => j.name)) || 'Nobody'} ${holds(at(s).map((j) => j.name))} ${s}. The others come together, not one by one.` : 'Which site? Say for example "they rush A".');
      const text = line(1), has = ownAbilities(d, mine).filter((a) => text.includes(nice(a))), a = has.find((x) => SMOKES.has(x)) ?? has[0], use = !a ? 'Fall back' : SMOKES.has(a) ? `Close the way in with ${nice(a)}` : abilityKind(a) === 'trap' ? `Fall back behind your ${nice(a)}` : `Use ${nice(a)} as they come in`;
      return say(s === mine.post ? `You hold ${s}${mates(s).length ? ` with ${list(mates(s))}` : ' alone'}. ${use}, stay alive and wait for the others.${comes(s) ? ` Most of them come in from ${comes(s)!.from}.` : ''}` : `${is(/\bsmok/) && ownAbilities(d, mine).some((x) => SMOKES.has(x)) ? `Smoke ${comes(s)?.from ?? 'the way in'} if you can reach it from ${mine.post}. ` : ''}If you see it is three or more, go to ${s} and meet ${list(mates(s)) || 'the others'} first. Go in together, not one by one.`);
    }
    case 'rotate': {
      // What was told in this round counts too: three or more at another site is the sign to go.
      if (!h.letter && o.board?.side === 'attack' && !is(/\bthey\b/)) { const full = Object.entries(o.board.stand).filter(([, n]) => n >= 3).map(([l]) => sites.find((x) => x[0] === l)).find(Boolean);
        if (full) return say(full === mine?.post ? `Stay: they are at ${full}, and you hold it. Say it now, and let the others come to you.` : `Yes, go to ${full}: three or more were seen there. Meet ${list(mates(full)) || 'the others'} first. Say that ${mine?.post ?? 'your site'} is empty.`); }
      if (missing) return say(missing);
      const sure = is(/\b(?:all|three|four|five|3|4|5|everyone|whole team|spike)\b/) && !is(/\b(?:one|1|two|2)\b/), here = h.t.match(/\b(?:i am|im|i m) (?:on|at|in|holding) ([abc])\b/)?.[1].toUpperCase(), post = sites.find((x) => x[0] === here) ?? mine?.post,
        hit = h.t.match(/\b(?:hit|hits|hitting|rush|rushing|push|pushing|attack|attacking|go|going|execute) (?:onto |to |on )?([abc])\b/)?.[1].toUpperCase(), s = sites.find((x) => x[0] === hit) ?? h.site;
      if (here && s && s !== post && !sure) return say(`Stay at ${post} until somebody sees three or more at ${s}, or the spike. Then go to ${s} together, and do not go in one by one.`);
      if (is(/\bthey\b.*\brotat/) && !is(/\b(?:i|we)\b/)) return say('We do not count how fast they move to another site.');
      if (s && mine?.post === s && !is(/\b(?:leave|from|off)\b/)) return say(`You hold ${s}, so stay. Say it now, and let the others come to you.`);
      const often = s && is(/\b(?:never|empty|leave)\b/) ? `${planted()} ` : '';
      return say(sure ? `Yes, go to ${s ?? 'that site'} now and meet ${list(s ? mates(s) : []) || 'the others'} first. Say that ${mine?.post ?? 'your site'} is empty.` : `Not yet. ${often}Stay at ${mine?.post ?? 'your site'} until somebody sees three or more at another site, or the spike. One ability or one kill is not enough.`);
    }
    case 'they_planted': { if (is(/\bwhere (?:do|does|are|will|would) (?:they|x?foe)\b|\bdo they (?:do|hide|play|push|sit|stand|hold)\b/)) return say('We do not count where they stand after a plant. Check the close corners together, and trade.');
      if (h.count) return say(down(...h.count, 'they')); if (is(/\b(?:last|only one|alone|clutch)\b/)) return say(`Alone it is rarely won. Go only if one of them is left or they are far away. If not, save your gun. ${down(1, 2, 'they')}`); const go = is(/\bwho\b/) ? o.jobs.find((j) => j.first?.length) : null, a = ownTool();
      return say(`${go ? `The plan names nobody for it. Our idea: ${go === mine ? 'you go' : `${go.name} goes`} first and the closest teammate right behind. ` : ''}${a ? useOf(a, 'retake') ? `Our idea for ${nice(a)}: ${useOf(a, 'retake')}. ` : `${nice(a)} first, just before you go in. ` : ''}Meet first, then go in together, not one by one.${mine?.post && h.site && mine.post !== h.site ? ` You come from ${mine.post}.` : ''} Two or more fewer than them? Think about saving.`); }
    case 'we_planted': { if (!h.count && is(/\b(?:last|only one|alone|clutch|solo)\b/)) return say('You are alone, so do not go and look for them. Hide where you can see or hear the spike. When you hear the defuse, peek: they must stop or die. A full defuse takes 7 seconds, and the half at 3.5 stays.');
      if (h.count && !is(/\bdefus|\bstick/)) return say(`${down(...h.count, 'we')} Our idea: hide until you hear the defuse, then peek.`); const a = ownAbilities(d, mine).find((x) => abilityKind(x) === 'trap');
      if (is(/\bdefus|\bstick/)) return say(`Peek together as soon as you hear it: a full defuse takes 7 seconds, and the half at 3.5 stays. ${ownTool() ? `${nice(ownTool()!)} first.` : 'An ability on the spike first, if you have one.'}`);
      const tool = ownTool(), i = tool && useOf(tool, 'planted');
      return say(`${i ? `Our idea for ${nice(tool)}: ${i}. ` : ''}${a && mine && !i ? `Put ${nice(a)} on the way they come back, then hold` : 'Hold'} two different angles on the spike, behind cover, and trade. ${is(/\bhide|\bpeek/) ? 'Hide until you hear the defuse, then peek together.' : 'Do not look for a fight.'}`); }
    case 'how_they_retake': if (is(/\bthey (?:have |just |already )*plant/)) return answerTopic('they_planted', q);
      return say('We do not count retakes: not if they save, not the way they come back. Be ready for both. Hold two different angles on the spike, and trade.');
    case 'numbers': { const last = is(/\b(?:last|only one|alone|clutch)\b/), c = h.count ?? (is(/\bmanup\b|\b(?:we|i) (?:got|get|have|had) (?:the )?first\b|\bfirst (?:pick|kill|blood)\b|\b(?:they|them) lost (?:one|a player)\b|\bup (?:one|two)\b/) ? [5, 4] : last ? [1, 2] : [4, 5]) as [number, number];
      if (spikeSide === 'we' && is(/\bdefus|\bstick/)) return answerTopic('we_planted', q);
      return say(down(c[0], c[1], spikeSide)); }
  }
}
