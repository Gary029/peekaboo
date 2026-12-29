// One short answer for each topic (boo-topics.ts). Every fact comes from the match plan or from counts. When we have neither, Boo says so.
import type { LiveData } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { abilityKind } from './ability-kinds.ts';
import { answerMore, MORE, type More } from './boo-more.ts';
import type { Topic } from './boo-topics.ts';
import { isType, ownAbilities, type Heard } from './boo-words.ts';
import { whatItDoes } from './ability-facts.ts';
import { ULTS, ultOf, useOf, type Moment } from './ability-use.ts';
import { gameFact } from './game-facts.ts';
import { operatorSpot, placeCalled } from './way-in.ts';
import { nice, type Card } from './cards.ts';
import { holding, counterOf } from './counters.ts';
import { CLOUD9_GC, type MapData } from './data.ts';
import { FEW, moveText } from './live-logic.ts';
import { jobFor, SIDES, siteText, SMOKES, splitDo, weAttack, type Job } from './match-plan.ts';
import { callText, stays, type Ask, type Orders } from './player-side.ts';
import { rankSites, siteWhy } from './site-choice.ts';
import { myPage, practise } from './my-page.ts';
import { siteIn } from './sites.ts';
import { spotText } from './spots.ts';
import { lastNote, usualProof, usualTitle } from './usual.ts';
import { meAnswers } from './boo-answers-me.ts';
import { planAnswers } from './boo-answers-plan.ts';
import { themAnswers } from './boo-answers-them.ts';
import { roundAnswers } from './boo-answers-round.ts';
import { restAnswers } from './boo-answers-rest.ts';


export type Asked = { d: MapData; live: LiveData; o: Orders; spike: SpikeData | null; me: string; h: Heard };
export const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? ''), up = (s: string) => s && s[0].toUpperCase() + s.slice(1),
  low = (s: string) => s && s[0].toLowerCase() + s.slice(1), pct = (n: number, all: number) => `${Math.round(100 * n / Math.max(1, all))}%`,
  holds = (l: string[]) => (l.length > 1 ? 'hold' : 'holds'), sentences = (s: string) => s.split(/(?<=[.!?])\s+/).filter(Boolean);
/** The start of a job line, "On attack, lead call 1 (Turret): ", is for the page. Spoken answers leave it out. */
export const HEAD = /^On \w+, (?:no call yet|(?:lead )?call \d(?: \([^)]*\))?): |^Call \d(?:, you lead)?: /;
export const ASK_NAME = 'Which player are you? Choose your name on My page, then ask again.', SEEN = 'I see only past rounds and our match plan, not the live game.';

/** "Who is their best player", and "should I buy an Operator". */
export const BEST = /\b(?:best|top|strongest|scariest|dangerous|star)\b.{0,12}\b(?:players?|one|guy|fragger|duelist|person)\b|\bwho (?:is|are) (?:the |their )?(?:most )?(?:carry\w*|star|mvp|best|strongest|dangerous|scariest)\b|\bwho (?:do|should|must) (?:i|we) (?:have to |need to )?(?:watch out for|look out for|worry about|fear)\b/,
  BUY_OP = /\b(?:should|can|could|may|do|shall) (?:i|we|me) (?:buy |get |use |take |play |have |go |pick up |save )?(?:an? |the |our )?op\b/;


