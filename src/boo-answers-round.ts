// Boo's answers, part "round": Moments in a round, and questions about the app itself. One case for each topic. The shared values come from boo-answers.ts.
import { abilityKind } from './ability-kinds.ts';
import type { Topic } from './boo-topics.ts';
import { ownAbilities } from './boo-words.ts';
import { whatItDoes } from './ability-facts.ts';
import { nice } from './cards.ts';
import { counterOf } from './counters.ts';
import { siteText, splitDo } from './match-plan.ts';
import { stays, type Ask } from './player-side.ts';
import { siteWhy } from './site-choice.ts';
import { siteIn } from './sites.ts';
import { usualProof, usualTitle } from './usual.ts';
import { answerTopic, HEAD, SEEN, list, low, sentences, up, type Asked, type Context } from './boo-answers.ts';

export function roundAnswers(topic: Topic, q: Asked, c: Context): Ask | undefined {
  const {
    at, callAt, callOn, called, calls, comes, d, down, early, first, goInstead, h, hits, inShort, is, key, line, live,
    mates, me, mine, moves, o, onSide, only, other, ownTool, pace, part, planted, say, second, sites, spike, spikeSide,
    theirs, thing, toMe, top, wayFor
  } = c;
  switch (topic) {
    case 'mate_dead': { const j = h.mate, next = j?.first?.length ? o.jobs.find((x) => x !== j && line(0, x).includes(`Trade ${j.name}.`)) : null, left = j?.post && only !== 0 ? mates(j.post).filter((n) => n !== j.name) : [],
        leads = is(/\blead/) ? calls.find((x) => x.leader === j) : undefined, after = next ?? o.jobs.find((x) => x !== j && x.first?.length) ?? o.jobs.find((x) => x !== j);
      return say(`${next ? `On attack, ${next === mine ? 'you go' : `${next.name} goes`} in first then. ` : ''}${j?.post && only !== 0 && !leads ? `On defence, ${j.post} has ${left.length || j.post === mine?.post ? list([...j.post === mine?.post ? ['only you'] : [], ...left]) : 'nobody'} left, so say it at once. ` : ''}${leads ? `${j!.name} leads call ${leads.n}, and the plan names no second leader. Our idea: ${after === mine ? 'you take over' : `${after?.name ?? 'the next one in'} takes over`}. ` : ''}${down(4, 5, spikeSide)}`); }
    case 'late_round': if (is(/\bplanted\b|\bplant is\b/)) return answerTopic(spikeSide === 'they' ? 'they_planted' : 'we_planted', q);
      return say(only === 1 || (only === null && o.board?.side === 'attack') || is(/\bthey\b/) ? `Stay at ${mine?.post ?? 'your site'} and do not look for a fight: late hits come. ${pace()}` : `Stop looking. Go together to the site closest to the spike now, smoke the way in, and plant.${first ? ` No sign? ${first.site} is our first site.` : ''}`);
    case 'our_money': if (is(/\b\d(?: ?k|[0-9]{3})\b|\bthousand\b/)) return answerTopic('what_buy', q);
      return say(is(/\bpistol\b/) && is(/\blos|\bafter\b|\bsecond\b/) && o.lostPistol ? o.lostPistol : `The plan does not say what to buy: ask your coach. With weak guns, stay in one group and fight up close.${first && only !== 1 ? ` ${first.site} stays our first site.` : ''}`);
    case 'lost_pistol': return say(is(/\b(?:won|win)\b/) && !is(/\blos/) ? `The plan has nothing special for that. Keep your distance, because they often have weak guns. ${o.money ?? ''}` : o.lostPistol ?? 'The plan does not say that. Ask your coach.');

    case 'evidence': { if (is(/\b(?:match|matches|games?|rounds?|vods?|recordings?)\b/) && is(/\b(?:re)?watch|\bsee\b|\blook|\bstud|\bopen\b|\bprepar|\bstart\b/) && !is(/\bdid (?:you|u)\b|\bhow many\b/)) return say('Open the call and tap Check it: it lists the matches behind the habit, with the date and the opponent. Start with the newest one.');
      const latest = (o.people ?? []).map((x) => x.last?.date ?? '').sort().at(-1), newest = latest && new Date(`${latest}T12:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      const r = d.rounds[`${key}|attack`], def = d.rounds[`${key}|defend`], x = calls.find((y) => y.n === h.call) ?? callOn(thing) ?? (is(/\bhabit\b|\bcall\b|\bhow many\b|\bsample\b/) ? calls.find((y) => o.proofs?.[y.i]) : undefined), proof = x && o.proofs?.[x.i];
      const scoped = is(/\bop\b/) ? (o.people ?? []).find((y) => y.kind === 'op') : undefined;
      if (scoped) return say(`${usualTitle(d, scoped).replace(': ', ' ')}. ${sentences(usualProof(scoped)).slice(0, 2).join(' ')} A habit can change, so look first.`);
      return say(`${proof ? `Call ${x.n}: ${sentences(proof)[0]} ` : ''}I count past rounds: ${r ? `${r[0] + (def?.[0] ?? 0)} rounds from ${r[1]} ${r[1] === 1 ? 'game' : 'games'} of theirs on ${d.maps[o.map].name}` : 'the match data of this hackathon'}${newest ? `, the latest from ${newest}` : ''}. A habit can change, so look first. What to do about it is our idea, not a tested answer.`); }
    case 'live_now': return say(`${SEEN} ${is(/\bult|\borb/) ? 'Count the orbs with your team.' : is(/\bmoney|\bbuy|\beco|\bsav/) ? o.money ?? '' : h.foe || h.agent ? (answerTopic('foe_does', q) as { say: string }).say.replace(/^/, 'Usually: ') : is(/\bspike\b|\bgoing\b|\bsite\b/) ? planted() : 'Ask me what they usually do.'}`);
    case 'predict': return say(`Nobody can know that.${is(/\bwin|\blose|\bbeat\b/) ? ' One thing you control: do your job in the next round, and trade at once.' : ` ${planted()}`}`);
    case 'coach_said': return say(`I do not know that. ${SEEN}${mine?.post && is(/\bhold|\bplay|\bsite\b/) ? ` In the plan you hold ${mine.post}. Your coach decides.` : ' Ask your coach.'}`);
    case 'feelings': if (is(/\b(?:mom|mum|dad|mother|father|family|friend|boyfriend|girlfriend|sleep|duo)\b/)) return say('I am sorry. I only know the match plan, so talk to somebody you trust, and get some rest. The plan can wait.');
      return say(`That happens to everyone. One small thing: next round, do only your job. ${mine ? sentences(line(only ?? 0).replace(HEAD, '')).slice(0, 1).map(up).join(' ') : ''} And ask a teammate to stay close to you.`);
    case 'settings': return say('I cannot help with aim, settings or line-ups. I know the match plan and what they did in past rounds.');
    case 'hello': return say(is(/\bthank|\bthx|\bty\b|\bbye\b|\blove\b|\bgood (?:job|night)\b|\bnice\b/) ? 'Boo! Good luck. Do your job, and trade at once.' : `Boo! I am here. ${mine ? 'Ask me about your job, a site or one of their players.' : 'Choose your name, then ask me about your job.'}`);
    case 'off_topic': return say(is(/\b(?:real person|human|computer|robot|an ai)\b/) ? 'I am a small computer program with a recorded voice. I know the match plan and past rounds.' : 'Boo! I only help with the match plan and what they did in past rounds. Ask me about your job.');
    case 'last_result': {
      if (o.lossSay && is(/\bwrong\b|\bmistake|\bwhy\b|\bbad(?:ly)?\b/)) return say(o.lossSay);
      const all = live.meetings[o.team] ?? [], here = all.filter((m) => m.map === o.map), l = is(/\bhow (?:many|often)\b/) || !here.length ? all : here, w = l.filter((m) => m.us > m.them).length, name = (m: string) => d.maps[m]?.name ?? nice(m);
      if (!all.length) return say('Our data has no match of us against them.');
      return say(`${here.length ? '' : `We have not met them on ${d.maps[o.map].name} in our data. `}${l.length > 3 ? `We met ${l.length} times in our data and won ${w}. The latest: ` : ''}${[...l].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map((m) => `${name(m.map)}, ${new Date(`${m.date}T12:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}: we ${m.us > m.them ? 'won' : m.us < m.them ? 'lost' : 'drew'} ${m.us} to ${m.them}.`).join(' ')}${is(/\bwhy\b|\bbecause\b/) ? ' Why, I cannot tell.' : ''}`);
    }
    case 'plan_b': if (h.site && only !== 1) return say(`Do not go to ${h.site}. ${goInstead(h.site)}`);
      return say(only === 1 ? 'The plan has one call for defence. If it does not come, stay on your sites until you see three of them or the spike.'
      : second ? `Plan B is call ${second.n}: go to ${second.site}. ${second.leader ? `${second.leader === mine ? 'You lead' : `${second.leader.name} leads`}. ` : ''}Use it when ${first.site} is full or they stop us there.` : 'The plan has no second call for our attack yet. Ask your coach.');
    case 'nobody_calls': { const x = only === 1 ? null : hits.find((y) => h.mate && y.leader === h.mate) ?? first, who = h.mate && x?.leader === h.mate ? o.jobs.find((j) => j !== h.mate && line(0, j).includes(`Trade ${h.mate!.name}.`)) : x?.leader;
      if (!x) return say(only === 1 ? 'Then stay on your sites and say only what you see: how many, and where. Three of them or the spike? Go there together.' : 'Then stay in pairs and ask your coach for one call.');
      return say(`Then somebody says call ${x.n}: ${inShort(x.c)} ${h.mate && x.leader === h.mate ? `The plan names no second leader. Our idea: ${who ? who === mine ? 'you take over' : `${who.name} takes over` : 'the next one in takes over'}.` : who ? `${who === mine ? 'You lead' : `${who.name} leads`} it.` : ''}`); }
    case 'one_thing': { const x = only === 1 ? calls.find((y) => !y.attack) : first ?? calls[0];
      const w = x && wayFor(x.i);
      return say(x ? `Call ${x.n}: ${x.site ? `go to ${x.site} together${w ? `, in from ${w.from}` : ''}.` : sentences(inShort(x.c)).slice(0, 2).join(' ')} ${x.leader ? `${x.leader === mine ? 'You lead' : `${x.leader.name} leads`}.` : ''} And trade at once.` : 'Do your own job, and trade at once.'); }
    case 'what_is_it': { const named = h.agent ? h.things.find((x) => d.abilities.some((r) => r[4] === h.agent && r[5] === x)) : null, a = h.things.find((x) => h.t.includes(nice(x).toLowerCase())) ?? named ?? ownTool() ?? thing ?? null;
      if (!a) return say(is(/\bult(?:s|i|imate)?\b/) ? 'Which ultimate? Say its name.' : 'Which ability? Say its name, for example "Haunt".');
      const c = counterOf(a), w = nice(a), does = whatItDoes(a), asks = is(/\bhow (?:long|many)\b|\bseconds?\b|\blast|\bduration\b|\bdamage\b|\bdmg\b|\bcooldown\b/);
      const time = c?.seconds ? c.how === 'hide' ? `The next one comes after about ${c.seconds} seconds.` : `It lasts about ${c.seconds} seconds.` : c?.how === 'break' ? 'One or two shots break it.' : asks ? 'I do not know the exact numbers.' : '';
      return say(does ? `${w} ${does}. ${time}` : time ? `${w}: ${low(time)}` : `I cannot explain ${w}. Ask a teammate who plays it.`); }
    case 'who_helps_me': {
      const want = is(/\bflash|\bblind/) ? 'flash' : is(/\bsmok|\bcover/) ? 'smoke' : is(/\binfo|\bscout|\bscan|\bdrone|\bsee\b/) ? 'scout' : null;
      const kinds = want ? [want] : ['flash', 'smoke', 'scout'], l = o.jobs.filter((j) => j !== mine).flatMap((j) => { const a = ownAbilities(d, j).filter((x) => kinds.includes(abilityKind(x))); return a.length ? [`${j.name} has ${list(a.slice(0, 2).map(nice))}`] : []; });
      const pair = mine ? part(/[Bb]efore|trades you/) : '';
      // The plan gives a place to one of us by name.
      const by = (o.covers ?? []).flatMap((x, i) => x.filter((y) => !(y.player === mine?.player && is(/\bfor me\b/)) && (h.site || h.call ? callAt(h.site ?? '')?.i === i || h.call === i + 1 : true) && (h.place === null || y.place === called(h.place)) && (!want || (want === 'smoke') === y.smoke)).map((y) => ({ i, y })));
      if (by.length && want !== 'scout') return say(by.map(({ i, y }) => toMe(`Call ${i + 1}: ${y.name} uses ${y.ability} at ${y.place} before ${y.own ? 'going' : `${y.entry} goes`} in.`)).join(' '));
      return say(`${l.length ? `${list(l)}.` : `Nobody else has a ${want === 'scout' ? 'scan' : want ?? 'flash or a smoke'} in this line-up.`} ${pair || (l.length ? 'The plan does not say who does it for you: agree it now.' : '')}`); }
    case 'which_first': {
      const their = o.jobs.find((j) => j !== mine && (j === h.mate || ownAbilities(d, j).some((a) => h.things.includes(a)))), order = their && mine ? sentences(line(0, their)).find((x) => x.includes(`before ${mine.name}`)) : null, has = ownAbilities(d, mine), used = has.find((a) => mine?.text.includes(nice(a)));
      if (order) return say(`After. ${their!.name}: ${low(order.replace(HEAD, ''))}`);
      const mineFirst = mine ? sentences(line(0)).find((x) => /\bbefore\b/.test(x)) : null;
      if (mineFirst) return say(`${up(mineFirst.replace(HEAD, ''))} The plan names nothing else, so keep your other abilities for after.`);
      return say(used ? `The plan names only ${nice(used)}. Our idea: use what finds or blinds them first, then go in.` : 'The plan gives no order. Our idea: use what finds or blinds them first, then smoke, then go in.'); }
    case 'not_counted': { if (is(/\bbans?\b|\bbanning\b/)) return say('We do not say which map to ban or pick. Know it shows what they repeat on each map, so compare the maps there and decide with your coach.');
      if (is(/\bgaps?\b|\bmissing\b|\bnot (?:count|see|know)\b|\brecordings?\b|\bvods?\b/) && !h.foe && !is(/\bthey\b/)) return say('We do not count ultimates, fakes, timeouts, how they retake, how fast they move to another site, or the exact corner. Look for these in the recordings.');
      const firsts = is(/\bopen\w*|\bfirst (?:kills?|bloods?|fights?|duels?)\b|\bentr(?:y|ies)\b/) ? (o.people ?? []).filter((x) => x.kind === 'first') : [];
      if (firsts.length) return say(firsts.map((x) => `${usualTitle(d, x).replace(': ', ' ')}.`).join(' '));
      if (is(/\bopen(?:s|er|ing)?\b|\bfirst (?:kills?|bloods?)\b/) && !is(/\bwe\b/)) return say('Nobody of theirs stands out for the first kill here.');
      if (h.spots.length && moves.some((x) => x.m.place === h.spots[0])) return answerTopic('at_site', q);
      if (is(/\bbest player\b|\btop player\b|\bstar\b|\bmvp\b/)) return say('Pe has that one: open Know it and look for "Top player". There you see the kills and deaths behind it.');
      if (is(/\b(?:ban|veto|pick)\b/) && is(/\bmaps?\b/)) return say('I cannot choose the maps for you. The practice plan lists the maps they played most.');
      return say(`We do not count that, so I will not guess.${moves.length ? ` What we do know best: ${top((only === null ? moves.filter((x) => x.side === 'defend') : onSide(moves)).slice().sort((a, b) => b.m.n / b.m.rounds - a.m.n / a.m.rounds).slice(0, 1))}.` : ''}`); }
    case 'our_risk': { const lone = o.jobs.filter((j) => j.post && at(j.post).length === 1), told = o.jobs.find((j) => /They can read/.test(j.tell));
      return say([lone.length && `${(lone[0] === mine ? up : (s: string) => s)(list(lone.map((j) => (j === mine ? 'you' : j.name))))} ${lone.length > 1 || lone[0] === mine ? 'hold' : 'holds'} ${list(lone.map((j) => j.post!))} alone on defence, so the others must come together and early.`, first && only !== 1 && `On attack, everything starts at ${first.site}: if three or more are there, switch early.`,
        told && told.tell.split('. ')[0].replace(/^They can read your/, `They can also read ${told === mine ? 'your' : `${told.name}'s`}`).replace(/\.?$/, '.')].filter(Boolean).join(' ') || 'I see no clear weak point in the plan. Ask your coach.'); }
    case 'avoid': { const l = [mine?.tell && /They can read/.test(mine.tell) && `Do not do the same every round: ${low(mine.tell.split('. ')[0])}.`, only !== 1 && first && `Do not go into ${first.site} when three or more are there.`, only !== 0 && (mine?.post && at(mine.post).length === 1 ? `Do not look for a fight alone at ${mine.post}.` : 'Do not leave your site for one sound or one ability.')];
      return say(l.filter(Boolean).join(' ')); }
    case 'why_call': { const x = calls.find((y) => y.n === h.call) ?? callOn(thing) ?? (h.site ? callAt(h.site) : undefined) ?? (only === 1 ? calls.find((y) => !y.attack) : first) ?? calls[0], proof = x && o.proofs?.[x.i];
      if (!x) return say('The plan has no call yet, so there is no reason to give.');
      const at = x.attack && x === first ? siteIn(splitDo(x.c.detail)[0]) : null, reason = at && siteWhy(d, live, o.map, at, null, o.team);
      if (reason && (h.site === at || is(/\b(?:start\w*|go) (?:there|here)\b|\b(?:that|this) site\b/))) return say(`Why ${at} first: ${reason} ${o.careful?.[x.i]?.match(/^Early, they stand at .*? rounds/)?.[0] ? `They stand there most often early, so look first, and switch when it is full. ` : ''}That is from past rounds, so test it in practice.`);
      return say(`Call ${x.n} starts from a habit of theirs: ${x.c.title}. ${proof ?? ''} ${sentences(siteText(live, o.map, x.c)).slice(0, 1).join(' ')} The answer to it is our idea: test it in practice.`); }
    case 'check_call': return say(`Play it ten times in the practice round. Teammates copy ${first ? `"${first.c.title.replace(/ \(they \w+\)$/, '')}"` : 'their habit'}, and in some tries they leave it out. Count how often our answer works, and how often everybody did their job. Under seven of ten? Change the call. The seven is our own number.`);
  }
}
