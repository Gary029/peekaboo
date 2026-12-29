// Questions that the match plan answers by itself: who goes first, where to flash, when to go. Boo reads the plan for them before it guesses or gives odds.
import { abilityKind } from './ability-kinds.ts';
import type { Asked } from './boo-answers.ts';
import { ownAbilities } from './boo-words.ts';
import { Floor } from './bots.ts';
import { nice } from './cards.ts';
import type { MapData } from './data.ts';
import { SMOKES, splitDo, weAttack } from './match-plan.ts';
import { stays, type Orders } from './player-side.ts';
import { siteCell } from './round.ts';
import { siteIn } from './sites.ts';

export type PlanAsk = 'next' | 'first' | 'latest' | 'tool' | 'after_plant' | 'rush_place' | 'who_helps' | 'who_holds' | 'stacked' | 'who_stays' | 'who_back';
const DIED = /\b(?:die[sd]?|dead|down|out|killed|falls|gone|picked)\b/, FIRST = /\bfirst\b|\bentr(?:y|ies)\b|\bopens?\b|\bleads? (?:us )?in\b|\breplaces?\b|\btakes? over\b/;
/** "Three on B": enough of them to call a site full. */
const STACKED = /\b(?:three|four|five|[3-5])(?: of them| players?| people)?(?: (?:are|is|already|standing|sitting))* (?:on|at|in|near) (?:the )?([abc])\b/;
/** "3 at C", "2 on c now": only a number and a site. While they defend it says how full the site is. */
export const countAt = (t: string): { n: number; letter: string } | null => { const m = t.replace(/ [01][: ][0-5]\d(?: left)?(?= )/g, ' ').replace(/ \d{2,3} ?(?:seconds?|secs?|s)? (?:left|in)(?= )/g, ' ').replace(/ (?:the )?(?:rest|others?) .*$/, ' ').replace(/ ([abc]) (?!lot\b|few\b|bit\b)(?:site|long|main|short|lobby|link|garden|tower|window|ramp|ramps|stairs|rafters|screen|hall|art|tree|rubble|mound|bend|door|back|cubby) /, ' $1 ').replace(/ (?:\d+|one|a) ?(?:min\w*|sec\w*|s)(?: left)? $/, ' ').replace(/\s+/g, ' ').match(/^ (?:(?:there are|i see|we see|now|wait|no|ok) )*([1-5]|one|two|three|four|five)(?: of them| players?)?(?: (?:are|is))?(?: (?:on|at|in|near))? ([abc])(?: site)?(?: now| already)? $/); return m && { n: ({ one: 1, two: 2, three: 3, four: 4, five: 5 } as Record<string, number>)[m[1]] ?? +m[1], letter: m[2].toUpperCase() }; };
/** What the words ask, or null. The words are plain: small letters, no marks, a space at both ends. */
export function planAsk(t: string): PlanAsk | null {
  const is = (r: RegExp) => r.test(t), their = is(/\b(?:they|them|their|enem\w+)\b/);
  // "Who smokes A on call 1", "who has C on defence", "what if three are at B", "who stays at B": the plan names somebody.
  if (is(/\bwho (?:will |should |can |has to |is going to |is |does the )?(?:smok|flash|blind)\w*\b/) && !their && is(/\bcall\b|\b(?:smok|flash|blind)\w* (?:off )?(?:the |on |for |at )*[abc]\b/) && !is(/\bdefen|\bplant|\bretak|\bfor me\b/)) return 'who_helps';
  if (is(/\bwho (?:is |are |has |have |holds? |got |plays? |gets? )(?:holding |playing |on |at |in |the )*[abc]\b/) && !their && !is(/\bfirst\b|\battack/) && is(/\bdefen|\bdef\b|\bcall\b/)) return 'who_holds';
  if (is(/\bwho (?:will |should |has to )?(?:stays?|remains?|is left)\b/) && !their && !is(/\balive\b|\bplant|\bmost\b|\boften\b/)) return 'who_stays';
  if (is(/\bwho (?:will |should )?(?:looks?|watch(?:es)?|is watching|is looking|guards?|covers?) (?:our |the )?back\b/) && !their) return 'who_back';
  if (STACKED.test(t) && (is(/\bwhat (?:if|happens|do we|now)\b|\bif\b/) || is(/\b(?:should|do|can) we (?:go|hit|play|attack|take)\b/)) && !is(/\bdefen|\bplant|\bretak|\bon (?:pistol|eco)|\bthey (?:rush|come|push|hit|attack)/)) return 'stacked';
  if (is(/\bwho\b/) && is(DIED) && is(FIRST) && !their && !is(/\bretak/)) return 'next';
  if (is(/\bafter (?:the |our |we |a )?plant\w*|\bpost ?plant\b/) && is(/\bwhere\b/) && is(/\b(?:i|we|me)\b/) && !their) return 'after_plant';
  if (is(/\bwho\b/) && !their && !is(/\bfirst (?:call|site|half|round|smokes?|flash\w*)\b|\bretak|\btrad|\bdefen/) && is(/\b(?:goes?|gets?|is|are|comes?|walks?|runs?|does|do|will|should)\b.{0,16}\bfirst\b|\bfirst (?:in|one in|man in|player in)\b|\bentr(?:y|ies)\b|\bopens?\b/)) return 'first';
  if (!their && !is(/\bafter\b|\bwarm|\bult|\brotat|\bif\b/) && (is(/\b(?:latest|deadline|how late|last (?:moment|second|time) (?:to|we|for))\b/) || is(/\b(?:when|what time|by when|how long)\b.{0,14}\b(?:do|can|should|must|have|may) (?:we |i )?(?:have to |need to )?(?:go|hit|execute|exec|switch|move|wait)\b/) || is(/\b(?:when|what time|how long) (?:do|can|should|must|may) we (?:have to |need to )?(?:go|hit|execute|exec|switch|wait)\b/))) return 'latest';
  if (is(/\b(?:where|when|what)\b/) && is(/\bi\b/) && !their && is(/\bflash\w*\b|\bblind\b/) && !is(/\bplant|\bretak|\bdefen/)) return 'tool';
  return is(/\bthey (?:are |all |just |will )*(?:rush|push|run|come|hit|flood|walk|swarm)\w*\b/) && is(/\bi\b|\bwe\b|\bnow\b/) ? 'rush_place' : null;
}
const list = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');