/** Everything the answers share: the plan, the counts and the question, worked out once for a question. */
function context(topic: Topic, q: Asked) {
  const { d, live, o, spike, me, h } = q, say = (s: string): Ask => ({ kind: 'answer', say: s.replace(/\s+/g, ' ').trim() }), mine = o.jobs.find((j) => j.player === me),
    key = `${o.team}|${o.map}`, places = d.maps[o.map].places, sites = places.filter((p) => p.kind === 'site').map((p) => p.name).sort(), is = (r: RegExp) => r.test(h.t);
  const calls = o.calls.map((c, i) => ({ n: i + 1, i, c, attack: weAttack(c.title), site: weAttack(c.title) ? siteIn(splitDo(c.detail)[0]) : null, leader: o.jobs.find((j) => splitDo(c.detail)[0].startsWith(`${j.name} `)) }))
      .filter((x) => x.c.title.trim()), hits = calls.filter((x) => x.attack && x.site), first = hits[0], second = hits[1],
    at = (s: string) => o.jobs.filter((j) => j.post === s), mates = (s: string) => at(s).filter((j) => j !== mine).map((j) => j.name),
    elsewhere = (s: string | null) => hits.find((x) => x.site !== s)?.site ?? rankSites(d, live, o.map).find((x) => x.site !== s)!.site, callAt = (s: string) => hits.find((x) => x.site === s),
    line = (k: 0 | 1, j: Job | undefined = mine) => (j ? jobFor(j.text, SIDES[k]) : ''), only: 0 | 1 | null = h.side === 'attack' ? 0 : h.side === 'defend' ? 1 : null,
    both = ([0, 1] as const).filter((k) => (only === null || k === only) && line(k)),
    /** The sentences of my job that fit, side by side. */ part = (r: RegExp) => both.flatMap((k) => { const l = sentences(line(k)).filter((x) => r.test(x)); return l.length ? [`${SIDES[k]}, ${l.map((x, i) => (i ? up(x.replace(HEAD, '')) : low(x.replace(HEAD, '')))).join(' ')}`] : []; }).join(' ');
  const moves = (['defend', 'attack'] as const).flatMap((side) => (live.moves[`${key}|${side}`] ?? []).map((m) => ({ m, side }))), theirSide = only === 0 ? 'defend' : only === 1 ? 'attack' : null,
    onSide = (l: typeof moves) => { const s = l.filter((x) => x.side === theirSide); return s.length ? s : l; },
    top = (l: typeof moves) => [...l].sort((a, b) => b.m.n / b.m.rounds - a.m.n / a.m.rounds).slice(0, 2).map(({ m, side }) => `${moveText(d, o.map, m)} when they ${side}, ${m.n} of ${m.rounds} rounds`).join(', and '),
    mostly = (p: string) => Object.entries(d.playerRounds).filter(([k]) => k.startsWith(`${key}|`) && k.split('|')[3] === p && k.split('|')[4]).sort((x, y) => y[1][0] - x[1][0])[0]?.[0].split('|')[4],
    people = (p: string, agent?: string | null) => (o.people ?? []).filter((x) => x.player === p && (!agent || x.agent === agent)).map((x) => `${usualTitle(d, x).replace(': ', ' ')}.`), theirs = [...new Set(moves.map((x) => x.m.ability))],
    /** The ability in the question: one they use here if we counted it, else the first one the words can mean. */ thing = h.things.find((a) => theirs.includes(a)) ?? h.things[0] ?? null,
    callOn = (a: string | null) => (a ? calls.find((x) => x.c.title.includes(nice(a))) : undefined), alive = live.alive, missing = h.letter && !h.site ? `There is no ${h.letter} on ${d.maps[o.map].name}.` : null;
  /** A call without its leader and its smaller notes. */
  const inShort = (c: Card) => sentences(splitDo(c.detail)[0]).filter((x) => !/ leads\.$|sometimes starts there|seconds left|^Also expect|^If \S+ is on|^Watch for/.test(x)).slice(0, 4).join(' ');
  /** A job says "you" to its own player. Told to somebody else, it is about them. */
  const ofMate = (s: string) => s.replace(/([^ .]+) trades you\./g, (_, w) => (w === mine?.name ? 'You trade them.' : `${w} trades them.`)).replace(/\bYou are alone, so stay alive and call for help\./g, 'They are alone there.').replace(/\byou lead\b/g, 'they lead').replace(/before you go\b/g, 'before they go');
  /** My part in one attack call. */
  const partOf = (j: Job | undefined, n: number) => line(0, j).split(/(?=Call \d)/).find((y) => new RegExp(`\\bcall ${n}\\b`, 'i').test(y)) ?? '';
  /** The same, in full: "the same at A Site" says nothing without the call before it. */
  const wholePart = (j: Job | undefined, n: number): string => {
    const p = partOf(j, n), site = p.match(/the same at (.+?)(?: from [^.]+)?\./)?.[1], way = p.match(/the same at .+?( from [^.]+)\./)?.[1], base = site ? hits.find((x) => x.n !== n && !/the same at/.test(partOf(j, x.n)) && partOf(j, x.n)) : undefined;
    // The same at a site, or the same smoke or flash at the next dangerous place.
    const old = /^[A-C] Site$/.test(site ?? '') ? base?.site : base && o.covers?.[base.i]?.find((x) => x.player === j?.player)?.place;
    if (!site || !base || !old) return p;
    const lead = o.jobs.find((x) => x.first?.includes(base.i))?.name, now = o.jobs.find((x) => x.first?.includes(n - 1))?.name, t = partOf(j, base.n).replace(HEAD, '').replace(/ from [A-Z][^.]*(?=\.)/, way ?? '').replaceAll(old, site);
    return `Call ${n}: ${lead && now ? t.replaceAll(lead, now) : t}`;
  };
  /** Where the plan tells me to use this smoke or flash. A job that the coach rewrote counts, not our first idea. */
  const myCovers = (a: string) => (only === 1 ? '' : (o.covers ?? []).flatMap((l, i) => l.filter((x) => x.player === me && x.ability === nice(a) && mine?.text.includes(x.ability)
    && (h.call ? h.call === i + 1 : !h.site || callAt(h.site)?.i === i)).map((x) => `Call ${i + 1}: use ${x.ability} at ${x.place} before ${x.own ? 'going' : `${x.entry} goes`} in.`)).join(' '));
  /** The spots the coach chose for these abilities of the player, for the site or side they ask about. */
  const mySpots = (abilities: string[]) => { const l = (o.spots ?? []).filter((s) => s.player === me && abilities.includes(s.ability)), asked = (h.site && callAt(h.site)?.i) ?? (h.call ? h.call - 1 : null),
      side = l.filter((s) => { const c = calls.find((x) => x.i === s.call); return c && (only === null || c.attack === (only === 0)); }), near = asked === null ? side : side.filter((s) => s.call === asked);
    return near.map((s) => `Call ${s.call + 1}: ${spotText(s)}.`).join(' '); };
  /** The way into the site for a call of ours, and the way they mostly come. */
  const called = (i: number) => placeCalled(d, o.map, i), wayFor = (i: number | undefined) => (o.ways ?? []).find((w) => w.call === i), firstOf = (i: number) => o.jobs.find((j) => j.first?.includes(i)),
    comes = (s: string | null | undefined) => { const c = s ? o.foeWays?.come[s] : undefined, w = c?.ways[0]; return c && w && w[1] / c.players >= 0.4 ? { from: called(w[0]), share: pct(w[1], c.players), rounds: c.rounds, next: c.ways[1] ? called(c.ways[1][0]) : null } : null; },
    early = o.foeWays?.early, stood = (i: number) => early?.places.find(([k]) => k === i)?.[1] ?? 0;
  /** "Their wall and their mollies": the best known place of each. */
  const eachOf = (l: typeof moves) => { const s = onSide(l), a = [...new Set(s.map((x) => x.m.ability))]; return a.length > 1 && is(/\band\b/) ? list(a.map((x) => s.filter((y) => y.m.ability === x).sort((p, r) => r.m.n / r.m.rounds - p.m.n / p.m.rounds)[0]).sort((p, r) => r.m.n - p.m.n).slice(0, 3).map(({ m, side }) => `${moveText(d, o.map, m)} when they ${side}, ${m.n} of ${m.rounds} rounds`)) : top(l); };
  const goInstead = (s: string | null) => { const to = elsewhere(s); return `Go to ${to}${callAt(to) ? `, that is call ${callAt(to)!.n}` : ''}. Say it early, and go together.`; };
  const operator = (): string => {
    const every = (o.people ?? []).filter((x) => x.kind === 'op'), now = every.filter((x) => !theirSide || x.side === theirSide), all = now.length ? now : every;
    const not = h.foe && !every.some((x) => x.player === h.foe) ? `${d.players[h.foe]} does not stand out with the Operator here. ` : '';
    return not + (all.length ? all.map((x) => { const b = operatorSpot(d, o.team, o.map, x);
      return `${usualTitle(d, x).replace(': ', ' ')}${is(/\bhow (?:often|much|many)\b/) ? `: ${x.n} of ${x.rounds} rounds` : ''}${b !== null ? `, seen most at ${places[b].name}` : ''}${lastNote(x)}.`; }).join(' ') : `Nobody stands out with the Operator${theirSide ? ` when they ${theirSide}` : ''} here.`);
  };
  const planted = () => {
    const n = o.sites ?? [], total = n[0]?.rounds ?? 0, count = (s: string) => n.find((x) => x.what === s)?.n ?? 0;
    if (total < FEW) return 'We have too few of their plants here to say.';
    return h.site ? `They planted at ${h.site} in ${count(h.site)} of ${total} rounds with a plant (${sites.filter((s) => s !== h.site).map((s) => `${s}: ${count(s)}`).join(', ')}).`
      : `They planted at ${list([...n].sort((a, b) => b.n - a.n).map((x) => `${x.what} ${x.n} times`))}, in ${total} rounds with a plant.`;
  };
  const pace = () => {
    const times = Object.entries(spike?.teams[key]?.attack.times ?? {}).filter(([s]) => !h.site || s === h.site).flatMap(([, v]) => Object.entries(v).flatMap(([t, x]) => Array.from({ length: x.plants }, () => Number(t)))).sort((a, b) => a - b);
    if (times.length < 8) return 'We have too few of their plants to say how fast they are.';
    const by = is(/\bfastest\b/) ? sites.flatMap((s) => { const l = Object.entries(spike?.teams[key]?.attack.times?.[s] ?? {}).flatMap(([t, x]) => Array.from({ length: x.plants }, () => Number(t))).sort((a, b) => a - b); return l.length >= 5 ? [{ s, at: l[Math.floor(l.length / 2)] + 5 }] : []; }).sort((a, b) => a.at - b.at) : [];
    if (by.length > 1) return `Fastest at ${by[0].s}: half of their plants there came in the first ${by[0].at} seconds. ${by.slice(1).map((x) => `${x.s}: ${x.at} seconds`).join(', ')}.`;
    const half = times[Math.floor(times.length / 2)] + 5, late = times.filter((x) => x >= 60).length;
    return `${half <= 40 ? 'Often fast' : half >= 60 ? 'Mostly slow' : 'Not very fast, not very slow'}: ${h.site ? `at ${h.site} ` : ''}half of their plants came in the first ${half} seconds, and ${late} of ${times.length} after the first minute.`;
  };
  const down = (us: number, them: number, after: 'they' | 'we' | null): string => {
    const r = after === 'they' ? alive.after[`${them}v${us}`] : after === 'we' ? alive.after[`${us}v${them}`] : null, a = alive.before[`${us}v${them}`], b = alive.before[`${them}v${us}`], p = r && (after === 'they' ? 1 - r[1] / r[0] : r[1] / r[0]);
    const what = us === 1 ? them === 1 ? 'It is even. Use the time and your ability first, and do not run.' : 'You are alone, so do not run at them. Hide, use the time, and meet them one by one. If it looks lost, save your gun.' : us > them ? 'Stay in pairs and give nothing back. Take space slowly.' : us < them ? 'Stay together, trade at once, and do not look for a fight alone.' : 'It is even. Play the plan, in pairs.';
    if (p) return `${after === 'they' ? p < 0.25 ? 'Mostly not worth it: think about saving.' : p < 0.45 ? 'Possible, but only together. Save if you cannot meet first.' : 'Yes, go together.' : what} ${us} against ${them} after a plant, the ${after === 'they' ? 'defenders' : 'attackers'} won ${Math.round(100 * p)}% (all teams).`;
    const odds = [only !== 1 && a && `on attack ${pct(a[1], a[0])}`, only !== 0 && b && `on defence ${pct(b[0] - b[1], b[0])}`].filter(Boolean).join(', ');
    return `${what}${odds ? ` ${us} against ${them} was won: ${odds} (all teams).` : ''}`;
  };
  /** Who planted, when the sentence says so. "They are defusing" means that we did. */
  const spikeSide = is(/\bplanted by (?:us|me)\b|\bour (?:spike|plant) is\b/) ? 'we' : is(/\bplanted by them\b/) ? 'they' : is(/\bthey (?:have |just |already |all |got )*(?:the )?plant|\bretak|\b(?:we|i) (?:can |have to |need to |must |are |am )*defus/) ? 'they' : is(/\b(?:we|i) (?:have |just |already |all |got )*(?:the )?plant|\bpost ?plant|\bafter (?:the |our )?plant|\b(?:they|he|she|somebody|someone) (?:are |is |start )*(?:stick\w* |tapp?\w* )?(?:the )?(?:defus|stick)|\b(?:stop|deny|block) (?:the |their )?defus/) ? 'we' : null,
    moment: Moment = spikeSide === 'they' ? 'retake' : spikeSide === 'we' ? 'planted' : only === 1 ? 'defend' : 'attack';
  /** An ultimate by its name, or "my ult" for my agent. */
  const ult = ULTS.find(([r]) => is(r))?.[1] ?? (is(/\bult(?:s|i|ies|imates?)?\b/) ? ultOf(h.agent && h.agent !== mine?.agent ? h.agent : h.foe ? mostly(h.foe) : mine?.agent) : null),
    ultBy = ULTS.find((x) => x[1] === ult)?.[2] ?? null;
  /** Every exact spot the coach chose, for the site, call or side in the question. */
  const allSpots = () => { const n: number | null = (h.site ? callAt(h.site)?.i : undefined) ?? (h.call ? h.call - 1 : null), l = (o.spots ?? []).filter((s) => (n === null || s.call === n) && (!h.mate || s.player === h.mate.player));
    return l.length ? l.map((s) => `Call ${s.call + 1}: ${spotText(s)}.`).join(' ') : `No exact spots are chosen${n === null ? '' : ` for call ${n + 1}`} yet. The coach can tap them on the small map, under Change the plan.`; };
  const ownTool = (): string | null => { const has = ownAbilities(d, mine); return h.things.find((a) => has.includes(a)) ?? null; };
  /** What the page says about somebody, said to that player. */
  const toMe = (x: string) => (mine ? x.replaceAll(`${mine.name} uses `, 'You use ').replaceAll(`before ${mine.name} goes in`, 'before you go in').replaceAll(': You use', ': you use') : x);
  const needMe = new Set<Topic>(['job_attack', 'job_defence', 'my_site', 'am_i_first', 'who_trades_me', 'who_do_i_trade', 'alone', 'my_smoke', 'my_ability', 'read_me', 'my_practice', 'my_agent', 'round_start', 'my_pistol', 'my_move', 'info_or_hold']);
  // "Do we wait for the wall on call 2?": the sentence of that call that says it.
  const waits = is(/\bwait/) && thing ? (h.call ? calls.filter((x) => x.n === h.call) : calls.filter((x) => x.attack)).flatMap((x) => x.c.detail.match(/(?:Do not wait for|Wait out) [^.]+\.|[A-Z][^.]* usually stands alone\. [^.]+\./g)?.filter((s) => s.includes(nice(thing))) ?? [])[0] : undefined;
  const mineTool = ownTool();
  const spy = (a: string) => (mine!.tell.includes(nice(a)) ? ' They can read that, so change it sometimes.' : '');

  // Another map by name: this plan is not about it.
  const other = Object.entries(d.maps).find(([m, x]) => m !== o.map && x.name !== d.maps[o.map].name && is(new RegExp(`${x.name === 'Split' ? '(?:\\bon |\\bfor |^ )' : '\\b'}${x.name.toLowerCase()}\\b`)));
  return {
    alive, allSpots, at, both, callAt, callOn, called, calls, comes, d, down, eachOf, early, elsewhere, first, firstOf,
    goInstead, h, hits, inShort, is, key, line, live, mates, me, mine, mineTool, missing, moment, mostly, moves, myCovers,
    mySpots, needMe, o, ofMate, onSide, only, operator, other, ownTool, pace, part, partOf, people, places, planted, say,
    second, sites, spike, spikeSide, spy, stood, theirSide, theirs, thing, toMe, top, ult, ultBy, waits, wayFor, wholePart
  } as const;
}
/** What an answer file gets. */
export type Context = ReturnType<typeof context>;

