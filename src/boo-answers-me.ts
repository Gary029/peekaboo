// Boo's answers, part "me": My job, my page and my abilities. One case for each topic. The shared values come from boo-answers.ts.
import { abilityKind } from './ability-kinds.ts';
import type { Topic } from './boo-topics.ts';
import { isType, ownAbilities } from './boo-words.ts';
import { useOf, type Moment } from './ability-use.ts';
import { nice } from './cards.ts';
import { CLOUD9_GC } from './data.ts';
import { SIDES, SMOKES } from './match-plan.ts';
import { stays, type Ask } from './player-side.ts';
import { practise } from './my-page.ts';
import { answerTopic, HEAD, holds, list, low, sentences, type Asked, type Context } from './boo-answers.ts';

export function meAnswers(topic: Topic, q: Asked, c: Context): Ask | undefined {
  const {
    alive, allSpots, at, both, callAt, calls, comes, d, down, early, first, firstOf, h, hits, is, line, live, mates, me,
    mine, missing, moment, myCovers, mySpots, o, ofMate, only, other, ownTool, part, partOf, places, say, spikeSide, spy,
    stood, ult, wayFor, wholePart
  } = c;
  switch (topic) {
    case 'job_all': return mine && only !== null ? say(line(only)) : { kind: 'job' };
    case 'job_attack': return say(line(0));
    case 'job_defence': return say(line(1));
    case 'my_site': return say(only === 0 && first ? `On attack we start at ${first.site}. ${line(0)}` : !mine!.post ? 'The plan gives you no site yet. Ask your coach.'
      : `${missing ? `${missing} ` : h.site && !is(/\bor\b/) ? h.site === mine!.post ? 'Yes. ' : 'No. ' : ''}On defence you hold ${mine!.post}${mates(mine!.post).length ? ` with ${list(mates(mine!.post))}` : ' alone'}. ${sentences(line(1)).filter((x) => /^(?:Keep|Use|Take)/.test(x)).join(' ')}`);
    case 'am_i_first': {
      const asked = calls.find((x) => x.n === h.call && x.attack);
      if (asked) return say(mine!.first?.includes(asked.i) ? `Yes, you go first on call ${asked.n}, at ${asked.site}.` : `No. ${firstOf(asked.i)?.name ?? 'Nobody'} goes first on call ${asked.n}.`);
      const l = hits.filter((x) => mine!.first?.includes(x.i)).map((x) => `on call ${x.n} at ${x.site}`), others = o.jobs.flatMap((j) => { const c = hits.filter((x) => j !== mine && j.first?.includes(x.i)).map((x) => `call ${x.n}`); return c.length ? [`${j.name} goes first on ${list(c)}.`] : []; });
      return say(l.length ? `Yes, you go first ${list(l)}. ${l.length < hits.length ? others.join(' ') : ''}` : `No. ${others.join(' ') || 'The plan has no call for our attack yet.'}`);
    }
    case 'who_trades_me': case 'who_do_i_trade': {
      const on = calls.find((x) => x.n === h.call && x.attack), whom = h.mate ?? (topic === 'who_trades_me' ? mine : undefined);
      // For one call: the plan names somebody else on the next one.
      // "Who does leelee trade?" is the other way round: not who trades them.
      const name = h.mate?.name.toLowerCase();
      if (h.mate && name && is(new RegExp(`\\bwho(?:m)? (?:does|do|is|should|will|must|can) \\w+ (?:supposed to |going to |meant to |have to )?trad`)) && !is(/\bdo i\b|\bam i\b/)) { const m = h.mate, whomIn = (s: string) => s.match(/\bTrade ([^ .]+)\./)?.[1], you = (w: string) => (w === mine?.name ? 'you' : w);
        if (on) { const w = whomIn(wholePart(m, on.n)); return say(w ? `On call ${on.n}, ${m.name} trades ${you(w)}.` : `On call ${on.n}, the plan gives ${m.name} nobody to trade.`); }
        return say(([0, 1] as const).filter((k) => only === null || k === only).map((k) => { const w = whomIn(line(k, m)) ?? o.jobs.find((j) => line(k, j).includes(`${m.name} trades you.`))?.name; return `${SIDES[k]}, ${w ? `${m.name} trades ${you(w)}` : `the plan gives ${m.name} nobody to trade`}.`; }).join(' ')); }
      if (on && whom) { const w = o.jobs.find((j) => wholePart(j, on.n).includes(`Trade ${whom.name}.`))?.name ?? wholePart(whom, on.n).match(/([^ .]+) trades you\./)?.[1];
        return say(w ? `On call ${on.n}, ${w === mine?.name ? 'you trade' : `${w} trades`} ${whom === mine ? 'you' : whom.name}.` : `On call ${on.n}, the plan names nobody to trade ${whom === mine ? 'you' : whom.name}. Agree it before the round.`); }
      if (on && mine) { const w = wholePart(mine, on.n).match(/\bTrade ([^ .]+)\./)?.[1], lead = o.jobs.find((j) => j.first?.includes(on.i));
        return say(w ? `On call ${on.n}, trade ${w}.` : `On call ${on.n}, the plan names nobody for you to trade. ${lead === mine ? 'You go in first.' : `${lead ? `${lead.name} goes in first. ` : ''}Go in after the first two.`}`); }
      // About a teammate: "who is supposed to trade leelee?"
      if (h.mate && !is(/\bdo i\b|\bam i\b|\bme\b/)) { const m = h.mate, l = ([0, 1] as const).filter((k) => only === null || k === only).map((k) => { const w = line(k, m).match(/([^ .]+) trades you\./)?.[1] ?? o.jobs.find((j) => line(k, j).includes(`Trade ${m.name}.`))?.name; return `${SIDES[k]}, ${w && w === mine?.name ? 'you trade' : w ? `${w} trades` : k && m.post && o.jobs.filter((j) => j.post === m.post).length === 1 ? `nobody is near: at ${m.post} nobody can trade` : 'the plan names nobody to trade'} ${m.name}.`; }); return say(l.join(' ')); }
      if (topic === 'who_trades_me') {
      const l = both.map((k) => { const w = line(k).match(/([^ .]+) trades you\./)?.[1], back = o.jobs.find((j) => j !== mine && line(k, j).includes(`Trade ${mine!.name}.`));
        const near = k && mine!.post ? mates(mine!.post) : [], own = k ? [] : hits.filter((x) => mine!.first?.includes(x.i)).map((x) => `call ${x.n}`), front = [...new Set(hits.flatMap((x) => o.jobs.filter((j) => j !== mine && j.first?.includes(x.i)).map((j) => j.name)))];
        return `${SIDES[k]}, ${w || back ? `${w ?? back!.name} trades you` : near.length ? `${list(near)} ${near.length > 1 ? 'are' : 'is'} at ${mine!.post} with you, so you trade each other` : k && mine!.post
          ? `nobody is near: you are alone at ${mine!.post}, so stay alive and call for help` : /watch our back/.test(line(k)) ? 'you watch our back, so nobody is close: stay alive and call for help'
            : own.length ? `you go in first on ${list(own)}. The plan names nobody behind you there, so agree who stays close enough to trade you${front.length ? `. On the other call you go in after ${list(front)}` : ''}` : front.length ? `you go in after ${list(front)}. The plan names nobody, so stay close enough that they can trade you` : 'the plan names nobody, so stay close to the others'}.`; });
      return say(`${only !== 0 && h.site && mine!.post && h.site !== mine!.post ? `You hold ${mine!.post}, not ${h.site}. ` : ''}${l.join(' ')}`);
      }
      const l = both.flatMap((k) => { const w = line(k).match(/\bTrade ([^ .]+)\./)?.[1]; return w ? [`${SIDES[k]}, trade ${w}.`] : []; }), lead = hits.flatMap((x) => { const j = o.jobs.find((y) => y.first?.includes(x.i)); return j && j !== mine ? [`${j.name} goes first on call ${x.n}`] : []; });
      return say(l.length ? l.join(' ') : `The plan names nobody for you to trade.${lead.length ? ` On attack, ${list(lead)}. Go in after the first two.` : ''}`);
    }
    case 'alone': {
      if (h.call && calls.find((x) => x.n === h.call)?.attack) return answerTopic('call_n', q);
      const s = h.site ?? mine!.post;
      if (!s) return say('The plan gives you no site yet. Ask your coach.');
      if (s !== mine!.post) return say(`You are not at ${s} on defence: ${list(mates(s)) || 'nobody'} ${holds(mates(s))} it. You hold ${mine!.post}${mates(mine!.post!).length ? ` with ${list(mates(mine!.post!))}` : ' alone'}.`);
      if (only !== 1 && is(/\bgo(?:es|ing)? in\b|\bentry\b|\bpush\w*\b/)) {
        const toAttack = { ...q, h: { ...h, side: 'attack' as const, site: null, letter: null, mate: null } }, parts = [answerTopic('who_first', toAttack), answerTopic('who_trades_me', toAttack)];
        return say(parts.flatMap((x) => (x.kind === 'answer' ? [x.say] : [])).join(' '));
      }
      const lone = is(/\b(?:alone|solo|by myself|on my own)\b/);
      return say(mates(s).length ? `${lone ? 'No, ' : ''}${list(mates(s))} ${mates(s).length > 1 ? 'are' : 'is'} at ${s} with you on defence.` : `${lone ? 'Yes' : 'Nobody'}${lone ? ',' : ':'} on defence you hold ${s} alone. Stay alive and call for help.`);
    }
    case 'my_smoke': {
      const has = ownAbilities(d, mine).filter((a) => SMOKES.has(a) || abilityKind(a) === 'wall'), can = o.jobs.filter((j) => j !== mine && ownAbilities(d, j).some((a) => SMOKES.has(a))).map((j) => j.name);
      if (!has.length) return say(`You have no smoke. ${can.length ? `${list(can)} can smoke.` : ''} ${o.spots?.length ? allSpots() : is(/\bbefore\b|\bafter\b|\bwait\b|\bwhen\b/) ? 'Wait until the smoke is there, then go in together.' : ''}`);
      const chosen = mySpots(has);
      if (chosen && !spikeSide) return say(chosen);
      const mySmoke = has.find((a) => SMOKES.has(a)) ?? has[0], planned = !spikeSide && (only === 0 || h.site || h.call) ? myCovers(mySmoke) : '';
      if (planned) return say(planned);
      // One line for each call they ask about: the job says which smoke goes where.
      const jobSmokes = !spikeSide && only !== 1 && !is(/\b(?:they|them)\b/) ? hits.filter((x) => (h.call ? x.n === h.call : !h.site || x.site === h.site)).flatMap((x) => { const m = wholePart(mine, x.n).match(/\bsmoke ([^.]*?) with ([A-Z][a-z ]+)\./); return m ? [`Call ${x.n}: smoke ${m[1]} with ${m[2]}.`] : []; }) : [];
      if (jobSmokes.length && (h.call || h.site)) return say(jobSmokes.join(' '));
      if (spikeSide) return say(`The plan does not say. Our idea for ${nice(mySmoke)}: ${useOf(mySmoke, moment)}.`);
      if (!has.some((a) => SMOKES.has(a)) && only !== 1) { const w = wayFor((h.site ? callAt(h.site)?.i : undefined) ?? first?.i); return say(`The plan names no spot for your ${nice(has[0])}.${w ? ` Our idea: use it to cover the way in from ${w.from} at ${w.site}, when you go in.` : ' Agree it with your coach.'}`); }
      // "They rush C, what do I smoke": the way they come in counts, not the site that we hold.
      const come = h.site && only !== 0 && is(/\b(?:they|them|their|rush\w*|come|coming)\b/) ? comes(h.site) : null, own = has.find((a) => SMOKES.has(a));
      if (come && own) return say(`${nice(own)} on ${come.from}, because most of them come in there at ${h.site}. ${mine!.post === h.site ? '' : `If you cannot reach it from ${mine!.post}, go and meet ${list(mates(h.site!)) || 'the others'} first.`}`);
      const call = only !== 1 && h.site ? callAt(h.site) : null, tool = has.find((a) => SMOKES.has(a));
      if (call && tool) return say(`For call ${call.n}: ${nice(tool)} at ${h.site}, just before the first player goes in. The plan does not name the exact spot, so agree it with your coach.`);
      if (only === 0 && h.site && !call && tool) return say(`The plan does not go to ${h.site}. If we do: ${nice(tool)} there, just before the first player goes in. Agree the exact spot with your coach.`);
      const l = part(/smoke|the same|Keep/i), m = (['attack', 'defend'] as const).filter((s) => only === null || (s === 'attack') === (only === 0)).flatMap((s) => {
        const x = (live.moves[`${CLOUD9_GC}|${o.map}|${s}`] ?? []).filter((y) => y.player === me && has.includes(y.ability)).sort((p, r) => r.n / r.rounds - p.n / p.rounds)[0];
        return x ? [`at ${places[x.place].name} for it ${s === 'attack' ? 'on attack' : 'on defence'}`] : []; });
      return say(`${l || 'The plan names no exact smoke. Agree it with your coach.'}${m.length ? ` Until now you often stood ${list(m)}.` : ''}${has.map(spy).find(Boolean) ?? ''}`);
    }
    case 'my_ability': {
      if (ult) { const either = is(/\bretak/) && is(/\battack|\btake\b|\bentry|\bgo in/), i = (m: Moment) => useOf(ult, m);
        return say(`The plan has nothing about ${nice(ult)}. Our idea: ${either ? `keep it for a retake if we are not sure to win the round without it. On attack, ${i('attack')}` : i(moment) ?? 'use it when we go in together'}. Say it before the round, so two of us do not use one at once.`); }
      if (is(/\bult(?:s|i|imate)?\b/)) return say('The plan has nothing about ultimates. Our idea: use it in a round where we play a call, just before we go in, or for a retake. Say it before the round, so two of us do not use one at once.');
      const tool = ownTool(), other = !tool && h.things.length ? o.jobs.find((j) => j !== mine && ownAbilities(d, j).some((a) => h.things.includes(a))) : null;
      if (other) return say(`${other.name} has ${nice(ownAbilities(d, other).find((a) => h.things.includes(a))!)}, not you. You play ${nice(mine!.agent ?? 'another agent')}.`);
      if (!tool && h.things.length && mine!.agent && !is(/\b(?:trap|smoke|flash|wall|scout|set ?up)s?\b/)) return say(`You play ${nice(mine!.agent)}, so you have no ${nice(h.things[0])}. ${sentences(line(only ?? 0)).slice(0, 2).join(' ')}`);
      const used = ownAbilities(d, mine).filter((a) => mine!.text.includes(nice(a))), a = tool ?? used[0];
      if (!a) return say(`The plan names no ability for you. ${sentences(line(only ?? 0)).slice(0, 2).join(' ')}`);
      const chosen = mySpots([a]);
      if (chosen) return say(chosen);
      // "Who swings off my flash": the players next to me on the way in.
      if (tool && is(/\bwho\b/)) return answerTopic('who_trades_me', q);
      if (spikeSide && useOf(a, moment)) return say(`The plan does not say. Our idea for ${nice(a)}: ${useOf(a, moment)}.`);
      if (SMOKES.has(a) && a !== 'cyber-cage') return answerTopic('my_smoke', q);
      const l = part(new RegExp(nice(a))), stood = (['attack', 'defend'] as const).flatMap((s) => { const r = d.abilities.find((x) => x[0] === CLOUD9_GC && x[1] === o.map && x[2] === s && x[3] === me && x[4] === mine!.agent && x[5] === a); let spot = -1, n = 4;
        if (r) for (let i = 0; i < r[7].length; i += 3) if (r[7][i + 1] > n) [spot, n] = [r[7][i], r[7][i + 1]]; return spot < 0 ? [] : [`${s === 'attack' ? 'on attack' : 'on defence'} from ${places[spot].name}`]; });
      const from = comes(mine!.post);
      const best = useOf(a, moment), idea = best && abilityKind(a) !== 'trap' ? `Our idea: ${best}.${abilityKind(a) === 'scout' && mine!.agent && isType(mine!.agent, 'sentinel') && from && only !== 0 ? ` At ${mine!.post}, most of them come in from ${from.from}.` : ''}` : abilityKind(a) === 'trap' || (abilityKind(a) === 'scout' && mine!.agent && isType(mine!.agent, 'sentinel')) ? `On defence, let it cover ${from ? `${from.from}, where most of them come in` : 'the way they come in'} at ${mine!.post ?? 'your site'}.`
        : ['flash', 'scout'].includes(abilityKind(a)) ? `Our idea: use it just before the first player goes in${first && only !== 1 ? ` at ${h.site ?? first.site}` : ''}.` : abilityKind(a) === 'wall' && o.ways?.[0] ? `Our idea: use it to cover the way in from ${(wayFor((h.site && callAt(h.site)?.i) || first?.i) ?? o.ways[0]).from}.` : 'Agree the moment with your coach.';
      return say(`${l || `The plan has nothing about your ${nice(a)}. ${idea}`}${stood.length ? ` Until now you used it most ${list(stood)}.` : ''}${spy(a)}`);
    }
    case 'my_agent': return say(mine!.agent ? `${nice(mine!.agent)} here: you played it most on this map, or on any map. Your coach can change it.` : 'I do not know your agent here. Ask your coach.');
    case 'my_practice': {
      // "How do I practise my C setup": a drill for that ability and site.
      const a = ownTool() ?? (is(/\bset ?ups?\b|\bsite\b/) ? ownAbilities(d, mine).find((x) => abilityKind(x) === 'trap') : null) ?? null, s = h.site ?? mine!.post, from = comes(s);
      if (a && s) return say(`Our idea: ten tries in a custom game. ${abilityKind(a) === 'trap' || only === 1 ? `Set your ${nice(a)} at ${s}, then one teammate comes in${from ? ` from ${from.from}` : ''}, a bit different each time. Count how often you hear them early and stay alive.` : `Use your ${nice(a)} at ${s}, and a teammate goes in right after it. Count how often it was there in time.`} Under seven of ten? Change the place or the moment.`);
      return say(practise(d, o, me, mine!.post).what.replace(/^Ask Boo/, 'Ask me')); }
    case 'read_me': {
      const a = ownTool();
      return say(mine!.tell ? `${a && !mine!.tell.includes(nice(a)) ? `Nothing stands out about your ${nice(a)}. ` : ''}${mine!.tell} Change it sometimes.` : 'Nothing about you is clear enough to read here. Still, change your first spot sometimes.');
    }
    case 'who_first': {
      if (is(/\bretak/)) return answerTopic('they_planted', q);
      if (h.mate && is(/\b(?:dies|dead|die|down|out|falls)\b/)) return answerTopic('mate_dead', q);
      const l = hits.flatMap((x) => o.jobs.filter((j) => j.first?.includes(x.i)).map((j) => ({ j, x })));
      return say(!l.length ? 'The plan has no call for our attack yet. Ask your coach.' : l.length > 1 && l.every((y) => y.j === l[0].j) ? `${l[0].j === mine ? 'You go' : `${l[0].j.name} goes`} in first on every call.`
        : `First in: ${list(l.map((y) => `${y.j === mine ? 'you' : y.j.name} on call ${y.x.n} at ${y.x.site}`))}.`);
    }
    case 'mate_job': {
      if (!h.mate && is(/\b(?:lurk\w*|flank\w*|back)\b/)) return answerTopic('fake_lurk', q);
      const j = h.mate ?? (mine && is(/\bdoes (?:i|me|my) (?:do|play|have)\b/) ? mine : undefined) ?? o.jobs.find((x) => x !== mine && x.agent && (x.agent === h.agent || (h.type && isType(x.agent, h.type)) || ownAbilities(d, x).some((a) => h.things.includes(a))));
      if (j && h.call && partOf(j, h.call)) return say(`${j.name}${j.agent ? ` (${nice(j.agent)})` : ''}, call ${h.call}: ${low(ofMate(wholePart(j, h.call).replace(HEAD, '')))}`);
      return say(j ? `${j.name}${j.agent ? ` (${nice(j.agent)})` : ''}: ${ofMate(only === null ? j.text.replace('\n', ' ') : line(only, j))}` : `Which teammate? ${list(o.jobs.filter((x) => x !== mine).map((x) => x.name))}.`);
    }
  }
}
