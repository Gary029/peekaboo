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

export type Asked = { d: MapData; live: LiveData; o: Orders; spike: SpikeData | null; me: string; h: Heard };
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? ''), up = (s: string) => s && s[0].toUpperCase() + s.slice(1),
  low = (s: string) => s && s[0].toLowerCase() + s.slice(1), pct = (n: number, all: number) => `${Math.round(100 * n / Math.max(1, all))}%`,
  holds = (l: string[]) => (l.length > 1 ? 'hold' : 'holds'), sentences = (s: string) => s.split(/(?<=[.!?])\s+/).filter(Boolean);
/** The start of a job line, "On attack, lead call 1 (Turret): ", is for the page. Spoken answers leave it out. */
const HEAD = /^On \w+, (?:no call yet|(?:lead )?call \d(?: \([^)]*\))?): |^Call \d(?:, you lead)?: /;
export const ASK_NAME = 'Which player are you? Choose your name on My page, then ask again.', SEEN = 'I see only past rounds and our match plan, not the live game.';

/** "Who is their best player", and "should I buy an Operator". */
export const BEST = /\b(?:best|top|strongest|scariest|dangerous|star)\b.{0,12}\b(?:players?|one|guy|fragger|duelist|person)\b|\bwho (?:is|are) (?:the |their )?(?:most )?(?:carry\w*|star|mvp|best|strongest|dangerous|scariest)\b|\bwho (?:do|should|must) (?:i|we) (?:have to |need to )?(?:watch out for|look out for|worry about|fear)\b/,
  BUY_OP = /\b(?:should|can|could|may|do|shall) (?:i|we|me) (?:buy |get |use |take |play |have |go |pick up |save )?(?:an? |the |our )?op\b/;

export function answerTopic(topic: Topic, q: Asked): Ask {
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
  // A coach who asks what to practise means the team.
  if (!mine && topic === 'my_practice') return answerTopic('check_call', q);
  if (topic === 'call_n' && is(/\bwhen\b/) && is(/\b(?:drop|switch|leave|give up|stop trying)\b/)) return answerTopic('call_failed', q);
  if (topic === 'one_thing' && is(/\bsmokes?\b/) && is(/\b(?:spot|place|where)\b/)) return answerTopic('my_smoke', q);
  // "My part in the second call", "what do I do in the second attack": about that call.
  if (h.call && ['one_thing', 'plan_short', 'job_all', 'job_attack'].includes(topic)) return answerTopic('call_n', q);
  // "Do we wait for the wall on call 2?": the sentence of that call that says it.
  const waits = is(/\bwait/) && thing ? (h.call ? calls.filter((x) => x.n === h.call) : calls.filter((x) => x.attack)).flatMap((x) => x.c.detail.match(/(?:Do not wait for|Wait out) [^.]+\.|[A-Z][^.]* usually stands alone\. [^.]+\./g)?.filter((s) => s.includes(nice(thing))) ?? [])[0] : undefined;
  if (waits) return say(waits);
  if (topic === 'who_trades_me' && is(/\b(?:am|do|should|will) i trad\w*|\bi am trading\b/)) return answerTopic('who_do_i_trade', q);
  if (topic === 'who_do_i_trade' && is(/\bwho (?:will |should |can |is going to )?(?:trad|cover)\w* me\b/)) return answerTopic('who_trades_me', q);
  if (o.star && ['their_opener', 'not_counted', 'their_type'].includes(topic) && is(BEST) && !is(/\bopen\w*|\bfirst (?:kill|blood|fight|duel)|\bentr/)) return say(o.star);
  const mineTool = ownTool();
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
  const spy = (a: string) => (mine!.tell.includes(nice(a)) ? ' They can read that, so change it sometimes.' : '');

  // Another map by name: this plan is not about it.
  const other = Object.entries(d.maps).find(([m, x]) => m !== o.map && x.name !== d.maps[o.map].name && is(new RegExp(`${x.name === 'Split' ? '(?:\\bon |\\bfor |^ )' : '\\b'}${x.name.toLowerCase()}\\b`)));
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
  switch (topic as Exclude<Topic, More>) {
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
