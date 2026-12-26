// Turns what a coach says into the state of the round. Simple rules in this browser: nothing is guessed, and the page shows what was understood.
import type { MapData } from './data.ts';
import { fresh, lettersFor, putAt, type Now } from './live-logic.ts';
import { STAND_FOR } from './site-model.ts';

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
  TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** Spoken words that sound like the letters of the sites. */
const SOUND: Record<string, string> = { a: 'a|ay|eh', b: 'b|be|bee', c: 'c|see|sea' };
const THINGS = 'abilit(?:y|ies)|util(?:ity|ities)?|smokes?|flash(?:es)?|walls?|traps?|drones?|darts?|mollys?|mollies|turrets?|alarm ?bots?|recons?|stuns?|cameras?|cages?|haunts?|prowlers?|screens?|clouds?|grenades?|nades?';
/** A round lasts 100 seconds before the plant. */
const LENGTH = 100;
const plain = (s: string) => {
  let t = ` ${s.toLowerCase().replace(/[’']re\b/g, ' are').replace(/[’']s\b/g, '').replace(
    /[.,!?;]/g,
    ' '
  ).replace(/-/g, ' ')} `;
  t = t.replace(
    new RegExp(`\\b(${TENS.join('|')})(?: (${NUMBERS.slice(1, 10).join('|')}))?\\b`, 'g'),
    (_, x, y) => String(20 + 10 * TENS.indexOf(x) + (y ? NUMBERS.indexOf(y) : 0))
  );
  return t.replace(new RegExp(`\\b(${NUMBERS.join('|')})\\b`, 'g'), (x) => String(NUMBERS.indexOf(x))).replace(
    /\s+/g,
    ' '
  );
};

/** `heard` is shown to the coach. `ask` is true when they want an answer now. */
export type Heard = { now: Now; heard: string[]; ask: boolean };

