// Reads the short facts of a round out of what somebody types in a hurry: how many, where, which ability, who died, the spike.
// It works on one part of the sentence at a time and finds the things first (a number, a place, an ability), then what they mean together.
// A part it does not know stays as it is for the older rules in listen.ts, so nothing is guessed.
import { CLOUD9_GC, type MapData } from './data.ts';
import { lettersFor, putAt, type Now } from './live-logic.ts';

const WORD: Record<string, number> = { a: 1, an: 1, one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, four: 4, for: 4, five: 5, her: 1, him: 1, them: 1 };
const num = (s: string) => WORD[s] ?? Number(s);
/** A number in a place where only a number fits, so "for" and "won" from a microphone count too. */
const N = '([1-5]|one|two|three|four|five|for|won)';
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], UNITS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** Words that carry nothing: they are taken out before a part is read. */
const FILL = /\b(?:ok|okay|wait|uh+|um+|hmm+|omg|lol|tho|though|alredy|already|rn|guys|i think|i guess|like|just|maybe|about|heaps|actually|there is|theres|there are|lets go+|nice|yeah|yep|pls|please|again|so|oh|ah|and|n|then|also|plus|still)\b/g;
/** What players call an ability when they do not say its name. */
const THING = 'smokes?|flash(?:es|ed)?|walls?|moll(?:y|ies)|nades?|trips?|trip ?wires?|cams?|cameras?|darts?|recon|drones?|dogs?|tp|teleport|knife|stars?|turrets?|alarm ?bots?|bots?|utils?|utility|abilit(?:y|ies)|things?|dash(?:ed|es)?|stuns?|cages?|orbs?|ults?|blinds?|satchels?|rockets?|ruse|eye|flashed|smoked|walled';
/** Agents by the names players use. */
const AGENT = 'jett|raze|neon|phoenix|yoru|omen|viper|astra|brim|brimstone|clove|killjoy|kj|cypher|vyse|chamber|sova|fade|skye|breach|gekko|kay ?o|kayo|reyna|iso|sage|harbor|deadlock|tejo|waylay';

