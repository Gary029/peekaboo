// What a player means, before Boo looks for an answer: which side, whose spike, which site, and what the question is about.
// Every answer comes from the match plan or from counts. When we have neither, Boo says so.
import type { LiveData, Move } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { abilityKind } from './ability-kinds.ts';
import { typeOf } from './agent-types.ts';
import { nice } from './cards.ts';
import { CLOUD9_GC, type MapData } from './data.ts';
import { moveText } from './live-logic.ts';
import { jobFor, SIDES, splitDo, weAttack, type Job } from './match-plan.ts';
import { holders } from './operator.ts';
import type { Orders } from './player-side.ts';
import { rankSites } from './site-choice.ts';
import { siteFacts, siteIn } from './sites.ts';
import { usualTitle } from './usual.ts';

const WORDS: [RegExp, string][] = [
  [/\bgonna\b/g, 'going to'], [/\bwanna\b/g, 'want to'], [/\b(?:gotta|gotto)\b/g, 'have to'], [/\b(?:rn|atm)\b/g, 'now'], [/\b(?:def|d side|on d)\b/g, 'on defence'],
  [/\b(?:atk|att|t side)\b/g, 'attack'], [/\bkj\b/g, 'killjoy'], [/\b(?:bomb|spike)\b/g, 'spike'], [/\b(?:nt|gg|yo|bro|boo|pls|plz|please|lol|lmao|fr|tbh|btw|ok|okay|hey|uh|um|just|like|really|actually|literally)\b/g, ' '],
  [/\bu\b/g, 'you'], [/\bur\b/g, 'your'], [/\br\b/g, 'are'], [/\by\b/g, 'why'], [/\bw\b/g, 'with'], [/\bdont\b/g, 'do not'], [/\bdoesnt\b/g, 'does not'], [/\bdidnt\b/g, 'did not'], [/\bcant\b/g, 'can not'],
  [/\btheyre\b/g, 'they are'], [/\bwere (eco|broke|up|down|saving|low|attacking|defending|on)\b/g, 'we are $1'], [/\bim\b/g, 'i am'], [/\bwhats\b/g, 'what is'], [/\bwhos\b/g, 'who is'], [/\bwheres\b/g, 'where is'], [/\bwhens\b/g, 'when is'],
  [/\b(?:gets? picked|goes down|gets? killed|falls)\b/g, 'dies'], [/\bnah\b/g, 'no'], [/\bposs?es\b/g, 'positions'],
  // "Five coming B" and "C is getting rushed" are both "they rush".
  [/\b(?:[2-5]|two|three|four|five|all|everyone|everybody)(?: of (?:them|em))? (?:are )?(?:coming|pushing|going|running|hitting|rushing|flooding|swinging)(?: (?:to|on|into|at|up))? (a|b|c)\b/g, 'they rush $1'],
  [/\b(a|b|c) (?:is |are )?(?:getting|being) (?:rushed|hit|pushed|attacked)\b/g, 'they rush $1'],
  [/\bon on defence\b/g, 'on defence'], [/\b(?:ops|oper|awp|sniper|operator)\b/g, 'op'], [/\bman (?:up|advantage)\b/g, 'manup'], [/\bman (?:down|disadvantage)\b/g, 'mandown'], [/\bdown (?:a|one)(?: (?:man|player))?\b/g, 'mandown'], [/\bup (?:a|one) (?:man|player)\b/g, 'manup']
];
/** Player slang in plain words. `t` is lower case without marks. */
export function slang(t: string, name = ''): string {
  let s = t;
  for (const [r, to] of WORDS) s = s.replace(r, to);
  // People also speak of themselves by name: "who trades leelee if I push".
  if (name) s = s.replace(new RegExp(`\\b${name.toLowerCase()}\\b`, 'g'), 'me');
  return ` ${s.replace(/\s+/g, ' ').trim()} `;
}

const pct = (n: number, all: number) => `${Math.round(100 * n / Math.max(1, all))}%`;
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');
/** A site letter. "a" alone is a small word, so it needs a word before it that points to a place, or a word after it that names one. */
export const letterOfText = (t: string): string | null => (t.match(/\b(b|c)\b/) ?? t.match(/\b(?:on|at|to|in|into|hit\w*|rush\w*|push\w*|stack\w*|go|goes|going|take|retak\w*|plant\w*|anchor\w*|hold\w*|all|full|smoke|hear\w*|watch\w*|play\w*|near|from|or|call|tak\w*) (a)\b(?! (?:lot|few|bit|man|smoke|wall|flash|trap|cam|player|retake|plan|call|fake|lurk|good|real|round|op|call))/)
  ?? t.match(/\b(a) (?:site|again|or what|long|short|main|lobby|link|garden|is|failed|stack\w*|rush|hit|retake|$)/) ?? t.match(/ (a) $/))?.[1].toUpperCase() ?? null;