/** The answer for one topic. The first checks below send a question to a better topic. The topics themselves are in the boo-answers-*.ts files. */
export function answerTopic(topic: Topic, q: Asked): Ask {
  const c = context(topic, q), {
    allSpots, at, called, comes, d, down, first, h, hits, is, line, mates, me, mine, mineTool, moment, mostly, moves,
    myCovers, mySpots, needMe, o, only, other, planted, say, second, spike, spikeSide, theirSide, theirs, top, ult, ultBy,
    waits, wayFor
  } = c;
  // A coach who asks what to practise means the team.
  if (!mine && topic === 'my_practice') return answerTopic('check_call', q);
  if (topic === 'call_n' && is(/\bwhen\b/) && is(/\b(?:drop|switch|leave|give up|stop trying)\b/)) return answerTopic('call_failed', q);
  if (topic === 'one_thing' && is(/\bsmokes?\b/) && is(/\b(?:spot|place|where)\b/)) return answerTopic('my_smoke', q);
  // "My part in the second call", "what do I do in the second attack": about that call.
  if (h.call && ['one_thing', 'plan_short', 'job_all', 'job_attack'].includes(topic)) return answerTopic('call_n', q);
  if (waits) return say(waits);
  if (topic === 'who_trades_me' && is(/\b(?:am|do|should|will) i trad\w*|\bi am trading\b/)) return answerTopic('who_do_i_trade', q);
  if (topic === 'who_do_i_trade' && is(/\bwho (?:will |should |can |is going to )?(?:trad|cover)\w* me\b/)) return answerTopic('who_trades_me', q);
  if (o.star && ['their_opener', 'not_counted', 'their_type'].includes(topic) && is(BEST) && !is(/\bopen\w*|\bfirst (?:kill|blood|fight|duel)|\bentr/)) return say(o.star);
  if (mineTool && (topic === 'job_all' || (topic === 'my_smoke' && !SMOKES.has(mineTool) && abilityKind(mineTool) !== 'wall'))) return answerTopic('my_ability', q);
  if (!mine && topic === 'my_smoke') return say(allSpots());
  if (!mine && topic === 'my_ability' && h.mate) return answerTopic('mate_job', q);
  if (!mine && needMe.has(topic) && !(h.mate && topic.includes('trade'))) return say(ASK_NAME);
  // "They are defusing", "should we hide or peek": our spike is down, whatever else the words look like.
  if (topic === 'they_planted' && !is(/\bretak|\bthey (?:have |just |already )*plant|\bwe\b.*\bdefus/) && (spikeSide === 'we' || (is(/\bspike is (?:down|planted)\b/) && is(/\b(?:sit|hide|hold|stand|peek|wait)\b/)))) return answerTopic('we_planted', q);
  if (topic === 'they_push' && h.spots.length && is(/\b(?:am i|do i|are we|do we|should i|should we|i am|we) (?:going|go|enter|walk|take)\b/) && !is(/\bsafe|\bempt/)) return answerTopic('my_way', q);
  // "Where do they use their ult?", with the name of one of theirs.
  if (ult && ultBy !== mine?.agent && ['foe_ability', 'foe_does', 'they_ult', 'against_ability', 'my_ability', 'not_counted'].includes(topic)) {
    const x = moves.filter((y) => y.m.ability === ult), by = (d.lineup[o.team] ?? []).find((p) => mostly(p) === ultBy), ours = o.jobs.find((j) => j.agent === ultBy);
    if (by || x.length || ours) return say(x.length ? `Expect ${top(x)}.` : ours && !by ? `${ours.name} has ${nice(ult)}. The plan has nothing about it: agree it with ${ours.name}.`
      : `We do not count where ${d.players[by!] ?? 'they'} uses ${nice(ult)}. ${up(whatItDoes(ult) ? `It ${whatItDoes(ult)}.` : '')} Our idea: when you hear it, do not all stand in one place, and go after it ended.`);
  }
  if (other) return say(`This plan is for ${d.maps[o.map].name}. Choose ${other[1].name} at the top of the page, then ask me again.`);
  // "What is leelee doing on attack?" is about leelee, not about me.
  // "What is leelee doing while I do my job" is too: the first name in the question counts.
  if (h.mate && ['job_all', 'job_attack', 'job_defence'].includes(topic) && (!is(/\b(?:i|me|my)\b/) || is(/^ (?:so )?what (?:is|does|do|will) (?!i\b|my\b|me\b)\w+ (?:do|doing|job)\b/))) return answerTopic('mate_job', { ...q, h: { ...h, side: topic === 'job_attack' ? 'attack' : topic === 'job_defence' ? 'defend' : h.side } });
  // "What do they use at the start?" is about them, not about my start.
  if (topic === 'round_start' && is(/\b(?:they|their|them)\b/) && !is(/\b(?:i|we|my|our|me)\b/)) return answerTopic(is(/\babilit|\butil|\buse\b/) ? 'watch_for' : 'they_push', q);
  // "Who flashes A Long": the plan names somebody.
  if (topic !== 'who_helps_me' && !h.foe && is(/\bwho (?:will |should |can |has to |is going to )?(?:flash|smok|blind)\w*\b/) && o.covers?.some((l) => l.some((x) => h.place !== null && x.place === called(h.place)))) return answerTopic('who_helps_me', q);
  // Not my ability: say who has it.
  if (mine && !mineTool && h.things.length && (topic === 'tool_where' || topic === 'tool_choice')) return answerTopic('my_ability', q);
  if ((MORE as readonly string[]).includes(topic)) return say(answerMore(topic as More, { planted: planted(),
    d, map: o.map, mine, jobs: o.jobs, hits, only, is, tool: mineTool ?? h.things[0] ?? null, tools: h.things.filter((a) => h.named.includes(a) && ownAbilities(d, mine).includes(a)), sentinel: !!mine?.agent && isType(mine.agent, 'sentinel'), ult, moment, site: h.site, way: wayFor, come: o.foeWays?.come, called, from: (s) => comes(s)?.from ?? null, mates,
    openers: (o.people ?? []).filter((x) => x.kind === 'first' && (!theirSide || x.side === theirSide)).map((x) => `${usualTitle(d, x).replace(': ', ' ')}.`), money: o.money ?? null, spots: mineTool ? mySpots([mineTool]) || myCovers(mineTool) : '', twoSpots: h.spots,
    watches: o.jobs.find((j) => /watch our back|look back/.test(line(0, j))), odds: (us, them) => down(us, them, spikeSide).split('. ').filter((x) => / was won| won /.test(x)).join('. '),
    best: top(moves.filter((x) => x.side === 'defend')).split(', and ')[0].replace(/, \d+ of \d+ rounds$/, '')
  }));
  return meAnswers(topic, q, c) ?? planAnswers(topic, q, c) ?? themAnswers(topic, q, c) ?? roundAnswers(topic, q, c) ?? restAnswers(topic, q, c) ?? { kind: 'none' };
}
