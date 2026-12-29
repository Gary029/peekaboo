// Turns what a coach says into the state of the round. Simple rules in this browser: nothing is guessed, and the page shows what was understood.
import { CLOUD9_GC, type MapData } from './data.ts';
import { fresh, lettersFor, putAt, type Now } from './live-logic.ts';
import { readFacts } from './round-read.ts';
import { STAND_FOR } from './site-model.ts';

/** Speech tools write the site letters and short calls as normal words: "rush being", "C3V4", "called to". This puts them back.
 * The list comes from a test with recorded sentences. Every line needs a second word that only fits a call. */
const MENDS: [RegExp, string][] = [
  [/\b([abc]) ?([1-5]) ?v ?([1-5])\b/g, '$1 $2 v $3'],
  [/\b(rush|hit|push|went|going|go|take|at|on|near|planted) (?:being|bee|be)\b/g, '$1 b'],
  [/\b(rush|hit|push|planted|near|rotate to) (?:seed|sea|see|c\.)(?=[ .,!?]|$)/g, '$1 c'],
  [/\bsmoked? (?:day|hey)\b/g, 'smoked a'],
  [/\b(?:to|at|two) planet ([abc])\b/g, 'they planted $1'],
  [/\b(1|2|3|4|5|one|two|three|four|five) out of (?:8|eight|a)\b/g, '$1 at a'],
  [/\bfor (?:a|at) ([abc])(?=[ .,!?]*$)/g, '4 at $1'],
  [/\bto at ([abc])\b/g, '2 at $1'],
  [/\b(?:do|to|too) abilit/g, '2 abilit'],
  [/\bno playing (yet)\b/g, 'no plant $1'],
  [/\bflash(?:ed)? (?:to|the) maine?\b/g, 'flashed a main'],
  [/\bcall(?:ed|s)? (?:to|too)(?=[ .,!?]*$)/g, 'call 2'],
  [/\b(?:colwin|call won|call when)\b/g, 'call 1']
];
export const mended = (s: string) => MENDS.reduce((t, [a, b]) => t.replace(a, b), s.toLowerCase());


const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'],
  TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
/** Spoken words that sound like the letters of the sites. */
const SOUND: Record<string, string> = { a: 'a|ay|eh', b: 'b|be|bee', c: 'c|see|sea' };
const THINGS = 'abilit(?:y|ies)|util(?:ity|ities)?|smokes?|flash(?:es)?|walls?|traps?|drones?|darts?|mollys?|mollies|turrets?|alarm ?bots?|recons?|stuns?|cameras?|cages?|haunts?|prowlers?|screens?|clouds?|grenades?|nades?|ults?|ultimates?|casts?';
/** The site a word stands for. "a", "be" and "see" are also small words, so on their own they must end the thought. */
const END = '(?= *$| ;| (?:now|site|with|and|(?:main|long|short|lobby|link)(?! (?:time|break|while|way))|we|they|what|so|but|at|again|already|fast|\\d))',
  site = (l: string) => {
    const k = l.toLowerCase(), words = (SOUND[k] ?? k).split('|').filter((w) => w !== k || k === 'a');
    return `(?:${k === 'a' ? '' : `${k}\\b|`}(?:${words.join('|') || k})${END})`;
  };