/** The sites that a place in the middle leads to: the nearest on foot, and the next one when it is about as near. */
function behind(d: MapData, map: string, place: number): string[] {
  const g = d.maps[map], floor = new Floor(g), l = g.places.flatMap((p, i) => (p.kind === 'site' ? [{ n: p.name, far: floor.apart(siteCell(g, floor, place), siteCell(g, floor, i)) }] : [])).sort((a, b) => a.far - b.far);
  return l.filter((x) => x.far <= l[0].far + 3).map((x) => x.n).sort();
}

/** Who holds a site on our defence. */
function holders(o: Orders, site: string, mine: Orders['jobs'][number] | undefined): string {
  const l = o.jobs.filter((j) => j.post === site).map((j) => (j === mine ? 'you' : j.name));
  return `On defence, ${list(l) || 'nobody'} ${l.length === 1 && l[0] !== 'you' ? 'holds' : 'hold'} ${site}.${mine?.post && mine.post !== site ? ` You hold ${mine.post}.` : ''}`;
}

/** The answer out of the plan, or null when the plan has none: then Boo goes on as before. */
export function planFirst({ d, o, me, h }: Asked): string | null {
  // "What do they do later in the round?": the late habits that the plan lists, when there are any.
  if (/\b(?:later|late|mid ?round|middle of (?:the|a) round|after the start)\b/.test(h.t) && /\b(?:they|their|them)\b/.test(h.t)) { const l = (o.later ?? []).flatMap((x, i) => (x && (!h.call || h.call === i + 1) ? [`Call ${i + 1}: ${x}`] : []));
    return l.length ? [...new Set(l)].join(' ') : 'We counted no clear habit of theirs for later in a round here. Most of what we count happens in the first seconds.'; }
  // "What if they stack my site": my site is on defence, so this is not about our calls.
  if (/\bmy site\b/.test(h.t) && /\bthey\b/.test(h.t)) return null;
  const mine = o.jobs.find((j) => j.player === me), theyAttack = h.side ? h.side === 'defend' : o.board?.side === 'attack',
    // "Who watches Garage?": the one who stays there.
    watcher = h.spots.length === 1 && /\bwho (?:is |will |should )?(?:watch|cover|hold|look|guard|stay)\w*\b/.test(h.t) ? o.calls.flatMap((c, i) => o.jobs.flatMap((j) => { const at = stays(o, j.player, i); return at && at === d.maps[o.map].places[h.spots[0]].name && (!h.call || h.call === i + 1) ? [`Call ${i + 1}: ${j === mine ? 'you watch' : `${j.name} watches`} ${at}, while the others go.`] : []; })) : [];
  if (watcher.length) return watcher.join(' ');
  // "Who smokes?" and "3 at C" while they defend: short forms of the same questions.
  const seen = o.board?.side !== 'attack' ? countAt(h.t) : null, both = !o.board && seen ? ` On defence, ${seen.n >= 3 ? 'three at one site is the sign to help there' : 'that is no sign to move yet'}.` : '', going = o.calls.flatMap((c, i) => (weAttack(c.title) && c.title.trim() ? [{ n: i + 1, site: siteIn(splitDo(c.detail)[0]) }] : [])).filter((x) => x.site);
  if (seen && going.length) {
    const site = `${seen.letter} Site`, to = going.find((x) => x.site !== site), here = going.find((x) => x.site === site);
    if (seen.n >= 3 && to) return `${site} is full. Go to ${to.site}, that is call ${to.n}. Say it early, and go together.${both}`;
    if (seen.n < 3) return `${seen.n} at ${site} is not full. ${here ? `Go there together: that is call ${here.n}.` : `Stay with call ${going[0].n}, ${going[0].site}.`} Three or more would be full.${both}`;
  }
  const ask = planAsk(h.t) ?? (/^ (?:so |and )?who (?:is )?smok\w*(?: for us)? $/.test(h.t) ? 'who_helps' : mine && h.call && /\b(?:where|when)\b/.test(h.t) && h.things.some((a) => abilityKind(a) === 'flash' && ownAbilities(d, mine).includes(a)) ? 'tool' : null);
  if (!ask) return null;
  if (ask === 'who_stays' && h.site && !h.call && theyAttack) return holders(o, h.site, mine);
  const hits = o.calls.map((c, i) => ({ i, n: i + 1, we: splitDo(c.detail)[0], site: weAttack(c.title) && c.title.trim() ? siteIn(splitDo(c.detail)[0]) : null })).filter((x) => x.site),
    asked = h.call ? hits.filter((x) => x.n === h.call) : h.site ? hits.filter((x) => x.site === h.site) : [], lead = (i: number) => o.jobs.find((j) => j.first?.includes(i)),
    you = (j: { player: string; name: string }, verb: string) => (j === mine || j.player === me ? `you ${verb}` : `${j.name} ${verb}${/(?:o|ss|sh)$/.test(verb) ? 'es' : 's'}`), up = (s: string) => (s.startsWith('you') ? `Y${s.slice(1)}` : s),
    from = (i: number) => o.ways?.find((w) => w.call === i)?.names.at(-1), notThere = h.site && !asked.length ? `The plan does not go to ${h.site}.` : '';
  if (ask === 'who_helps') {
    if (notThere) return `${notThere} We go to ${list(hits.map((x) => x.site!))}.`;
    const smoke = /\bwho [a-z ]*?smok/.test(h.t), l = (asked.length ? asked : hits).map((x) => {
      const by = o.jobs.flatMap((j) => { const line = j.text.split('\n')[0], parts = line.split(/(?=Call \d)/), part = parts.find((y) => new RegExp(`\\bcall ${x.n}\\b`, 'i').test(y)) ?? '',
        cover = (o.covers?.[x.i] ?? []).find((c) => c.player === j.player && c.smoke === smoke), re = smoke ? /smoke .*?with ([A-Z][a-z ]+)\./ : /use ([A-Z][a-z ]+) at/, tool = part.match(re)?.[1] ?? (/the same at/.test(part) ? line.match(re)?.[1] : undefined);
        const flash = tool && (smoke || abilityKind(tool.toLowerCase().replaceAll(' ', '-')) === 'flash') ? tool : null;
        return cover ? [`${j === mine ? 'you' : j.name} with ${cover.ability} at ${cover.place}`] : flash ? [`${j === mine ? 'you' : j.name} with ${flash} at ${x.site}`] : []; });
      return by.length ? `Call ${x.n}: ${list(by)}.` : `Call ${x.n}: the plan names nobody for a ${smoke ? 'smoke' : 'flash'}. Agree it before the round.`; });
    return l.length ? l.join(' ') : null;
  }
  if (ask === 'who_holds') {
    if (!h.site || (h.call && hits.some((x) => x.n === h.call))) return null;
    return holders(o, h.site, mine);
  }
  if (ask === 'who_back') {
    const l = (asked.length ? asked : hits).flatMap((x) => o.jobs.flatMap((j) => { const part = j.text.split('\n')[0].split(/(?=Call \d)/).find((y) => new RegExp(`\\bcall ${x.n}\\b`, 'i').test(y)) ?? '';
      return /look back|watch our back/.test(part) ? [`Call ${x.n}: ${j === mine ? 'you go' : `${j.name} goes`} in last and ${j === mine ? 'look' : 'looks'} back.`] : []; }));
    return l.length ? l.join(' ') : `The plan names nobody to look back${h.call ? ` on call ${h.call}` : ''}. Our idea: the last one in does it. Say who before the round.`;
  }
  if (ask === 'who_stays') {
    const l = hits.flatMap((x) => o.jobs.flatMap((j) => { const at = stays(o, j.player, x.i), foe = x.we.match(/first\. (\S+) there\?/)?.[1]; return at && (!h.call || h.call === x.n) ? [`Call ${x.n}: ${j === mine ? 'you stay' : `${j.name} stays`} at ${at}${foe ? `, if ${foe} is there` : ''}, while the others go to ${x.site}.`] : []; }));
    return l.length ? l.join(' ') : `Nobody stays behind${h.call ? ` on call ${h.call}` : ''}: all five go in together.`;
  }
  if (ask === 'stacked') {
    const site = `${h.t.match(STACKED)![1].toUpperCase()} Site`, to = hits.find((x) => x.site !== site), at = hits.find((x) => x.site === site);
    if (!to) return `Three or more at ${site} means it is full.${at ? ` The plan has only call ${at.n} for our attack, and it goes there. Our idea: do not go in. Wait together and look at ${list(d.maps[o.map].places.filter((p) => p.kind === 'site' && p.name !== site).map((p) => p.name).sort())} first.` : ''}`;
    return `Three or more at ${site} means it is full. ${at || h.site ? `Go to ${to.site} instead, that is call ${to.n}.` : `Good for us: go to ${to.site}, that is call ${to.n}.`} Say it early, and go together.`;
  }
  if (ask === 'next') {
    const dead = h.mate ?? (/\b(?:i|me)\b/.test(h.t) ? mine : undefined);
    if (!dead) return null;
    const its = hits.filter((x) => lead(x.i) === dead && (!asked.length || asked.includes(x)));
    if (!its.length) return `${asked.length ? `Nothing changes for call ${asked[0].n}.` : `${up(you(dead, 'go'))} in first on none of these calls, so that stays.`} ${(asked.length ? asked : hits).flatMap((x) => { const l = lead(x.i); return l ? [`${up(you(l, 'go'))} in first on call ${x.n}.`] : []; }).join(' ')} Play closer together.`;
    return its.map((x) => {
      const trade = o.jobs.find((j) => j !== dead && j.text.split('\n')[0].includes(`Trade ${dead.name}.`)), free = o.jobs.filter((j) => j !== dead && !stays(o, j.player, x.i)),
        next = (trade && free.includes(trade) ? trade : null) ?? free.find((j) => o.calls.some((_, k) => lead(k) === j)) ?? free[0];
      return next ? `On call ${x.n} at ${x.site}, ${you(next, 'go')} in first then${next === trade ? `, because ${you(next, 'trade')} ${dead.name}` : ''}.` : '';
    }).join(' ') + ' The plan names no second one, so this is our idea: say it before the round.';
  }
  if (ask === 'first') {
    if (notThere) return `${notThere} We go to ${list(hits.map((x) => x.site!))}. ${hits.flatMap((x) => { const l = lead(x.i); return l ? [`${up(you(l, 'go'))} in first at ${x.site}.`] : []; }).join(' ')}`;
    const x = asked[0], l = x && lead(x.i);
    if (!l) return null;
    const helps = (o.covers?.[x.i] ?? []).filter((c) => !c.own), trade = o.jobs.find((j) => j !== l && j.text.split('\n')[0].includes(`Trade ${l.name}.`));
    return `${up(you(l, 'go'))} in first at ${x.site}${from(x.i) ? ` from ${from(x.i)}` : ''}, on call ${x.n}.${helps.length ? ` Before that: ${helps.map((c) => `${c.player === me ? 'your' : `${c.name}'s`} ${c.ability} at ${c.place}`).join(', then ')}.` : ''}${trade ? ` ${up(you(trade, 'trade'))} ${l === mine ? 'you' : l.name}.` : ''}`;
  }
  if (ask === 'latest') {
    // "When do we switch to call 2" wants the reason to switch too: Boo has that answer.
    if (/\bswitch|\bmove\b/.test(h.t) && !/\blatest\b/.test(h.t)) return null;
    const l = (asked.length ? asked : hits).flatMap((x) => { const m = x.we.match(/(Go|Switch) with (\d+) seconds left/); return m ? [`Call ${x.n}: ${m[1] === 'Go' ? 'go' : 'switch'} to ${x.site} with ${m[2]} seconds left on the clock at the latest.`] : []; });
    const why = asked.length === 1 ? asked[0].we.match(/Go to [A-C] Site when ([A-C] Site) is full, or after they stop us there twice\./)?.[1] : undefined, l0 = asked[0] && lead(asked[0].i);
    if (asked.length === 1) return `${why ? `Call ${asked[0].n} is the switch: go when ${why} is full, or after they stop us there twice. ` : ''}${l.length ? why ? l.join(' ').replace(/^Call \d: switch to [A-C] Site w/, 'W').replace(' at the latest', ' at the latest, go anyway') : l.join(' ') : `The plan gives no time for call ${asked[0].n}, so agree one before the round.`}${l0 ? ` ${up(you(l0, 'go'))} in first.` : ''}`;
    return l.length ? l.join(' ') : null;
  }
  if (ask === 'tool') {
    if (!mine) return 'Which player are you? Choose your name on My page, then ask again.';
    const flash = ownAbilities(d, mine).filter((a) => abilityKind(a) === 'flash' && !SMOKES.has(a)), names = flash.map((a) => nice(a)), others = o.jobs.filter((j) => j !== mine && ownAbilities(d, j).some((a) => abilityKind(a) === 'flash')).map((j) => j.name);
    if (!flash.length) return `You have no flash on ${nice(mine.agent ?? 'this agent')}.${others.length ? ` ${list(others)} can blind them.` : ''}`;
    if (notThere) return `${notThere} We go to ${list(hits.map((x) => x.site!))}.`;
    const l = (asked.length ? asked : hits).map((x) => { const c = (o.covers?.[x.i] ?? []).find((y) => y.player === me && names.includes(y.ability)), job = mine.text.split('\n')[0].split(/(?=Call \d)/).find((y) => new RegExp(`\\bcall ${x.n}\\b`, 'i').test(y)) ?? '', used = names.find((n) => job.includes(n)), f = lead(x.i);
      return c ? `Call ${x.n}: use ${c.ability} at ${c.place}${c.own || f === mine ? ', then go in' : `, just before ${c.entry} goes in`}.` : used ? `Call ${x.n}: use ${used} at ${x.site}${f && f !== mine ? `, just before ${f.name} goes in` : ', just before you go in'}.`
        : `Call ${x.n}: the plan names no flash for you. Our idea: ${names[0]}${from(x.i) ? ` from ${from(x.i)}` : ''} into ${x.site}, just before ${f === mine ? 'you go' : `${f?.name ?? 'the first one'} goes`} in.`; });
    return l.length ? l.join(' ') : null;
  }
  if (ask === 'after_plant') {
    const x = asked[0] ?? (h.site ? undefined : hits[0]);
    if (!x || !mine) return null;
    const post = stays(o, me, x.i), who = o.jobs.find((j) => stays(o, j.player, x.i)), tool = ownAbilities(d, mine).find((a) => mine.text.split('\n')[0].includes(nice(a))), l = lead(x.i), way = from(x.i);
    return `The plan names no spot for after the plant, so this is our idea for call ${x.n} at ${x.site}. ${post ? `You stay at ${post} and say who comes back that way.` : `${way ? `We came in from ${way}: ` : ''}${l === mine ? 'you are deepest in, so take a corner on the site where you see the spike' : `${way ? 'keep that way' : 'stay near the way in'} and see the spike from there, while ${l?.name ?? 'the first one'} holds a corner on the site`}.${who ? ` ${who.name} is at ${stays(o, who.player, x.i)} and tells you who comes back.` : ''}`}${tool ? ` Keep ${nice(tool)} for the defuse if you still have it.` : ''} Agree the exact spots with your coach.`;
  }
  // "They rush Garage": the site behind that place counts, not only the one I hold.
  if (h.letter || h.spots.length !== 1 || !mine?.post) return null;
  const g = d.maps[o.map], place = g.places[h.spots[0]].name, near = behind(d, o.map, h.spots[0]), holds = (s: string) => o.jobs.filter((j) => j.post === s).map((j) => (j === mine ? 'you' : j.name)),
    trap = ownAbilities(d, mine).find((a) => mine.text.split('\n')[1]?.includes(nice(a))), with_ = holds(mine.post).filter((n) => n !== 'you'), others = near.filter((s) => s !== mine.post);
  if (!near.length) return null;
  const who = (s: string) => `${list(holds(s)) || 'Nobody'} ${holds(s).length > 1 ? 'hold' : 'holds'} ${s}`;
  return `${place} leads to ${list(near)}. ` + (near.includes(mine.post) ? `You hold ${mine.post}${with_.length ? ` with ${list(with_)}` : ' alone'}. Do not meet them in ${place}. Fall back onto the site${trap ? `, use ${nice(trap)}` : ''}, and say how many you see and which way they turn.${others.length ? ` ${others.map(who).join(', ')}.` : ''}`
    : `${near.map(who).join(', ')}. Stay at ${mine.post} until somebody counts three or more, or sees the spike. Then go and meet the others at that site, and go in together.`);
}