/** Null when none of these situations fits. Then the older rules in player-side.ts look at the sentence. */
export function situation(d: MapData, live: LiveData, o: Orders, t: string, me: string, spike: SpikeData | null): string | null {
  const is = (r: RegExp) => r.test(t), mine = o.jobs.find((j) => j.player === me), letter = letterOfText(t),
    sites = d.maps[o.map].places.filter((p) => p.kind === 'site').map((p) => p.name).sort(), site = sites.find((s) => s[0] === letter) ?? null,
    calls = o.calls.map((c, i) => ({ n: i + 1, c, attack: weAttack(c.title), site: weAttack(c.title) ? siteIn(splitDo(c.detail)[0]) : null })).filter((x) => x.c.title.trim()),
    hits = calls.filter((x) => x.attack && x.site), first = hits[0], key = `${o.team}|${o.map}`, team = spike?.teams[key],
    with_ = (s: string) => o.jobs.filter((j) => j.post === s), mates = (s: string) => with_(s).filter((j) => j !== mine).map((j) => j.name),
    elsewhere = (s: string | null) => hits.find((x) => x.site !== s)?.site ?? rankSites(d, live, spike, o.team, o.map).find((x) => x.site !== s)!.site,
    callAt = (s: string) => hits.find((x) => x.site === s), line = (side: 0 | 1, j: Job | undefined = mine) => (j ? jobFor(j.text, SIDES[side]) : ''),
    part = (text: string, r: RegExp) => text.split(/(?<=[.!?]) /).find((x) => r.test(x))?.replace(/^On \w+, (?:no call yet|(?:lead )?call \d(?: \([^)]*\))?): |^Call \d(?:, you lead)?: /, '');
  const they = is(/\b(they|their|them|enemy|enemies|opponents?|flyquest)\b/), we = is(/\b(we|us|our)\b/), i = is(/\b(i|me|my|mine|im)\b/);
  // Which half we are talking about. "When we attack" is about our attack, "when they defend" is the same half.
  const attack = is(/\b(we|i|us) (?:are |am )?(?:on |to )?(attack|go|hit|push|execute|entry)\w*|\bour attack\b|\bthey (?:are )?(?:on )?defen|\bon (?:the )?(?:attack|hit|exec\w*|entry)\b|\bmy (?:slide|entry|dash)\b/) && !is(/\bthey (?:are )?(?:on )?attack/),
    defend = is(/\b(we|i|us) (?:are |am )?(?:on )?(?:defen|hold|anchor)\w*|\bthey (?:are )?(?:on )?(?:attack|hit|rush|push|come)\w*|\bon defen[cs]e\b/) && !attack;
  const m0 = /\b[1-5] ?(?:v|vs) ?[1-5]\b/.test(t);
  /** The agent a player was on most here. */
  const mostly = (p: string) => Object.entries(d.playerRounds).filter(([k]) => k.startsWith(`${key}|`) && k.split('|')[3] === p && k.split('|')[4]).sort((x, y) => y[1][0] - x[1][0])[0]?.[0].split('|')[4],
    they_ = they || (d.lineup[o.team] ?? []).some((p) => t.includes(` ${(d.players[p] ?? p).toLowerCase()} `));
  const unknown = (what: string) => `I do not know ${what}. I only know past rounds and our match plan.`;

  // Things nobody can count.
  if (is(/\b(ult|ults|ulti\w*|ulting|lockdown|orbs?)\b/)) return 'I do not see the live game, so I do not know who has an ultimate. Count the orbs with your team.';
  if (is(/\bline ?ups?\b/)) return unknown('line-ups. Your coach can show you one in a custom game');
  if (is(/\b(crosshair|sens|sensitivity|ping|fps|lag\w*)\b/)) return unknown('your settings or your connection');
  if (is(/\bmy aim\b|\b(whiff\w*|tilt\w*|nervous|sad|tired|scared)\b.*\b(i|me|my)\b|\bi (?:am|feel) (?:so |very )?(?:bad|tilted|nervous|tired|sad|washed)\b/)) return 'I cannot fix that, but one thing helps: do only your job for the next round, and let a teammate stand close to you.';
  if (is(/\b(thinking|scared|feel\w*|afraid|mad|respect)\b/)) return unknown('what people think or feel');
  if (is(/\b(food|weather|joke|music|love|hungry|sleep|birthday|coffee|lunch|dinner|snacks?)\b/)) return 'Boo! I only help with the match plan and what they did in past rounds. Ask me about your job.';

  if (is(/^ (?:hi|hello|yo|sup|hallo|morning|good morning)\b|\byou (?:there|awake|up|on|ready|listening)\b|\b(?:thanks|thank you|thx|ty|good job|love you)\b/) && t.trim().split(' ').length < 7) return `Boo! I am here. ${mine ? 'Ask me about your job, a site or one of their players.' : 'Choose your name, then ask me about your job.'}`;
  if (is(/\b(?:will|do|can|are|going to) .*\b(?:we|us) (?:going to )?(?:win|lose)\b(?! (?:pistol|the pistol))|\bwho (?:will |is going to )?wins?\b|\b(?:chance|odds) (?:to|of) win/) && !m0) return 'Nobody can know that. One thing you control: do your job in the next round, and trade at once.';
  // Our five: where everybody stands, and what one teammate does.
  if (is(/\b(?:everyone|everybody|all of us|whole team|positions|set ?up)\b/) && is(/\b(?:where|hold\w*|positions|our|who)\b/) && !they) return `On defence: ${sites.map((s) => `${list(with_(s).map((j) => j.name)) || 'nobody'} at ${s}`).join('; ')}.`;
  const friend = o.jobs.find((j) => j !== mine && (t.includes(` ${j.name.toLowerCase()} `) || (j.agent && t.includes(` ${j.agent} `) && !d.lineup[o.team]?.some((p) => (live.moves[`${o.team}|${o.map}|attack`] ?? []).some((x) => x.player === p && x.agent === j.agent)))));
  const self = mine?.agent && t.includes(` ${mine.agent} `) && !they && is(/\b(?:doing|do|job|role)\b/);
  if (self || (friend && is(/\b(?:doing|job|role)\b/) && !is(/\b(?:if|dies|dead)\b/))) {
    const j = self ? mine! : friend!, k = attack || is(/\bexec\w*|\battack\b/) ? 0 : defend ? 1 : null;
    return `${self ? 'You play that. ' : `${j.name}: `}${k === null ? j.text.replace('\n', ' ') : line(k, j)}`;
  }
  if (is(/\b(?:fourth|fifth|4th|5th|[4-9]) (?:call\b|calls\b)|\bcalls?\b.*\b(?:fourth|fifth|4th|5th)\b/)) return `The plan has ${calls.length} calls, not more.`;
  if (is(/\bfifth\b|\btheir (?:line ?up|team|roster|players|five|comp|agents)\b|\bwho (?:are|is) (?:they|on their team)\b|\bwhat (?:agents|comp) do they\b/)) {
    const five = (d.lineup[o.team] ?? []).map((p) => {
      const most = mostly(p);
      return `${d.players[p] ?? p}${most ? ` (mostly ${nice(most)} here)` : ''}`;
    });
    return `Their last five in our data: ${list(five)}. It can change.`;
  }
  // Which of our calls, and my part in it: "whats mine in the second one".
  const nth = t.match(/\b(first|second|third) (?:one|call)\b/)?.[1];
  if ((nth && !is(/\bfail\w*|\b(?:does|did|do|is) not\b|\bif\b/)) || is(/\bhow many calls\b|\b(?:have|got) [2-3] calls\b/)) {
    const i_ = ['first', 'second', 'third'].indexOf(nth ?? ''), c = calls.find((x) => x.n === i_ + 1), k = c && !c.attack ? 1 : 0,
      my = c && i ? line(k).split(/(?=Call \d)/).find((x) => new RegExp(`\\bcall ${c.n}\\b`, 'i').test(x)) : null;
    return `The plan has ${calls.length} calls.${my ? ` ${my.trim()}` : c ? c.site ? ` Call ${c.n} goes to ${c.site}.` : ` Call ${c.n} is ${c.c.title}.` : ''}`;
  }
  // Who goes with me, and who is behind me.
  if (mine && is(/\bwho\b.*\b(?:with|behind|follow\w*|after) me\b/) && !is(/\bon (?:a|b|c)\b|\bwatch\w*\b|\bmid\b/)) {
    const l = ([0, 1] as const).filter((k) => (k ? !attack && !is(/\bfirst\b|\bgoing\b|\bflash\w*/) : !defend)).map((k) => {
      const w = line(k).match(/([^ .]+) trades you\./)?.[1], go = line(k).match(/\b(?:go in|going in) (?:right )?(?:behind|after) ([^ .]+)/)?.[1];
      return w ? `${SIDES[k]}, ${w} trades you.` : go ? `${SIDES[k]}, you go in right behind ${go}. The plan names nobody behind you.` : `${SIDES[k]}, the plan names nobody behind you. Ask for a teammate close to you.`;
    });
    if (l.length) return l.join(' ');
  }
  // Where we go: a site that looks open, a site that is full, or the clock is nearly out.
  if (is(/\bno (?:spike |plant)|\bnot planted\b/) && is(/\b\d+ ?(?:s|sec\w*)\b|\btime\b/)) return `Stop looking. Go together to the site closest to the spike now, smoke the way in, and plant.${first ? ` If you are in the middle, ${first.site} is our first site.` : ''}`;
  if (site && !defend && is(/\b(?:[2-5]|two|three|four|five|all|everyone)(?: of (?:them|em))?\b.*\b(?:show\w*|at|on|are|is|sit\w*|hold\w*|see|saw)?\b/) && is(/\b(?:instead|where (?:do|should) we go|still go|go elsewhere)\b/)) return `Do not go to ${site}. Go to ${elsewhere(site)}${callAt(elsewhere(site)) ? `, that is call ${callAt(elsewhere(site))!.n}` : ''}. Say it early, and go together.`;
  if (site && !they && is(/\b(?:open|free|empty|run it|lets? (?:go|run|hit|rush|take)|what about|should we (?:go|hit|run|rush|take)|can we (?:go|hit|run|rush|take))\b/)) {
    const at = callAt(site), c = rankSites(d, live, spike, o.team, o.map).find((x) => x.site === site);
    return at ? `Yes, that is call ${at.n}. Look first: three or more there means go to ${elsewhere(site)}.`
      : `It is not in the plan${c?.rare ? ', because few teams go there together' : ''}. If somebody sees it is empty, go fast and together. If not, go to ${first?.site ?? elsewhere(site)}.`;
  }
  if (is(/\bstill go\b|\bor (?:swap|switch|change)\b|\bdo we (?:swap|switch|change)\b/) && !is(/\bop\b|\bstack\w*\b|\beco\b/) && first) return `Keep to ${first.site} unless you see three or more there. Then switch to ${elsewhere(first.site)}. One ability of theirs is not enough to change.`;
  if (is(/\b(?:weak\w*|easiest|easy|worst) (?:site|spot)|\bsite .*\b(?:weak\w*|easiest)\b/)) {
    const f = siteFacts(spike, o.team, o.map, 'defend');
    return `${f.length ? f.map((x) => `After a plant at ${x.site} they win it back ${x.strong ? 'more' : 'less'} often than others.`).join(' ') : 'No site of theirs is clearly weak in our counts.'}${first ? ` The plan goes to ${first.site} first.` : ''}`;
  }
  // What our whole team shows.
  if (!is(/\b(?:me|my)\b.*\b(?:read|know)/) && is(/\b(?:we|us|our)\b/) && is(/\b(?:readable|predictable|obvious|same thing|they (?:know|read|can read|expect))\b|\bread (?:us|on us|about us)\b|\bwe always\b/)) {
    const l = o.jobs.filter((j) => j.tell).slice(0, 2).map((j) => j.tell.replace(/^They can read your/, `They can read ${j.name}'s`));
    return l.length ? `${l.join(' ')} We do not count which site we show too often.` : 'Nothing about us is clear enough to read here.';
  }
  if (is(/\bwho\b.*\bmid\b/)) return `The plan puts nobody in the middle.${mine?.post ? ` You hold ${mine.post}.` : ''} Agree with your coach who looks there first, and do not go alone.`;
  if (mine && is(/\bwho do i (?:follow|go) (?:in|after|behind|with)\b/)) {
    const l = hits.flatMap((x) => { const j = o.jobs.find((y) => y.first?.includes(x.n - 1)); return j ? [j === mine ? `you go first on call ${x.n}` : `${j.name} goes first on call ${x.n}`] : []; });
    if (l.length) return `On attack, ${list(l)}${l.every((x) => /^you/.test(x)) ? '' : '. Go in after the first two'}.`;
  }

  // The live game, their coach and the next map: nobody told us.
  if (is(/\btheir coach\b|\bnext map\b|\b(?:will|going to) they (?:pick|ban|play next)\b/)) return unknown('that');
  if (they_ && is(/\b(?:right now|now|this round|tonight)\b/) && is(/\b(?:is|are|have|has|got|how much|lurk\w*|where)\b/) && !is(/\bif\b|\bstack|\b(?:rush|hit|planted|going to|chang\w*|plan)\b/)) return `I do not see the live game. ${is(/\bmoney|\bbuy|\beco\w*|\bsav/) ? o.money : 'Ask me what they usually do.'}`;
  if (is(/\bmessed up\b|\bdid i do wrong\b|\bmy fault\b/)) return `I did not see that round, so I cannot say. Next round, only your job. ${mine ? line(defend ? 1 : 0) : ''}`.trim();
  // Which player has a type of agent: "who is their sentinel?"
  const type = t.match(/\b(sentinel|duelist|initiator|controller|smoker)s?\b/)?.[1]?.replace('smoker', 'controller');
  if (type) {
    const l = they && !we ? (d.lineup[o.team] ?? []).flatMap((p) => { const a = mostly(p); return a && typeOf(a)?.toLowerCase() === type ? [`${d.players[p] ?? p} (mostly ${nice(a)} here)`] : []; })
      : o.jobs.filter((j) => j.agent && typeOf(j.agent)?.toLowerCase() === type).map((j) => `${j.name} (${nice(j.agent!)})`);
    return l.length ? `${they && !we ? 'Their' : 'Our'} ${type}: ${list(l)}.` : `I know no ${type} ${they && !we ? 'of theirs' : 'in our plan'} here.`;
  }
  // "Yunie with me on site?"
  if (friend && mine?.post && friend.post && is(/\bwith me\b/)) return friend.post === mine.post ? `Yes, on defence ${friend.name} holds ${mine.post} with you.` : `No, on defence ${friend.name} holds ${friend.post}. You hold ${mine.post}.`;
  // Our five at one site: "who has C", "which of us is on A".
  if (site && !they && !is(/\bme\b|\bfirst\b|\btrad\w*|\bop\b|\bsmok\w*/) && is(/\b(?:who|which of us)\b.*\b(?:has|got|on|at|holds?|holding|is)\b/) && !attack) return `On defence, ${list(with_(site).map((j) => j.name)) || 'nobody'} ${with_(site).length > 1 ? 'hold' : 'holds'} ${site}.`;
  if (mine && is(/\bmy (?:attack|on defence|defence|on attack) (?:role|job|part)\b|\bi am (?:on|at) (?:a|b|c)\b.*\bright\b/)) return is(/\battack\b/) ? line(0) : line(1);
  if (mine?.post && site && site !== mine.post && is(/\btrad\w* me\b/) && !attack) return `You hold ${mine.post} on defence, not ${site}. ${line(1).match(/[^ .]+ trades you\./)?.[0] ?? `The plan names nobody to trade you there${mates(mine.post).length ? `, but ${list(mates(mine.post))} ${mates(mine.post).length > 1 ? 'are' : 'is'} close` : ''}.`}`;
  if (is(/\b(?:coach|plan) .*\bmid\b/)) return 'The plan says nothing about the middle. Ask your coach who looks there first.';

  // A short version.
  if (is(/\b(too long|short(?:er)? version|short one|tl ?dr|the calls|one line|one sentence|\d+ seconds? version|sum (?:it )?up|summary|quick(?:ly)? (?:version|recap)|recap|in short|gist)\b/) && !is(/\bpistol\b/)) {
    if (i && is(/\b(do|job|role)\b/) && mine) return `${letter && mine.post && site !== mine.post ? `You hold ${mine.post}, not ${letter}. ` : ''}${defend || letter && !attack ? line(1) : attack ? line(0) : `${line(0)} ${line(1)}`}`;
    if (mine && is(/\battack\b/)) return `${first ? `${first.site} first${hits[1] ? `, ${hits[1].site} is the switch` : ''}. ` : ''}${line(0)}`;
    const s = [first && `Attack: ${first.site} first${hits[1] ? `, ${hits[1].site} is the switch` : ''}.`, ...calls.filter((x) => !x.attack || !x.site).map((x) => `Defence: watch for ${x.c.title.replace(/ \(they \w+\)| on attack$/, '')}.`),
      mine?.post && `You hold ${mine.post}.`].filter(Boolean).join(' ');
    return s || 'The plan has no calls yet.';
  }

  // How many are left. The first number is us, unless the sentence turns it around.
  const m = t.match(/\b([1-5]) ?(?:v|vs|versus|on|against) ?([1-5])\b/), up = is(/\bmanup\b|\bfirst (?:blood|kill|pick)\b/), down = is(/\bmandown\b|\bi died\b|\b(?:last|only one) (?:alive|left)\b/);
  const weHave = is(/\bwe (?:have |just |all |already |got it |got )*(?:plant\w*|down)\b|\bafter we plant|\bour plant|\bto (?:retake|get it back) after we\b|\buse to retake\b|\b(?:spike|it) (?:is )?down\b.*\b(?:stay|push out|hold|sit|play it)\b/) && !is(/\bthey (?:have |just )*planted\b/);
  const theirSpike = !weHave && (they && !we && is(/\bdo (?:they|flyquest)?\b.*\bafter (?:the |a )?plant/) || is(/\bafter (?:they|their) plant|\bthey (?:have |already |all )?(?:planted|got it down|got the spike|have it down)|\b(?:spike|it) (?:is )?(?:down|planted)|\bwe retak|\b(?:to|worth|we|should i|on) retak\w*|\bretake\b/) && !is(/\bthey (?:going to |even |ever |usually |all )*(?:retak|come back)|\btheir retake/)),
    ourSpike = weHave || !theirSpike && is(/\bwe (?:have |all |already )?(?:got (?:the )?spike|planted|plant)|\bafter (?:we|the|our)? ?plant\w*|\bpost ?plant|\b(?:they|their) (?:going to |even |ever |usually |all )*retak/)
      && !is(/\b(their|viper|killjoy|sova|they do|they have) .*post ?plant/);
  if (m || up || down) {
    const last = is(/\b(?:last|only one) (?:alive|left)\b/), us = m ? Number(m[1]) : last ? 1 : up ? 5 : 4, them = m ? Number(m[2]) : last ? 0 : up ? 4 : 5;
    if (!them) return `Alone it is rarely won: one against two after the plant, defenders won ${pct(live.alive.after['2v1'][0] - live.alive.after['2v1'][1], live.alive.after['2v1'][0])}. Go only if one is left or they are far away. Save your gun if you can.`;
    const before = live.alive.before, after = live.alive.after, a = before[`${us}v${them}`], b = before[`${them}v${us}`], r = after[`${them}v${us}`], ours = after[`${us}v${them}`];
    const odds = theirSpike && r ? `Defenders won ${pct(r[0] - r[1], r[0])} of rounds like this after a plant.` : ourSpike && ours ? `Attackers won ${pct(ours[1], ours[0])} of rounds like this after a plant.`
      : [!defend && a && `on attack ${pct(a[1], a[0])}`, !attack && b && `on defence ${pct(b[0] - b[1], b[0])}`].filter(Boolean).join(', ').replace(/^/, `${us} against ${them} was won: `) + ' (all teams).';
    const p = theirSpike && r ? 1 - r[1] / r[0] : null;
    return `${p !== null ? p < 0.25 ? 'Mostly not worth it: think about saving.' : p < 0.45 ? 'Possible, but only together. Save if you cannot meet first.' : 'Yes, go together.' : us > them ? 'Stay in pairs and give nothing back. Take space slowly.' : us < them ? 'Stay together, trade at once and do not look for a fight alone.' : 'It is even. Play the plan, in pairs.'} ${odds}`;
  }

  // Their Operator, by side, with the place it was seen most.
  if (is(/\bop\b/)) {
    const side = is(/\bon attack\b|\bthey attack\b/) ? 'attack' : is(/\bon defen|\bthey defend/) ? 'defend' : null, all = (o.people ?? []).filter((x) => x.kind === 'op' && (!side || x.side === side)),
      where = all.flatMap((x) => { const at = holders(d, `${key}|${x.side}`, d.bands.length, 1).filter((h) => h.player === x.player).flatMap((h) => h.bands).sort((p, q) => q.at - p.at)[0];
        return at?.at >= 3 ? [`seen most at ${d.maps[o.map].places[at.place].name}`] : []; });
    const who = all.length ? `${all.map((x, k) => `${usualTitle(d, x).replace(': ', ' ')}${where[k] ? `, ${where[k]}` : ''}`).join('. ')}.` : `Nobody stands out with the Operator${side ? ` when they ${side}` : ''} here.`;
    if (is(/\bwhen do they .*buy\b/)) return `${who} We do not count in which rounds they buy it.`;
    if (is(/\bif\b|\bstill go\b|\bhow (?:do|to|can)\b|\bwhich angle\b|\bsmoke\b|\bagainst\b|\bdeal\b/)) return `Do not cross that view alone. Smoke or flash it first, or go to ${elsewhere(site)}. ${who}`;
    return `${/^Nobody/.test(who) ? '' : 'Yes. '}${who}`;
  }

  // The spike is down: ours to keep, or theirs to win back.
  const result = (side: 'attack' | 'defend') => {
    // Without a site: the sites that stand out, or all their plants together.
    const every = team?.[side];
    if (!site && every && !siteFacts(spike, o.team, o.map, side).length && every.plants >= 10) return side === 'attack' ? `After their plants here they won ${every.wins} of ${every.plants} rounds.` : `After our side's plants here they won it back in ${every.wins} of ${every.plants} rounds.`;
    const s = site && team?.[side].sites[site], all = site && spike?.all[o.map]?.sites[site];
    if (!s || !all || s.plants < 5) return '';
    const usual = side === 'attack' ? all.wins : all.plants - all.wins;
    return `${side === 'attack' ? `After their plant at ${site} they won` : `After a plant against them at ${site} they won it back in`} ${s.wins} of ${s.plants} rounds (all teams: ${pct(usual, all.plants)}).`;
  };
  if (is(/\bwho .*\b(?:retake|first)\b/) && theirSpike) {
    const go = o.jobs.find((j) => j.first?.length);
    return `The plan names nobody for the retake.${go ? ` Our idea: ${go.name} first and the closest teammate right behind. Agree it with your coach.` : ' Agree it with your coach.'}`;
  }
  if (ourSpike) {
    const own = mine && i ? d.abilities.filter((r) => r[0] === CLOUD9_GC && r[4] === mine.agent).map((r) => r[5]).find((a) => abilityKind(a) === 'trap') : null,
      any = siteFacts(spike, o.team, o.map, 'defend').map((f) => `At ${f.site} they win it back ${f.strong ? 'more' : 'less'} often than others.`).join(' ');
    return `${own ? `Put ${nice(own)} on the way they come back, then ` : ''}${own ? 'hold' : 'Hold'} two different angles on the spike and trade.${result('defend') ? ` ${result('defend')}` : any ? ` ${any}` : ''}${is(/\b(save|or do they)\b/) ? ' We do not count how often they save.' : is(/\bhow (?:long|fast|quick)/) ? ' We do not count how long they take.' : is(/\bwhere\b.*\bfrom\b|\butil\w*/) ? ' We do not count the way they come or what they use then.' : ''}`;
  }
  const tools = mine && i ? d.abilities.filter((r) => r[0] === CLOUD9_GC && r[4] === mine.agent).map((r) => r[5]).filter((a) => nice(a).toLowerCase().split(' ').some((w) => w.length > 3 && t.includes(` ${w} `))) : [];
  if (theirSpike && is(/\bwhere do they (?:sit|stand|hold|play|hide|wait)/)) return `We do not count where they stand after a plant. ${result('attack')} Look at the far corners first, and go in together.`.replace('  ', ' ');
  if (theirSpike) return `${tools.length ? `${nice([...new Set(tools)][0])} first, just before you go in. ` : ''}Meet first, then go in together, not one by one.${mine?.post && site && mine.post !== site ? ` You come from ${mine.post}.` : ''} ${result('attack')
    || siteFacts(spike, o.team, o.map, 'attack').map((f) => `${f.strong ? `At ${f.site} they mostly keep it` : `At ${f.site} they often lose it, so go for it`}.`).join(' ')}`.trim();

  // A full site. Never send anybody into it.
  if (is(/\b(stack\w*|full|loaded|packed)\b/) && !is(/\b(?:eco|econ|save|saving|full ?buy|force)\b/)) {
    if (is(/\bwe (?:are |should |all )?(?:stack|going to stack)|\bi (?:want to )?stack|\bshould we stack|\blet us stack|\bstack .*\bdumb\b/)) {
      const n = o.sites?.find((x) => x.what === site), top = [...o.sites ?? []].sort((a, b) => b.n - a.n)[0], x = n ?? top;
      return `The plan has no stack.${x && x.rounds >= 10 ? ` They planted at ${x.what} in ${x.n} of ${x.rounds} rounds, so a stack leaves the other sites open the rest of the time.` : ''} Move only when you see three or more.`;
    }
    if (site) return `Do not go to ${site}. Go to ${elsewhere(site)}${callAt(elsewhere(site)) ? `, that is call ${callAt(elsewhere(site))!.n}` : ''}. Say it early, and go together.`;
    return `Nobody can know that before the round. ${first ? `Look at ${first.site} first: three or more there means go to ${elsewhere(first.site)}.` : 'Look first, then choose the emptier site.'}`;
  }

  // A call that did not work.
  if (is(/\b(?:plan b|backup|fall ?back|cooked|what then|second option|other option)\b|\b(?:call|plan|it|a|b|c|this|that|first)\b.*\b(?:fail\w*|(?:does|did|do|is) not (?:work|go)\w*|not working)\b/) && !is(/\bi (?:fail|did)/)
    || is(/\b(?:stuffed|stopped us|shut (?:us )?down|get(?:ting)? destroyed|keep (?:losing|dying|failing)|lost)\b.*\b(?:a|b|c)\b.*\b(?:twice|again|else|now|what|times)\b|\bwhat else\b/)) {
    const next = site ? elsewhere(site) : hits[1]?.site;
    if (is(/\bset ?up .*chang|\bchanged\b/)) return `Then trust what you see, not the counts: they are from past rounds. Look first, and go to the site with fewer players.${next ? ` The switch in the plan is ${next}.` : ''}`;
    return next ? `Then switch to ${next}${callAt(next) ? `: that is call ${callAt(next)!.n}` : ''}. Go together, and say it before the round.` : `The plan has no second site yet. ${first ? `Try ${elsewhere(first.site!)}, and ask your coach.` : 'Ask your coach.'}`;
  }

  // Leaving a site.
  if (is(/\bthey\b.*\brotat|\b(?:get|reach|move) (?:to|over)\b.*\bafter we\b/) && is(/\bhow|when|long|fast\b/)) return `We do not count how fast they move to another site.${first ? ` ${elsewhere(first.site)} is our switch when ${first.site} is full.` : ''}`;
  if (is(/\brotat\w*|\bleave (?:my )?site|\b(?:hear|heard|see|noise) .*\b(?:should|do|go|call|help)\b/)) {
    if (is(/\banchor\w*/) && mine?.post) return `You hold ${mine.post}, so stay there first. Move only when somebody sees three or more at another site, or the spike.`;
    if (is(/\bwho\b/)) return `The plan does not name who calls the rotate.${mine?.post ? ` Tell the others when you see three or more at ${mine.post}.` : ''}`;
    const sure = is(/\b(?:all|four|five|4|5|everyone|whole team|spike)\b/);
    if (site && mine?.post && is(/\b(?:from|leave|off) (?:a|b|c)\b/)) return mine.post === site
      ? `Not yet. Stay at ${site} until somebody sees three or more at another site, or the spike. One kill is not enough.` : `The plan has you at ${mine.post}, not ${site}. Move only when somebody sees three or more, or the spike.`;
    if (site && mine?.post === site) return `You hold ${site}, so stay. Call it now, and let the others come to you.`;
    return sure ? `Yes, go to ${site ?? 'that site'} now and meet ${list(site ? mates(site) : []) || 'the others'} first. Say that ${mine?.post ?? 'your site'} is empty.`
      : `Not yet. Noise can be a fake. Say it, stay close to ${mine?.post ?? 'your site'}, and go when somebody sees three or more or the spike.`;
  }

  // What others can read about us.
  const named = i ? mine && d.abilities.filter((r) => r[0] === CLOUD9_GC && r[4] === mine.agent).map((r) => r[5]).find((a) => new RegExp(`\\b(?:${nice(a).toLowerCase().split(' ').join('|')}${/wire/.test(a) ? '|trips?|traps?' : /cam/.test(a) ? '|cams?|camera' : ''})\\b`).test(t)) : null;
  if (is(/\b(?:predictable|obvious|readable|punish\w*)\b|\b(?:read|know|expect|learn)\b.*\b(?:on|about|of|from|where|how) (?:me|i|my|us)\b|\b(?:my|are my) .*\b(?:same|habits?)\b|\bhabits? of mine\b|\bmy (?:habits?|tells?)\b|\b(?:move|change|switch) (?:up )?my\b/) && i) return mine?.tell
    ? `${named && !mine.tell.includes(nice(named)) ? `Nothing stands out about your ${nice(named)}. ` : is(/\bmove|change|switch\b/) ? 'Yes, sometimes. ' : ''}${mine.tell}` : `Nothing about you is clear enough to read here. ${is(/\bmove|change|switch\b/) ? 'Keep it, and change it once in a while.' : 'Still, change your first spot sometimes.'}`;

  // Where I am on defence.
  if (mine?.post && !attack && is(/\banchor\w*|\bmy (?:site|spot|position|post)\b|\bwh(?:ere|ich site) (?:am|do|should|will) i(?: (?:play|stand|standing|hold|holding|supposed|be|start|set ?up|on)\b| $)|^ (?:my )?on defence(?: site| spot)? $|\bam i (?:holding|on|playing|at|standing)\b|\bwhere i (?:play|stand|hold)\b/)
    && !is(/\b(smoke|flash|trip|cam|cage|dart|prowler|wall|util|entry|trap|put|throw|use|alone|solo|first)\b/)) return `${site && !is(/\bor (?:a|b|c)\b/) ? site === mine.post ? 'Yes. ' : 'No. ' : ''}On defence you hold ${mine.post}${mates(mine.post).length ? ` with ${list(mates(mine.post))}` : ' alone'}. ${part(line(1), /^(?!On ).*(?:Keep|Use|Take|early|with)/) ?? ''}`.trim();
  if (mine && is(/\bam i (?:alone|solo)\b|\btrad\w* me\b.*\b(?:solo|alone)\b|\bor (?:am i )?solo\b/)) {
    const at = site ?? mine.post;
    if (at && at !== mine.post) return `You are not at ${at} on defence: ${list(mates(at)) || 'nobody'} ${mates(at).length > 1 ? 'hold' : 'holds'} it. You hold ${mine.post}${mates(mine.post!).length ? ` with ${list(mates(mine.post!))}` : ' alone'}.`;
    if (at) return mates(at).length ? `No, ${list(mates(at))} ${mates(at).length > 1 ? 'are' : 'is'} at ${at} with you on defence.` : `Yes, on defence you hold ${at} alone. Stay alive and call for help.`;
  }
  if (mine && is(/\bwho (?:am|do|should|will) i (?:trad\w*|cover\w*|follow\w*|help\w*|back\w*|play\w* with)/)) {
    const l = ([0, 1] as const).filter((k) => (k ? !attack : !defend)).flatMap((k) => { const w = line(k).match(/\bTrade ([^ .]+)\./)?.[1]; return w ? [`${SIDES[k]}, trade ${w}.`] : []; });
    return l.length ? l.join(' ') : 'The plan names nobody for you. Stay close to your team.';
  }
  if (is(/\bwho .*\blead/) && (attack || defend)) {
    const l = calls.filter((x) => x.attack === attack).flatMap((x) => { const j = o.jobs.find((y) => splitDo(x.c.detail)[0].startsWith(`${y.name} `)); return j ? [`${j.name} leads call ${x.n}.`] : []; });
    return l.join(' ') || `The plan names no leader for our ${attack ? 'attack' : 'defence'}.`;
  }

  if (is(/\bflank\w*|\blurk\w*|\bbehind us\b/)) {
    const w = o.jobs.find((j) => /watch our back/.test(line(0, j)));
    return `Our data does not show who walks alone or comes from behind.${w ? ` On attack ${w === mine ? 'you watch' : `${w.name} watches`} our back${line(0, w).match(/ with [A-Z][\w ]+?(?= on the way|\.)/)?.[0] ?? ''}.` : ''}`;
  }
  if (is(/\bfak\w*/)) return `Our data does not show fakes. ${they && !we ? 'Wait for a second sign before you leave your site.' : 'If you fake, use one ability early and go to the other site together.'}`;

  // Money.
  if (is(/\bpistol\b/)) {
    if (they && is(/\b(?:after|lose|lost|second round|win|won)\b/)) return `${o.pistol?.at(-1) ?? 'We know too little about their pistol rounds.'}${is(/\bsite|\bwhere\b/) ? ' We do not count their sites apart for that round.' : ''}`;
    if (we && is(/\b(?:los\w*|save|after|force)\b/) && o.lostPistol) return o.lostPistol;
    return `${o.pistol?.slice(0, 2).join(' ') || 'We know too little about their pistol rounds.'}${they && is(/\b(?:rush\w*|fast|slow|site|where|plant|hit)\b/) ? ' We do not count their speed or sites apart for pistol rounds.' : ''}${is(/\bbuy\b|\bwhat about\b/) ? ' The plan does not say what you buy: ask your coach.' : first && is(/\bplan|\bdo\b/) ? ` Our first site is still ${first.site}.` : ''}`;
  }
  if (is(/\b(?:anti ?eco|against (?:an? |their )?eco|they are (?:on )?(?:an? )?(?:eco|sav|broke|low))/) && !is(/\bor (?:forc|buy|sav)/)) return `They have weak guns, so keep your distance, stay in pairs and never run in alone.${o.money ? ` ${o.money}` : ''}`;
  if (is(/\b(?:eco\w*|econ|economy|save|saving|saved|broke|bonus|force|forcing|forced|buys|buy|buying|money|full ?buy|low buy)\b/)) {
    if (they && !is(/\bwe are\b/)) return `${o.money || 'We have too few of their rounds to say what they buy.'}${is(/\bwhere\b|\bstack|\bdo they (?:play|go)/) ? ' We do not count places apart for those rounds.' : ''}`;
    return `The plan has nothing special for that round. With weak guns, stay in one group and fight up close.${first && !defend ? ` ${first.site} stays our first site.` : ''}`;
  }

  // How fast, when, how often, and where they go.
  const n = o.sites ?? [], total = n[0]?.rounds ?? 0, count = (s: string) => n.find((x) => x.what === s)?.n ?? 0;
  const times = Object.entries(team?.attack.times ?? {}).filter(([s]) => !site || s === site).flatMap(([, v]) => Object.entries(v).flatMap(([at, x]) => Array.from({ length: x.plants }, () => Number(at)))).sort((a, b) => a - b),
    pace = () => times.length < 8 ? 'We have too few of their plants to say how fast they are.' : `${site ? `At ${site}` : 'Here'} half of their plants came in the first ${times[Math.floor(times.length / 2)] + 5} seconds, and ${times.filter((x) => x >= 60).length} of ${times.length} after the first minute.`;
  const asksTime = is(/\b(?:fast|slow|slowly|speed|pace|tempo|early|late|what time|fastest|slowest|how long|average|avg|quick(?:ly)?|seconds left)\b|\bwhen (?:do|does|are|will) (?:they|the)\b.*\b(?:plant|hit|go|come|attack|push|rush|execute)\w*/) && !is(/\b(op|put|place|use)\b/),
    asksWhere = is(/\b(?:which|what|where|how (?:often|many|much)|favou?rite|most|always|usually|ever|again|a lot|often|likely|prefer|going to|do they)\b/) && is(/\b(?:hit\w*|rush\w*|go|goes|going|attack\w*|plant\w*|push\w*|like|site|come|target\w*|execut\w*)\b/);
  if (they && is(/\bfastest\b/)) {
    const by = sites.flatMap((s) => { const l = Object.entries(team?.attack.times?.[s] ?? {}).flatMap(([at, x]) => Array.from({ length: x.plants }, () => Number(at))).sort((a, b) => a - b); return l.length >= 5 ? [{ s, at: l[Math.floor(l.length / 2)] + 5, n: l.length }] : []; }).sort((a, b) => a.at - b.at);
    if (by.length) return `${by[0].s}: half of their ${by[0].n} plants there came in the first ${by[0].at} seconds.${by[1] ? ` ${by.slice(1).map((x) => `${x.s}: ${x.at} seconds`).join(', ')}.` : ''}`;
  }
  if (they && asksTime && !is(/\b(?:if|when) .*\bwhat do i\b/)) return `${pace()}${is(/\bseconds left\b|\blate\b|\bnothing\b/) ? ` Stay at ${mine?.post ?? 'your site'} and do not look for a fight.` : ''}`;
  if (is(/\bnothing (?:is )?happen\w*|\bseconds left\b/)) return `Stay at ${mine?.post ?? 'your site'} and do not look for a fight: late hits come. ${pace()}`;
  if (they && asksWhere && !is(/\bi (?:do|go|smoke|flash)|\bwhat do (?:i|we)\b|\bwhat do they do\b|\bwe (?:go|hit|attack|push)\b/) && !is(/\b(?:put|place|use|smoke|wall|trap|util\w*|after they lose)\b/)) {
    if (total < 10) return 'We have too few of their plants here to say.';
    const at = site ?? (i ? mine?.post ?? null : null);
    const soon = is(/\bnext round\b/) ? 'Nobody can know that. ' : '';
    if (at) return `${soon || (i && !site ? 'Maybe. ' : '')}They planted at ${at} in ${count(at)} of ${total} rounds with a plant (${sites.filter((s) => s !== at).map((s) => `${s}: ${count(s)}`).join(', ')}). ${is(/\bspot|default|\bback\b/) ? 'We do not count the exact spot. ' : ''}${is(/\brush|\bfast\b/) ? pace() : ''}`.trim();
    return `${soon}They planted at ${list([...n].sort((a, b) => b.n - a.n).map((x) => `${x.what} ${x.n} times`))}, in ${total} rounds with a plant.`;
  }
  // Their abilities where we go, or where they come.
  const move = (l: [Move, string][]) => l.sort((a, b) => b[0].n / b[0].rounds - a[0].n / a[0].rounds).slice(0, 2).map(([x, s]) => `${moveText(d, o.map, x)} when they ${s}, ${x.n} of ${x.rounds} rounds`).join(', and ');
  if (!is(/\bmid\b/) && is(/\b(?:anything|something|stuff|util\w*|traps?|set ?ups?|waiting)\b/) && !is(/\b(?:i put|my (?:util|trap|trip|setup))\b/)) {
    const side = attack || is(/\bwhen we go\b|\binto\b/) ? 'defend' : defend ? 'attack' : null, places = d.maps[o.map].places, spot = places.findIndex((p) => p.name.length > 3 && t.includes(` ${p.name.toLowerCase()} `)),
      all = (['defend', 'attack'] as const).filter((s) => !side || s === side).flatMap((s) => (live.moves[`${key}|${s}`] ?? []).map((x) => [x, s] as [Move, string])),
      here = all.filter(([x]) => spot >= 0 ? x.place === spot : !site || places[x.place].name.startsWith(`${letter} `));
    return here.length ? `Expect ${move(here)}.` : `I know no habit of theirs ${spot >= 0 ? `at ${places[spot].name}` : site ? `at ${site}` : 'there'}.`;
  }
  return null;
}