/** What people do with an ability, as a verb: "they smoked A". */
const USED = '(?:smok|flash|wall|stunn|molli|dart|dron|scann|recon|nad|ult)(?:ed|ing|es)';
/** "They rush B" gives no number. In fast attacks four players near the site is the usual number (`npm run check:rush`). The page says so. */
export const GROUP = 4;
/** A round lasts 100 seconds before the plant. */
const LENGTH = 100;
const plain = (s: string) => {
  let t = ` ${mended(s).replace(/[’']re\b/g, ' are').replace(/[’']ve\b/g, ' have').replace(/[’']m\b/g, ' am')
    .replace(/n[’']t\b/g, ' not').replace(/\b(have|has|did|is|are|do|does)nt\b/g, '$1 not').replace(/[’']s\b/g, '').replace(
    /[.,!?;]/g,
    ' '
  ).replace(/-/g, ' ').replace(/\bin a row\b/g, 'in row')} `;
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
export type Heard = {
  now: Now;
  heard: string[];
  ask: boolean;
  /** The site where we filled in how many there are. The page then asks for the real number. */ guess?: string;
  /** A question about a moment that is not there yet, such as "after the plant". Only the answer uses it. */ about?: Now
};

/** What somebody said or typed, as the new state of the round. Short facts are read part by part first (round-read.ts), the older rules read what is left. */
export function hear(d: MapData, map: string, before: Now, said: string): Heard {
  const read = readFacts(d, map, said, before);
  if (!read.facts.length && !read.times.length && (read.rest === said || read.asks)) return hearRest(d, map, before, read.asks ? said : read.rest);
  // The clock first, so that a new round is known before anything is counted.
  const clock = read.times.length ? hearRest(d, map, before, read.times.join(' ; ')) : null, old = hearRest(d, map, clock?.now ?? before, read.rest);
  let now = old.now; const mine: string[] = [];
  for (const f of read.facts) { const r = f(now); now = r.now; for (const x of r.heard) if (!/ of us, /.test(x) || !mine.some((y) => / of us, /.test(y))) mine.push(x); else mine[mine.findIndex((y) => / of us, /.test(y))] = x; }
  // The older rules ask for a place or a number that the parts above already gave.
  const lives = mine.some((x) => / of us, /.test(x)), given = read.facts.length > 0,
    heard = [...(clock?.heard ?? []), ...old.heard.filter((x) => !(given && /^(?:I did not hear the place|I need a place|Nothing new|Asking about)/.test(x)) && !(lives && / of us, /.test(x))), ...mine];
  return { ...old, now, heard, ask: old.ask || read.asks || !!clock?.ask || heard.length > 0 };
}
function hearRest(d: MapData, map: string, before: Now, said: string): Heard {
  let t = plain(said).replace(/\bno (?:1|one)\b/g, 'nobody').replace(/\bplan b\b/g, 'second plan'),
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
  // A question about the past is no report from this round: it goes to the plan and the counts.
  if (/^ (?:how (?:sure|often|many times|likely|come)|why|is it true|are you sure|do they (?:always|often|usually|ever)|does \w+ (?:always|often|usually|ever))\b/.test(t))
    return { now, heard: [], ask: false };
  // "3 a at 1:20", "b 3": a number beside a lone site letter is a count there, whatever the order.
  t = t.replace(/\b([1-5]) (a|b|c)\b(?! (?:lot|few|bit|little|couple|round|game|min|sec|man|player|guy|kill)\w*\b)(?= |$)/g, '$1 at $2')
    .replace(/^ (a|b|c) ([1-5])(?= (?:now|at|and|n)\b| $)|\b(b|c) ([1-5])(?= (?:now|at|and|n)\b| $)/g, (_, a, n, b, m) => ` ${n ?? m} at ${a ?? b}`);
  // "Atk. owl on B", "def now": one word for our side.
  t = t.replace(/^ (?:atk|att|attack|attackin|attacking)(?= $| (?:now|again)\b| [a-z]+ (?:on|at|got|has|just)\b|  )/, ' we are attack ').replace(/^ (?:def|defen[cs]e|defending)(?= (?:now|again)?\s*$)/, ' we are defend ');
  const side = /\b(they|them|opponents?|enem(?:y|ies)) (are |re )?(now )?attack|\bwe (are |re )?(now )?defend|\bwe(?: are|re) on defen[cs]e/.test(
    t)
    ? 'attack'
    : /\b(they|them|opponents?|enem(?:y|ies)) (are |re )?(now )?defend|\bwe (are |re )?(now )?attack|\bwe(?: are|re) on attack/.test(
      t) ? 'defend' : /\b(switch|swap|change) sides?\b/.test(t) ? (now.side === 'attack' ? 'defend' : 'attack') : null;
  if (side) {
    if (side !== now.side) now = fresh(side);
    heard.push(side === 'attack' ? 'They attack' : 'They defend');
  }
  // "4v5, wait no, 5v4": the last one counts. "3 of em", "A has 3", "spike too" and "rest no idea" are the short forms of a report.
  t = t.replace(/\bof em\b/g, 'of them').replace(/\b[1-5] ?(?:v|vs) ?[1-5]\b.*?\b(?:no|wait|actually|sorry|i mean)\b(?=.*\b[1-5] ?(?:v|vs) ?[1-5]\b)/, ' ')
    .replace(/^ (a|b|c) has (?:got )?([1-5])\b/, ' $2 at $1 ').replace(/\b(?:and |n )?(?:the )?(?:rest (?:is |are )?(?:no idea|unknown|dont know|not known)|(?:dont|do not|not) know (?:the )?rest|no idea (?:about )?(?:the )?rest)\b/, ' ')
    .replace(/^ ([1-5]) (a|b|c) (?:and |n )?(?:the )?(?:spike|bomb) (?:too|as well|with them|there|seen)\b/, ' $1 at $2 ').replace(/^ ([1-5]) (a|b|c) ([1-5]) mid\b/, ' $1 at $2 ; $3 at mid ')
    .replace(/\b(?:n|and) (?:the )?(?:spike|bomb) (?:seen|too|there)\b/, ' ').replace(/\b([1-5]) (?:secs?|seconds?) ago\b/, ' ').replace(/\b\d+ ?(?:secs?|seconds?|s) ago\b/, ' ').replace(/\s+/g, ' ');
  // "Wait, the spike is at B": they come there, so our idea of the group moves too.
  const carried = t.match(/^ (?:(?:wait|no|actually|sorry|ok|the) )*(?:spike|bomb) (?:is|seen)(?: seen)? (?:at |on |in )?(a|b|c) $/)?.[1].toUpperCase();
  if (carried && letters.includes(carried) && now.side === 'attack') {
    const n = Math.max(1, now.stand[carried] ?? 0, ...letters.map((l) => now.stand[l] ?? 0));
    now.stand = {};
    now = putAt(now, carried, n);
    heard.push(`The spike is seen at ${carried}, so I count ${n} there`);
    return { now, heard, ask: true };
  }
  const alive = t.match(/\b([1-5]) ?(?:v|vs|versus|on|against) ?([1-5])\b/);
  if (alive) {
    now.us = +alive[1];
    now.them = +alive[2];
  } else {
    const less = (who: 'us' | 'them', n: number) => { now[who] = Math.max(1, now[who] - n); };
    const ours = t.match(/\bwe (?:just )?lost ([1-4])\b(?! (?:rounds?|games?|maps?|match(?:es)?|times|in row)\b)/),
      theirs = t.match(/\b(?:they (?:just )?lost|we (?:just )?(?:got|killed)) ([1-4])\b(?! (?:rounds?|games?|maps?|match(?:es)?|times|in row)\b)/);
    if (ours) less('us', +ours[1]);
    if (theirs) less('them', +theirs[1]);
    // "They have four left", "three left on their side".
    const side = '(?: on (?:their|our) side)?(?! (?:on|at|near|in|to)\\b)',
      still = (who: string) => t.match(new RegExp(`\\b${who} (?:only |still )?(?:have |are |got )?(?:only |still )?([1-5]) (?:players? )?(?:left|alive)\\b${side}`)),
      them = still('they') ?? t.match(/\b([1-5]) (?:of them (?:are |is )?)(?:left|alive)\b(?! (?:on|at|near|in|to)\b)/)
        ?? t.match(/\b([1-5]) (?:left|alive) on their side\b/),
      us = still('we') ?? t.match(/\b([1-5]) of us (?:are |is )?(?:left|alive)\b/) ?? t.match(/\b([1-5]) (?:left|alive) on our side\b/);
    if (them) now.them = +them[1];
    if (us) now.us = +us[1];
    // "We lost gia", "I am dead", "melya is down".
    if (!ours && !theirs) for (const [team, five] of Object.entries(d.lineup)) for (const p of five) {
      const name = (d.players[p] ?? p).toLowerCase();
      if (new RegExp(`\\b(?:lost|killed|got) ${name}\\b|\\b${name} (?:is |has |got )?(?:dead|down|died|killed)\\b`).test(t)) {
        less(team === CLOUD9_GC ? 'us' : 'them', 1);
        t = t.replace(name, ' ');
      }
    }
    if (/\bi (?:am|just|have)? ?(?:dead|died)\b/.test(t)) less('us', 1);
    // "Their Jett is dead", "killed the sova": an agent of theirs, by its name.
    if (!ours && !theirs) for (const a of new Set(d.abilities.map((r) => r[4]))) {
      const m = t.match(new RegExp(`\\b(?:their|the|enemy) ${a} (?:is |has |got )?(?:dead|down|died|killed)\\b|\\b(?:killed|got|traded) (?:their|the) ${a}\\b|\\b${a} (?:dead|down)\\b`));
      if (m && !/\b(?:our|my)\b/.test(m[0])) { less('them', 1); t = t.replace(m[0], ' '); }
    }
    // "We are three, they are four": both sides in one sentence, so it is not a number at a site.
    const both = t.match(/\bwe are ([1-5])\b.*\bthey are ([1-5])\b(?! (?:at|on|near|in))/), turned = t.match(/\bthey are ([1-5])\b.*\bwe are ([1-5])\b(?! (?:at|on|near|in))/);
    if (both ?? turned) {
      now.us = +(both ? both[1] : turned![2]);
      now.them = +(both ? both[2] : turned![1]);
      t = t.replace(/\b(?:we|they) are [1-5]\b/g, ' ');
    }
  }
  const lost = { ours: Math.max(0, before.us - now.us), theirs: Math.max(0, before.them - now.them) };
  if (now.us !== before.us || now.them !== before.them || alive) heard.push(`${now.us} of us, ${now.them} of them`);
  t = t.replace(/\b[1-5] ?(?:v|vs|versus|on|against) ?[1-5]\b/, ' ').replace(/\s+/g, ' ');
  const left = t.match(/\b(?:([01]):([0-5]\d)|(\d{1,3}) ?(?:seconds?|secs?|s)\b)( left| to go| remaining)?(?: in(?= *$))?/) ?? t.match(
    /\b(1) ?min(?:ute)?s?(?: (\d{1,2}))?()( left)?/);
  if (left) {
    const v = left[1] ? 60 * +left[1] + Number(left[2] ?? 0) : +left[3],
      // "0:50" is what the game's clock shows, and it counts down. "30 seconds" is time since the start, unless they read the clock before.
      // "15s in" is always since the start, "35 seconds on the clock" is always what is left.
      after = t.slice(left.index! + left[0].length), saysIn = / in$/.test(left[0]) || /^ in\b/.test(after),
      clockDown = !!left[4] || /^ on (?:the )?clock\b/.test(after) || (!saysIn && (!!left[2] || !!now.down)), s = clockDown ? LENGTH - v : v;
    if (clockDown) now.down = true;
    if (s >= 0 && s <= LENGTH) {
      // Early in the round again: what we knew belongs to the last round.
      if (s <= 30 && now.t !== null && now.t - s > 20) {
        now = { ...fresh(now.side), ...(alive ? { us: now.us, them: now.them } : {}), down: now.down };
        heard.push('New round, because the clock went back');
      }
      now.t = s;
      heard.push(clockDown ? `${v} seconds left, so ${s} seconds in` : `${s} seconds in`);
    }
    t = t.replace(left[0], ' ').replace(/\s+/g, ' ');
  }

  if (/\b(?:op|awp|operator)\b/.test(t) && !/\b(?:what|where|who|do|does|how|is there|if)\b/.test(t)) {
    now.place = null;
    now.site = null;
    heard.push('An Operator alone is no sign of the site');
    return { now, heard, ask: true };
  }
  // The names of abilities, and abilities as verbs: "viper's toxic screen on A", "they smoked A".
  const abilities = [...new Set(d.abilities.map((a) => a[5].replaceAll('-', ' ').replaceAll("'s", '')))].sort((a, b) => b.length - a.length);
  t = t.replace(new RegExp(`\\b(?:${abilities.join('|')}|fade eye)\\b`, 'g'), 'cast')
    .replace(new RegExp(`\\b${USED}\\b(?: (?:off|out|up))?(?: (?:on|at|near))? `, 'g'), 'a smoke on ');

  // The spike. "Not planted" is not a plant, and "where do they plant?" is a question.
  const spots = letters.map((l) => [l, site(l)] as const),
    where = '(?: (?:it|the|spike|bomb|is|down|on|at|in|near|by|to))*',
    spikeAt = () => spots.find(([l, s]) => new RegExp(`\\b(?:plant(?:ed|ing|s)?|spike|bomb|stuck)${where} ${s}`).test(t)
      || new RegExp(l === 'A' ? '^ a plant' : `\\b${l.toLowerCase()} plant`).test(t))?.[0] ?? null,
    noPlant = /\b(?:no|not|never)(?: (?:yet|been|it|the|spike|bomb|a|have))* plant|\b(?:spike|bomb)(?: is)? not\b/.test(t),
    later = /\b(?:after|when|once|if)\b[^;]*\bplant|\bretake/.test(t),
    asks = later || /\b(?:where|which|what site|what)\b.*\bplant/.test(t),
    planted = !noPlant && !asks && (/\bplant(?:ed|ing|s)?\b/.test(t) || /\bstuck (?:it|the spike|the bomb)\b/.test(t)
      || (/\b(?:spike|bomb)\b/.test(t) && /\bdown\b/.test(t)));
  if (noPlant) {
    now.plant = null;
    heard.push('No plant yet');
    return { now, heard, ask: true };
  }
  if (later) return { now, heard: [...heard, 'Asking about after the plant'], ask: true, about: { ...now, plant: spikeAt() ?? '?' } };
  const downAt = planted ? spikeAt() : null, planter = planted && /\bwe (?:have |just )*plant/.test(t) ? 'defend'
    : planted && /\bthey (?:have |just )*plant/.test(t) ? 'attack' : now.side;
  if (planter !== now.side) {
    now.side = planter;
    heard.push(planter === 'attack' ? 'They attack' : 'They defend');
  }
  // Where they stand gets old fast, so it is dropped when the clock moved on.
  if (now.t !== null && now.stoodAt !== null && now.t - now.stoodAt > STAND_FOR) {
    now.stand = {};
    now.stoodAt = null;
  }
  // "Only two" corrects the number at the one site we know about.
  const only = t.match(/^ (?:(?:no|only|just|actually|it|is|its|maybe) )*([1-5])(?: of them| players?| people)? $/),
    known = letters.filter((l) => now.stand[l] > 0);
  if (only && now.side === 'attack' && known.length === 1) t = ` ${only[1]} at ${known[0].toLowerCase()} `;
  // "Not B, A" and "no, I mean A" move the group we know about to the other site.
  const swap = t.match(/^ (?:(?:no|not (?:at |on )?[abc]|sorry|wait|i|mean|meant|it|is|its|actually|at|on) )+([abc]) $/)?.[1].toUpperCase();
  if (swap && letters.includes(swap) && now.side === 'attack' && known.length === 1 && known[0] !== swap) {
    const n = now.stand[known[0]];
    now.stand = {};
    t = ` ${n} at ${swap.toLowerCase()} `;
  }
  let guessed = false;
  const names = places.map((p, i) => ({
    i,
    p,
    name: p.name.toLowerCase().replace(/ \(.*\)/, '')
  })).filter((x) => x.p.kind !== 'spawn').sort((a, b) => b.name.length - a.name.length);
  let place: number | null = null, letter: string | null = null, group: string | null = null;
  // "Three at A", "two players near B main", "nobody on C": where the attackers stand. Our own players are not counted.
  if (now.side === 'attack' && !/\bnot\b|n[’']t\b|\b(?:dont|didnt|isnt|arent)\b/.test(t)) {
    const near = '(?:near|on|at|to|towards?|into|in|inside|outside|around|rushing|pushing|holding|going|showing)',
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
    || Math.min(GROUP, now.them)} at ${fake[2]} `);
    if (!/^ (?:are|is|do|does|did|can|will|should|where|what|which|who|how|why|when)\b/.test(t) && !/\b(?:we|us|our|i)\b/.test(t) && !planted) {
      const [n, all] = ['(?:all [1-5]|all|every(?:one|body)|a couple|[1-5])', letters.map(site).join('|')],
        go = '(?:rush|hitt?|push|execut|exec|tak|rotat|swing|splitt?|explod|committ?|head|mov|go|runn?|flood|com)(?:e|es|s|ing|ed)?|went|fast',
        most = () => String(Math.min(GROUP, now.them)), count = (x: string | undefined) => {
          if (!x) {
            guessed = true;
            heard.push(`No number, so I count ${most()}`);
          }
          return x ?? most();
        };
      t = t.replace(new RegExp(`\\bfak(?:e|es|ing) (?:at |on )?(${all})`), 'nobody at $1')
        .replace(new RegExp(`(?:\\b(${n}) (?:of them |players? )?(?:are |is )?)?\\b(?:${go})(?: (?:fast|now|back|straight|over|out|up|in))*(?: (?:to|on|onto|into|at|the|towards?))* (${all})`),
          (_, x, l) => ` ${count(x)} at ${l}`)
        .replace(new RegExp(`(?:^ a|\\b([bc])) (?:rush|split|hit|exec(?:ute)?|push|take|fast)\\b(?! (?:on|at|to))`),
          (_, l) => ` ${count(undefined)} at ${l ?? 'a'}`)
        .replace(new RegExp(`\\b(${n})(?: (?:are|is))? (${all})(?: site)?(?: now| fast)* $`), '$1 at $2 ');
    }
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
        ?? l.toLowerCase()})(?! (?:time|moment|\\w+ (?:${THINGS})|(?:${THINGS})(?!s? (?:on|at|near)\\b))\\b)`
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
    const m = t.match(new RegExp(`\\b(?:near|on|at|to|towards?|into|in|going|down|around|rushing) (?:${SOUND[l.toLowerCase()]
    ?? l.toLowerCase()})(?! (?:\\w+ )?(?:${THINGS})\\b)\\b`));
    if (m) {
      letter = l;
      t = t.replace(m[0], ' ');
      break;
    }
  }
  if (planted) {
    const at = downAt ?? letter;
    now.plant = at ?? before.plant ?? '?';
    // "They planted B, 1 left": what is left of them.
    const still = !alive && t.match(/\b([1-5]) (?:left|alive)\b/);
    if (still) { now.them = +still[1]; heard.push(`${now.us} of us, ${now.them} of them`); }
    heard.push(at ? `Spike down at ${at}` : 'Spike down');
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
    else if (things.length && now.side === 'attack' && /\b(?:our|my|we(?! (?:see|saw|hear|heard|spotted|think|have seen)\b))\b/.test(t)) heard.push(
      'I count only their abilities, not ours');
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
  // Part of it was clear and part was not: say so, or the answer looks as if it used everything.
  if (heard.length && !group && !letter && place === null && !things.length && /\b(?:[1-5]|all|every(?:one|body)) (?:of them |players? )?(?:are |at |on |near )*[a-z]+/.test(
    t.replace(/\b(?:we|us|they|in|and|now|left|alive|of us|so)\b/g, ' ').replace(/\s+/g, ' ')) && !/\b(?:what|who|where|how|should|do)\b/.test(t)) heard.push(
    'I did not hear the place: say for example "three at B"');
  if (!heard.length && /\b(?:nothing|quiet|slow|no info)\b/.test(t)) heard.push('Nothing new');
  const ask = /\b(what|where|which|who|how|next|likely|expect|should|now)\b/.test(t);
  return { now, heard, ask: ask || heard.length > 0, ...(guessed && group && now.stand[group] ? { guess: group } : {}) };
}