type Place = { words: string; letter: string | null; name: string };
/** Every way to say a place of this map, the longest first. A place between the sites has no letter. */
function placesOf(d: MapData, map: string): Place[] {
  const letters = lettersFor(d, map), all = d.maps[map].places.filter((p) => p.kind !== 'spawn'), out: Place[] = [];
  const sound: Record<string, string[]> = { b: ['b', 'be', 'bee'], c: ['c', 'see', 'sea'], a: ['a'] };
  for (const p of all) {
    const plain = p.name.toLowerCase().replace(/[()]/g, '').replace(/\s+/g, ' ').trim(), short = p.name.toLowerCase().replace(/ *\(.*/, '').trim(), extra = p.name.match(/\((.+)\)/)?.[1].toLowerCase(),
      letter = /^[abc] /.test(short) && letters.includes(short[0].toUpperCase()) ? short[0].toUpperCase() : null;
    for (const w of new Set([plain, short, ...(extra ? [extra] : [])])) {
      // "See long" and "be main" are what a microphone writes for C Long and B Main.
      const first = w.split(' ')[0];
      for (const s of /^[abc]$/.test(first) && w.includes(' ') ? sound[first] : [first]) out.push({ words: [s, ...w.split(' ').slice(1)].join(' '), letter, name: p.name });
    }
    // The last word alone, when only one place has it: "garage", "rubble", "art".
    const tail = short.split(' ').at(-1)!;
    if (tail !== short && tail.length > 2 && !['site', 'main', 'long', 'short', 'lobby', 'link', 'back', 'top', 'bottom', 'window', 'doors'].includes(tail) && all.filter((x) => x.name.toLowerCase().replace(/ *\(.*/, '').split(' ').at(-1) === tail).length === 1)
      out.push({ words: tail, letter, name: p.name });
  }
  // A place that this map's list does not have still says its site: "B main" is near B.
  for (const l of letters) for (const s of sound[l.toLowerCase()]) {
    for (const w of ['main', 'long', 'short', 'lobby', 'link', 'site', 'side', 'heaven', 'hell', 'back', 'ramp', 'ramps', 'stairs', 'tower', 'door', 'doors', 'window', 'garden', 'elbow', 'screens', 'screen', 'rafters', 'alley', 'cubby', 'default', 'plant'])
      if (!out.some((p) => p.words === `${s} ${w}`)) out.push({ words: `${s} ${w}`, letter: l, name: `${l} ${w[0].toUpperCase()}${w.slice(1)}` });
    out.push({ words: s, letter: l, name: `${l} Site` });
  }
  return out.sort((x, y) => y.words.length - x.words.length);
}

export type Read = { /** A question stood beside the facts. */ asks: boolean; /** Clock readings, in the words of the older rules. They are read first. */ times: string[]; /** What changed, as functions on the state: they run after the older rules. */ facts: ((now: Now) => { now: Now; heard: string[] })[]; /** The parts for the older rules. */ rest: string };

/** Splits the sentence, reads the parts it knows, and gives back the others. */
export function readFacts(d: MapData, map: string, said: string, before: Now): Read {
  let text = said.toLowerCase().replace(/\bkay\/o\b/g, 'kayo');
  // "Fifty five" and "eighty" as digits, so a clock can be read.
  text = text.replace(new RegExp(`\\b(${TENS.join('|')})(?:[ -](${UNITS.join('|')}))?\\b`, 'g'), (_, t, u) => String(20 + 10 * TENS.indexOf(t) + (u ? UNITS.indexOf(u) + 1 : 0)));
  // Who attacks, in the words of the older rules. Also beside "new round", which those rules read themselves.
  const theyDefend = /\b(?:they def|they (?:are|r) def|def(?:en[cs]e)? side for them|they(?: are)? on defen[cs]e|theyre on defen[cs]e|we (?:are )?atk|were attacking|we attack(?:ing)?|we are attacking|were on attack|we(?: are)? on attack)\b/, theyAttack = /\b(?:they atk|they (?:are|r) atk|atk side for them|attack side for them|they(?: are)? on attack|theyre on attack|we (?:are )?def\b|were defending|we defend(?:ing)?|we are defending|were on defen[cs]e|we(?: are)? on defen[cs]e)\b/;
  if (/\b(?:new|next) round\b|\breset\b|\bstart over\b|\b(?:switch|swap|change) sides?\b/.test(text)) return { times: [], facts: [], asks: false, rest: theyDefend.test(text.replace(/[’']/g, '')) ? 'new round ; they defend' : theyAttack.test(text.replace(/[’']/g, '')) ? 'new round ; they attack' : said };
  // "4v5" says who is alive, so single deaths in the same sentence are already in it.
  const versus = /\b[1-5] ?(?:v|vs|versus) ?[1-5]\b/.test(text);
  const places = placesOf(d, map), L = `(${places.map((p) => p.words).join('|')})`, at = (w: string) => places.find((p) => p.words === w)!,
    ours = (d.lineup[CLOUD9_GC] ?? []).map((p) => (d.players[p] ?? p).toLowerCase()), OUR = `(?:${ours.join('|') || 'x-none'})`,
    abil = `(?:${[...new Set(d.abilities.map((r) => r[5].replace(/-/g, ' ')))].sort((x, y) => y.length - x.length).join('|')}|${THING})`;
  const facts: Read['facts'] = [], rest: string[] = [], times: string[] = [], questions: string[] = [], named: Record<string, Set<string>> = {};
  let side = before.side, plantedNow = false;
  let last: string | null = Object.entries(before.stand).sort((x, y) => y[1] - x[1])[0]?.[0] ?? null, waiting: { part: string; letter: string | null; name: string } | null = null, planting: string | null = null;
  const letGo = () => { if (waiting) rest.push(waiting.part); waiting = null; };
  const count = (p: { letter: string | null; name: string }, n: number, more = false) => { if (p.letter) { last = p.letter;
      // Two places of one site in one sentence are added: "2 A Long, 1 Sewer". The site alone is the total.
      const before2 = named[p.letter] ??= new Set(), whole = /^[A-C] (?:Site|Side)$/.test(p.name);
      if (!whole && before2.size && !before2.has(p.name) && ![...before2].some((x) => /^[A-C] (?:Site|Side)$/.test(x))) more = true;
      before2.add(p.name); }
    facts.push((now) => { if (now.side !== 'attack') return { now, heard: [] };
      if (!p.letter) return { now, heard: [`${p.name} is not near one site, so I do not count it`] };
      const next = putAt(now, p.letter, more ? (now.stand[p.letter] ?? 0) + n : n);
      return { now: next, heard: [next.stand[p.letter] ? `${next.stand[p.letter]} of them near ${p.letter}` : `Nobody near ${p.letter}`] }; }); };
  const ability = (p: { letter: string | null; name: string }, n: number) => { if (p.letter) last = p.letter;
    facts.push((now) => { if (now.side !== 'attack') return { now, heard: [] };
      if (!p.letter) return { now, heard: [`${p.name} is not near one site, so I do not count it`] };
      const near = { ...now.near, [p.letter]: Math.min(9, (now.near[p.letter] ?? 0) + n) };
      return { now: { ...now, near, seen: [...now.seen, { letter: p.letter, t: now.t, n, sure: true }] }, heard: [`${near[p.letter]} ${near[p.letter] === 1 ? 'ability' : 'abilities'} near ${p.letter}`] }; }); };
  const alive = (who: 'us' | 'them', change: (n: number) => number) => facts.push((now) => { const next = { ...now, [who]: Math.max(1, Math.min(5, change(now[who]))) };
    return { now: next, heard: [`${next.us} of us, ${next.them} of them`] }; });
  const moved = (from: string | null, to: { letter: string | null; name: string }) => { if (!to.letter) return false; const l = to.letter;
    facts.push((now) => { const old = from ?? Object.entries(now.stand).filter(([k, v]) => k !== l && v > 0).sort((x, y) => y[1] - x[1])[0]?.[0];
      if (!old || !now.stand[old]) return { now, heard: [] };
      const stand = { ...now.stand, [l]: now.stand[old] }; delete stand[old];
      return { now: { ...now, stand }, heard: [`${stand[l]} of them near ${l}, not ${old}`] }; });
    last = l; return true; };

  // "Not B, A" is one thought, so it is read before the sentence is cut into parts.
  const fix = text.match(new RegExp(`^(?:(?:wait|no|nah|sorry|oops)[ ,]+)*not ${L}[ ,]+(?:its |it is |i mean )?${L}\\b(?! (?:lot|few|bit))`)) ?? text.match(new RegExp(`^(?:(?:wait|no|nah|sorry|oops)[ ,]+)*(?:no )?i mean ${L}(?: not ${L})?\\b`));
  if (fix && before.side === 'attack') { const not = fix[0].includes('i mean') ? fix[2] : fix[1], to = fix[0].includes('i mean') ? fix[1] : fix[2];
    if (moved(not ? at(not).letter : null, at(to))) text = text.slice(fix[0].length); }

  for (const whole of text.split(/[,.;!?]+|\.\.+| - /)) {
    let part = ` ${whole.replace(/[’']re\b/g, ' are').replace(/[’']m\b/g, ' am').replace(/n[’']t\b/g, ' not').replace(/[’']s\b/g, '').replace(/[’']/g, '').replace(/([a-z]):/g, '$1 ').replace(/[^a-z0-9: ]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
    if (!part.trim()) continue;
    // A question is never a report.
    if (/^ (?:who|what|whats|where|wheres|when|why|how|which|do|does|did|can|could|should|is it|are they|will)\b/.test(part)) { letGo(); questions.push(whole); continue; }
    // "Sage, no wait, Skye flash A lobby": what comes after the correction counts.
    part = part.replace(/^.*\b(?:no wait|wait no|scratch that|i mean|i meant|sry|sorry|correction)\b(?= \S)/, (cut) => { if (/\bplant(?:ed|ing)?\b|\bspike (?:is )?down\b/.test(cut)) plantedNow = true; return ' '; });
    // The clock comes out first and goes to the older rules in their own words.
    part = part.replace(/\b([01]):([0-5]\d)(?: left| on the clock)?\b/g, (_, m, s) => { times.push(`${+m * 60 + +s} seconds left`); return ' '; })
      // A small number without "seconds" is players, not time: "1 left".
      .replace(/\b(?:(\d{1,3}) ?(?:seconds?|secs?|s)|(\d{2,3}|[6-9])) (?:left|to go|on the clock|remaining)\b/g, (_, s, bare) => { times.push(`${s ?? bare} seconds left`); return ' '; })
      .replace(/\b(\d{1,3}) ?(?:seconds?|secs?|s) in\b/g, (_, s) => { times.push(`${s} seconds in`); return ' '; });
    const p = part.replace(FILL, ' ').replace(/\s+/g, ' ').trim(), raw = part.trim();
    if (!p) continue;
    let m: RegExpMatchArray | null;
    const is = (r: string) => (m = p.match(new RegExp(`^${r}$`)));
    const own = /\b(?:our|my|we|us|i)\b/.test(p), no = /\b(?:no|not|never|without|nothing|didnt|isnt|nobody|none)\b/.test(p);
    // Their side, in the words of the older rules.
    if (theyDefend.test(p) && !/\d/.test(p)) { letGo(); side = 'defend'; rest.push('they defend'); continue; }
    if (theyAttack.test(p) && !/\d/.test(p)) { letGo(); side = 'attack'; rest.push('they attack'); continue; }
    if (is('(?:they are|theyre|they re|they) (?:on |playing )?(defen[cs]e|defending|defend|attack|attacking)')) { letGo(); side = /^def/.test(m![1]) ? 'defend' : 'attack'; rest.push(side === 'defend' ? 'they defend' : 'they attack'); continue; }
    // "Were attacking now" is "we're attacking" without its mark, and a team that holds is the one that defends.
    if (is('were (?:on )?(attack|attacking|defen[cs]e|defending)(?: now)?')) { letGo(); side = /^att/.test(m![1]) ? 'defend' : 'attack'; rest.push(side === 'defend' ? 'they defend' : 'they attack'); continue; }
    if (is('(?:they are|theyre|they) (?:holding|hold|set up|setting up|anchoring)')) { letGo(); side = 'defend'; rest.push('they defend'); continue; }
    if (/^(?:we are|we re|we) (?:on )?(?:attack|defen)/.test(p)) side = /attack/.test(p) ? 'defend' : 'attack';
    // Who is alive.
    if (versus && /\b(?:lost|got|killed|dead|died|down|gone|traded)\b/.test(p)) { letGo(); rest.push(raw); continue; }
    // "We lost one, yunie is dead" is one death, told twice: the name counts.
    if (/^(?:we )?lost (?:1|one|a|an)(?: \w+)?$/.test(p) && new RegExp(`\\b${OUR} (?:is |got |just )?(?:dead|down|died|killed|gone)\\b`).test(text)) { letGo(); continue; }
    if (is(`${N} for ${N}`)) { letGo(); const [a, b] = [num(m![1]), num(m![2])]; alive('us', () => a); alive('them', () => b); continue; }
    if (is(`(?:we |i |${OUR} )?(?:got|killed|picked|traded) (?:their |there |the )?((?:${AGENT})(?: (?:${AGENT}))*)( another(?: one)?| one more)?`)) { letGo(); const n = m![1].replace(/kay o/g, 'kayo').split(' ').length + (m![2] ? 1 : 0); alive('them', (x) => x - n); continue; }
    if (is(`${N} of (?:theirs|them|em|their guys) (?:are |is )?(?:down|dead|gone)`)) { letGo(); const n = num(m![1]); alive('them', (x) => x - n); continue; }
    if (is(`${OUR} got (?:first blood|a kill|the kill|a pick|the pick|the first)`)) { letGo(); alive('them', (x) => x - 1); continue; }
    if (is(`(?:we )?lost (${OUR}(?: ${OUR})+)`)) { letGo(); const n = m![1].split(' ').length; alive('us', (x) => x - n); continue; }
    if (is(`(${OUR}(?: ${OUR})*) (?:both |all )?(?:is |are |got )?(?:gone|dead|down|died|killed|out)`)) { letGo(); const n = m![1].split(' ').length; alive('us', (x) => x - n); continue; }
    if (is(`(?:we )?(?:lost) ${N.replace(')', '|a|an)')}(?: (?:entry|player|players|guy|guys|man|more|there|here|early))?`)) { letGo(); const n = num(m![1]); alive('us', (x) => x - n); continue; }
    if (is(`(?:we |i |${OUR} )?(?:got|killed|picked|traded) ${N.replace(')', '|a|an|to|too|her|him|them)')}(?: (?:back|more|kills?|picks?|there|here|of them|of em))?(?: (?:at|on|in|near) ${L})?`)) { letGo(); const n = num(m![1]); alive('them', (x) => x - n); continue; }
    if (is(`(?:they are|theyre|they re|they) down to ${N}`)) { letGo(); const n = num(m![1]); alive('them', () => n); continue; }
    if (is(`(?:we are|were|we re|we) down to ${N}`)) { letGo(); const n = num(m![1]); alive('us', () => n); continue; }
    if (is('(?:i am|im|i m|me) (?:dead|down)|i died')) { letGo(); alive('us', (x) => x - 1); continue; }
    // The spike.
    if (is(`planting (?:at |on )?${L}`)) { letGo(); planting = at(m![1]).letter; continue; }
    // "Spike B" alone is the plant. "The spike is at B" is where it was seen, and stays for the older rules.
    if (is(`(?:the )?(?:spike|bomb) ${L}`) && at(m![1]).letter) { letGo(); const l = at(m![1]).letter!; facts.push((now) => ({ now: { ...now, plant: l }, heard: [`Spike down at ${l}`] })); continue; }
    // The spike is down already, and now its site is put right: "sorry, spike is at A", "the spike is at C, not A".
    if (before.plant && is(`(?:no )?(?:the )?(?:spike|bomb|plant)(?: is| was| down)?(?: at| on)? ${L}(?: not ${L})?`) && at(m![1]).letter) { letGo(); const l = at(m![1]).letter!; facts.push((now) => ({ now: { ...now, plant: l }, heard: [`Spike down at ${l}`] })); continue; }
    if (planting && is('planted')) { letGo(); const l = planting; facts.push((now) => ({ now: { ...now, plant: l }, heard: [`Spike down at ${l}`] })); continue; }
    if (before.plant === '?' && is(`(?:its |it is )?(?:the )?(?:spike )?(?:is )?(?:at |on )?${L}`) && at(m![1]).letter) { letGo(); const l = at(m![1]).letter!; facts.push((now) => (now.plant === '?' ? { now: { ...now, plant: l }, heard: [`Spike down at ${l}`] } : { now, heard: [] })); continue; }
    // A number that puts the last one right: "it is 3, not 4".
    if (is(`(?:no )?(?:its |it is |that was |make (?:it|that) )?${N} not ${N} (?:at|on|in) ${L}`)) { waiting = null; count(at(m![3]), num(m![1])); continue; }
    if (is(`(?:no )?(?:its |it is |that was |make (?:it|that) )?${N}(?: (?:at |on |in )?${L})? not ${N}`)) { const p2 = m![2] ? at(m![2]) : waiting ?? (last ? { letter: last, name: last } : null);
      if (p2) { waiting = null; count(p2, num(m![1])); continue; } }
    // Nobody there.
    if (side === 'attack' && (is(`(?:nobody|no one|noone|none|nothing|empty|clear)(?: (?:at|on|in))? ${L}`) || is(`${L} (?:is |looks )?(?:empty|clear|open)`))) { letGo(); count(at(m![1]), 0); continue; }
    if (own || no || side !== 'attack') { letGo(); rest.push(raw); continue; }
    // Everybody at one place.
    if (is(`(?:they )?(?:are )?(?:all|everyone|everybody|rest|the rest)(?: of (?:them|em))? (?:at |on |in |going |went |go |rotated |rotating |moved |to )*${L}`)) { letGo(); const p2 = at(m![1]); if (p2.letter) { const l = p2.letter; last = l;
      facts.push((now) => { if (now.side !== 'attack') return { now, heard: [] }; const stand = Object.fromEntries(Object.keys(now.stand).map((k) => [k, 0])); stand[l] = now.them;
        return { now: { ...now, stand, stoodAt: now.t }, heard: [`${now.them} of them near ${l}`] }; }); continue; } }
    if ((is(`all ${N}`) || is(`${N} of (?:them|em)`)) && (waiting ?? last)) { const p2 = waiting ?? { letter: last, name: last! }; waiting = null; count(p2, num(m![1])); continue; }
    // How many, and where. The place can come first, and one part can hold two places: "2 A Long 1 Sewer".
    { const one = `${N}(?: of them| players?| guys?)?(?: (?:at|on|in|near))? ${L}`, all = [...p.matchAll(new RegExp(one, 'g'))];
      if (all.length > 1 && new RegExp(`^(?:${one} ?)+$`).test(p)) { letGo(); for (const x of all) count(at(x[2]), num(x[1])); continue; }
      const thing = `(?:(?:${AGENT}) )?(?:${abil})(?: (?:at|on|in|near|from))? ${L}`, things = [...p.matchAll(new RegExp(thing, 'g'))];
      if (things.length > 1 && new RegExp(`^(?:${thing} ?)+$`).test(p)) { letGo(); for (const x of things) ability(at(x[1]), 1); continue; } }
    if (is(`${N}(?: of them| players?| guys?| people| ppl| enem(?:y|ies))?( more)?(?: (?:at|on|in|near|by|seen|showing|going|coming|pushing|hitting))? ${L}`)) { letGo(); count(at(m![3]), num(m![1]), !!m![2]); continue; }
    if (is(`${L}(?: (?:has|have|got|is|are|with))? ${N}(?: of them| players?| guys?| people| ppl| enem(?:y|ies))?`)) { letGo(); count(at(m![1]), num(m![2])); continue; }
    if (is(N) && waiting) { const p2 = waiting; waiting = null; count(p2, num(m![1])); continue; }
    // An ability, with the agent or without, before the place or after it.
    if (is(`(?:their |the |enemy )?(?:(?:${AGENT}) )?(?:${abil}|(?<=(?:${AGENT}) )[a-z]+)(?: (?:at|on|in|near|from|up|out))? ${L}(?: too)?(?: x ?([2-5]))?`)) { letGo(); ability(at(m![1]), m![2] ? +m![2] : 1); continue; }
    if (is(`${L} (?:${abil})(?: too)?(?: x ?([2-5]))?`) && m![1] !== 'a') { letGo(); ability(at(m![1]), m![2] ? +m![2] : 1); continue; }
    if (is(`(?:their |the |enemy )?(?:(?:${AGENT}) )?(?:${abil}) (?:there|here)(?: too)?`) && last) { letGo(); ability({ letter: last, name: last }, 1); continue; }
    // A place alone waits for its number: "B lobby, heaps... 4".
    // "Planted B... sorry, I meant C": a place alone right after the plant puts the plant right.
    if (is(L) && plantedNow && at(m![1]).letter) { letGo(); const l = at(m![1]).letter!; facts.push((now) => ({ now: { ...now, plant: l }, heard: [`Spike down at ${l}`] })); continue; }
    if (is(L)) { letGo(); const p2 = at(m![1]); waiting = { part: raw, ...p2 }; continue; }
    if (/\bplant(?:ed|ing)?\b|\bspike (?:is )?down\b/.test(p)) plantedNow = true;
    letGo(); rest.push(raw);
  }
  letGo();
  // A question beside facts asks for an answer and is no report itself. Alone, the older rules read it.
  const alone = !facts.length && !times.length && !rest.length;
  return { times, facts, asks: questions.length > 0, rest: [...rest, ...(alone ? questions : [])].join(' ; ') };
}