export function hear(d: MapData, map: string, before: Now, said: string): Heard {
  let t = plain(said),
    now: Now = {
      ...before,
      near: { ...before.near },
      seen: [...before.seen],
      ours: { ...before.ours },
      theirs: { ...before.theirs },
      stand: { ...before.stand }
    };
  const heard: string[] = [], letters = lettersFor(d, map), places = d.maps[map].places;
  if (/\b(new|next) round\b|\breset\b|\bstart over\b/.test(t)) {
    now = fresh(now.side);
    heard.push('New round');
  }
  const side = /\b(they|them|opponents?|enem(?:y|ies)) (are |re )?(now )?attack|\bwe (are |re )?(now )?defend|\bwe(?: are|re) on defen[cs]e/.test(
    t)
    ? 'attack'
    : /\b(they|them|opponents?|enem(?:y|ies)) (are |re )?(now )?defend|\bwe (are |re )?(now )?attack|\bwe(?: are|re) on attack/.test(
      t) ? 'defend' : /\b(switch|swap|change) sides?\b/.test(t) ? (now.side === 'attack' ? 'defend' : 'attack') : null;
  if (side) {
    if (side !== now.side) now = fresh(side);
    heard.push(side === 'attack' ? 'They attack' : 'They defend');
  }
  const alive = t.match(/\b([1-5]) ?(?:v|vs|versus|on|against) ?([1-5])\b/);
  if (alive) {
    now.us = +alive[1];
    now.them = +alive[2];
  } else {
    const less = (who: 'us' | 'them', n: number) => { now[who] = Math.max(1, now[who] - n); };
    const ours = t.match(/\bwe (?:just )?lost ([1-4])\b/),
      theirs = t.match(/\b(?:they (?:just )?lost|we (?:just )?(?:got|killed)) ([1-4])\b/);
    if (ours) less('us', +ours[1]);
    if (theirs) less('them', +theirs[1]);
  }
  const lost = { ours: Math.max(0, before.us - now.us), theirs: Math.max(0, before.them - now.them) };
  if (now.us !== before.us || now.them !== before.them || alive) heard.push(`${now.us} of us, ${now.them} of them`);
  t = t.replace(/\b[1-5] ?(?:v|vs|versus|on|against) ?[1-5]\b/, ' ');
  const left = t.match(/\b(?:([01]):([0-5]\d)|(\d{1,3}) (?:seconds?|secs?))( left| to go| remaining)?/) ?? t.match(
    /\b(1) minutes?(?: (\d{1,2}))?()( left)?/);
  if (left) {
    const v = left[1] ? 60 * +left[1] + Number(left[2] ?? 0) : +left[3], s = left[4] ? LENGTH - v : v;
    if (s >= 0 && s <= LENGTH) {
      now.t = s;
      heard.push(`${s} seconds in`);
    }
    t = t.replace(left[0], ' ');
  }

  // Where they stand gets old fast, so it is dropped when the clock moved on.
  if (now.t !== null && now.stoodAt !== null && now.t - now.stoodAt > STAND_FOR) {
    now.stand = {};
    now.stoodAt = null;
  }
  const names = places.map((p, i) => ({
    i,
    p,
    name: p.name.toLowerCase().replace(/ \(.*\)/, '')
  })).filter((x) => x.p.kind !== 'spawn').sort((a, b) => b.name.length - a.name.length);
  let place: number | null = null, letter: string | null = null, group: string | null = null;
  // "Three at A", "two players near B main", "nobody on C": where the attackers stand. Our own players are not counted.
  if (now.side === 'attack' && !/\bnot\b|n[’']t\b|\b(?:dont|didnt|isnt|arent)\b/.test(t)) {
    const near = '(?:near|on|at|to|towards?|into|in|inside|outside|around|rushing|pushing|holding|going)',
      who = '(?: (?:of them|players?|people|guys|enem(?:y|ies)|opponents?|attackers?|more))?',
      doing = '(?: (?:are|is|left|going|coming|running|rushing|standing|waiting|moving|all))*';
    // Other ways to say the same: "A is empty", "3 A 2 C", "they faked A and went B".
    const any = letters.map((l) => SOUND[l.toLowerCase()]).join('|'),
      of = (s: string) => letters.find((l) => SOUND[l.toLowerCase()].split('|').includes(s))!;
    t = t.replace(new RegExp(`\\b(${any})(?: site)? is (?:empty|clear|free)\\b`, 'g'), 'nobody at $1')
      .replace(/\b[6-9] (?=(?:of them |players? )?(?:at|on|near) )/g, () => {
        heard.push('They have only five players, so I count five');
        return '5 ';
      });
    if (new RegExp(`^ (?:[0-5] (?:${any}) (?:and )?){2,}$`).test(t)) t = t.replace(new RegExp(`([0-5]) (${any}) `, 'g'),
      '$1 at $2 ; ');
    const fake = t.match(new RegExp(`\\bfaked? (?:at |on )?(${any})(?! (?:\\w+ )?(?:${THINGS})\\b)\\b.*?\\b(?:went|go|going|now|rotated|moved)(?: to| at)? (${any})\\b`));
    if (fake && fake[1] !== fake[2]) t = t.replace(fake[0], ` nobody at ${fake[1]} ; ${now.stand[of(fake[1])]
    || Math.min(3, now.them)} at ${fake[2]} `);
    const spots = [
      ...names.map((x) => ({
        letter: letters.find((y) => x.p.name.startsWith(`${y} `)) ?? null,
        name: x.p.name,
        at: `(?:${near} )?(?:the )?${SOUND[x.name[0]] && x.name[1] === ' '
          ? `(?:${SOUND[x.name[0]]})${x.name.slice(1)}`
          : x.name}`
      })),
      ...letters.map((l) => ({
        letter: l as string | null,
        name: l,
        at: `${near} (?:site )?(?:${SOUND[l.toLowerCase()]
        ?? l.toLowerCase()})(?! (?:time|moment|\\w+ (?:${THINGS})|${THINGS})\\b)`
      }))
    ];
    for (const x of spots) for (let m; (m =
      t.match(new RegExp(`(\\b(?:we(?! (?:see|saw|hear|heard|spotted|think|have seen)\\b)|our|us|my)\\b[^0-9;]*)?(?<!\\b(?:lost|got|killed) )\\b(all [1-5]|all|every(?:one|body)|no ?body|no one|none|a couple|[0-5])${who}${doing} ${x.at}\\b`)));) {
      t = t.replace(m[0], ' ; ');
      if (m[1]) {
        heard.push('I count only their players, not ours');
        continue;
      }
      if (!x.letter) {
        heard.push(`${x.name} is not near one site, so I do not count it`);
        continue;
      }
      const n = /^(no|0)/.test(m[2]) ? 0 : m[2] === 'a couple' ? 2 : /^\d/.test(m[2]) ? +m[2] : m[2].match(/\d/)
        ? +m[2].match(/\d/)![0]
        : now.them;
      now = putAt(now, x.letter, n);
      group = x.letter;
      heard.push(now.stand[x.letter] ? `${now.stand[x.letter]} of them near ${x.letter}` : `Nobody near ${x.letter}`);
    }
  }
  // Places first ("A main", "garage"), then a site letter on its own ("near A", "on bee").
  for (const x of names) {
    const l = SOUND[x.name[0]] && x.name[1] === ' '
      ? `(?:${SOUND[x.name[0]]})${x.name.slice(1)}`
      : x.name, m = t.match(new RegExp(`\\b${l}\\b`));
    if (m) {
      place = x.i;
      letter = letters.find((y) => x.p.name.startsWith(`${y} `)) ?? null;
      t = t.replace(m[0], ' ');
      break;
    }
  }
  // "a" is also a small word, so on its own it needs "near", "on", "at" or "to" before it, and no thing after it.
  if (place === null) for (const l of letters) {
    const m = t.match(new RegExp(`\\b(?:near|on|at|to|towards?|into|in|going|down|planted|around|rushing) (?:${SOUND[l.toLowerCase()]
    ?? l.toLowerCase()})(?! (?:\\w+ )?(?:${THINGS})\\b)\\b`));
    if (m) {
      letter = l;
      t = t.replace(m[0], ' ');
      break;
    }
  }
  if (/\b(spike|bomb)( is| s)?( down| planted)|\bplanted\b|\bthey plant/.test(t) || (/\b(spike|bomb)\b/.test(t)
    && /\b(down|planted)\b/.test(plain(said)))) {
    now.plant = letter ?? now.plant ?? letters[0];
    if (letter) heard.push(`Spike down at ${letter}`); else {
      now.plant = before.plant ?? '?';
      heard.push('Spike down');
    }
    return { now, heard, ask: true };
  }
  // "We lost one at A": the place of a kill is a sign too. "Garage" is between sites, so it is not counted.
  if (letter && !alive && (lost.ours || lost.theirs)) {
    for (const who of ['ours', 'theirs'] as const) if (lost[who]) {
      now[who][letter] = Math.min(5, (now[who][letter] ?? 0) + lost[who]);
      heard.push(`${who === 'ours' ? 'We lost' : 'They lost'} ${lost[who]} at ${letter}`);
    }
  }
  if (letter && lost.theirs && now.stand[letter]) now.stand[letter] = Math.max(0, now.stand[letter] - lost.theirs);
  if (place === null && !letter && group) letter = new RegExp(`\\b(${THINGS})\\b`).test(t) ? group : null; // "three at A with two smokes"
  const things = [
    ...t.matchAll(new RegExp(
      `(?:\\b(\\d+|another|more|a couple of) )?(?:more )?(?:\\w+ )?\\b(${THINGS})\\b`,
      'g'
    ))
  ];
  if (things.length || place !== null || letter) {
    now.place = place;
    now.site = letter;
    const where = place !== null ? places[place].name : letter ? `${letter}` : '';
    if (things.length && /\b(no|not|without|never|nothing|didnt|did not|isnt|no more)\b/.test(t.replace(
      /[’']/g,
      ''
    ))) heard.push('You said "no", so I did not count it');
    else if (things.length && letter && now.side === 'attack') {
      const more = /\b(another|more|also|again)\b/.test(t),
        n = things.reduce((s, m) => s + (m[1] && /^\d+$/.test(m[1]) ? +m[1] : m[1] === 'a couple of' ? 2 : 1), 0),
        had = before.near[letter] ?? 0,
        named = !/abilit|util/.test(things[0][2]);
      // "Two abilities near A" is the count so far. "A smoke on A", then "a drone on A" are two.
      now.near[letter] = Math.min(9, more || named ? (now.near[letter] ?? 0) + n : Math.max(now.near[letter] ?? 0, n));
      if (now.near[letter] > had) now.seen.push({
        letter,
        t: now.t,
        n: now.near[letter] - had,
        sure: more || named || /\b(new|now|just)\b/.test(t)
      });
      heard.push(`${now.near[letter]} ${now.near[letter] === 1 ? 'ability' : 'abilities'} near ${letter}${had
      && now.near[letter] !== had ? ` (was ${had})` : ''}`);
    } else if (where) heard.push(things.length && now.side === 'attack'
      ? `${where} is not near one site, so I do not count it`
      : `Asking about ${where}`);
    else if (things.length) heard.push('I need a place: say for example "near A"');
  } else {
    now.place = null;
    now.site = null;
  }
  const ask = /\b(what|where|which|who|next|likely|expect|should)\b/.test(t);
  return { now, heard, ask: ask || heard.length > 0 };
}
