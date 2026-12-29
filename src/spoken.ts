// How Boo says a written answer: shorter words, and pieces that were recorded before (`npm run voice`).
import { readable } from './callouts.ts';

/** The name of a recording. The same words always give the same name. */
export function clipId(text: string): string {
  let h = 0xcbf29ce484222325n;
  for (const b of new TextEncoder().encode(text.toLowerCase())) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n);
  return h.toString(16).padStart(16, '0').slice(0, 12);
}

/** The voice says the same number as the page, so that the two never disagree. */
export const percent = (share: number) => `${Math.round(share)} percent.`;
export const COUNT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = (n: string | number) => COUNT[Number(n)] ?? String(n);

/** "melya's Toxic screen at Garage", "melya: Toxic screen, Garage" */
const MOVE = /^(.+?)(?:'s|:) (.+?)(?:(?: at|,) (.+?))?[.!]?$/;
export const saidMove = (who: string, what: string, where?: string) => [`${who}, ${what}.`, ...(where ? [`${where}.`] : [])];
const move = (s: string): string[] => {
  const m = s.match(MOVE);
  return m ? saidMove(m[1], m[2], m[3]) : [s];
};
const two = (s: string) => s.split(/, and | and (?=[^ ]+(?: [^ ]+)?'s )/).flatMap((x, i) => {
  // "melya's Toxic screen at Garage when they attack, 5 of 10 rounds"
  const m = x.replace(/\.$/, '').match(/^(.+) when they (attack|defend), (\d+) of (\d+) rounds$/);
  return [
    ...(i ? ['And'] : []), ...(m
      ? [...move(m[1]), `When they ${m[2]}.`, percent((100 * Number(m[3])) / Number(m[4]))]
      : move(x))
  ];
});

/** "melya: Haunt from Garage (they attack)" */
const title = (s: string) => s.replace(': ', ', ').replace(/ \(they (attack|defend)\)/, ', when they $1');
const RULES: [RegExp, (m: string[]) => string[]][] = [
  [/^Likely (\w), (?:about )?(\d+)%.*$/, (m) => [`I think it's ${m[1]}!`, percent(Number(m[2])), 'If they plant.']],
  [/^Maybe (\w): \d+% to \d+%\.$/, (m) => [`Maybe ${m[1]}.`]],
  [/^The signs do not agree: .+\.$/, () => ["The signs don't agree."]],
  [/^Still open\.$/, () => []],
  [/^\w (?:is|was) only \d+%, so do not rotate yet\.$/, () => ["I'm not sure yet. Don't rotate."]],
  [/^No sign yet\.$/, () => ['No sign yet.']],
  [/^Three is the sign in our plan: .+$/, () => ['Three is our sign. Send one to help.']],
  [/^\d of them near \w(?:, \d of them near \w)*\.$/, (m) => [...m[0].matchAll(/(\d) of them near (\w)/g)].map((x) => `${word(x[1])[0].toUpperCase()}${word(x[1]).slice(1)} at ${x[2]}.`)],
  [/^We have too few rounds like this for a chance\.$/, () => ["I haven't seen enough rounds like this."]],
  [/^Too few rounds like this to say\.$/, () => ["I haven't seen enough rounds like this."]],
  [/^(?:Next, watch|Watch) for (.+)$/, (m) => ['Watch for', ...two(m[1])]],
  [/^I only have a few rounds, but look for (.+)$/, (m) => ["I've only seen a few rounds, but watch for", ...two(m[1])]],
  [/^Look for (.+)$/, (m) => ['Watch for', ...two(m[1])]],
  [/^I do not know what .+ usually have there\.$/, () => ["I don't know what they use there."]],
  [/^I have no clear habit for .+ after a plant\.$/, () => ["I've got nothing clear after a plant."]],
  [/^I know no habit of theirs at .+\.$/, () => ["I don't know what they use there."]],
  [/^(\d) against (\d) was won (\d+)% of the time\.$/, (m) => [`${word(m[1])} against ${word(m[2])}.`,
    'Teams win that', percent(Number(m[3]))]],
  [/^(?:At .+?, expect|Expect) (.+)$/, (m) => ['Watch for', ...two(m[1])]],
  [/^(.+) would meet (.+) near (.+)\.?$/, (m) => [`${m[1]} would meet`, `${m[2]}.`, `${m[3].replace(/\.$/, '')}.`]],
  [/^(.+)'s Operator could see (.+) near (.+?)\.?$/, (m) => [`${m[1]}'s Operator could see`, `${m[2]}.`, `${m[3]}.`]],
  [/^You did your job in (\d+) of (\d+)\.$/, (m) => [`${word(m[1])} out of ${word(m[2])}.`]],
  [/^(\d+) of 10 done\.$/, (m) => [`${word(m[1])} done.`]],
  [/^([^ ]+), ((?:On attack|On defence|We have no clear).+)$/, (m) => [`${m[1]}.`, ...spoken(m[2])]],
  [/^On (attack|defence), no call yet: (.)(.*)$/, (m) => [`On ${m[1]}, no call yet.`, m[2].toUpperCase() + m[3]]],
  [/^On (attack|defence), (lead )?call (\d)(?: \(([^)]+)\))?: (.)(.*)$/, (m) => [
    `On ${m[1]}, ${m[2] ? 'you lead ' : ''}call ${word(m[3])}.`, ...(m[4] ? [`${m[4]}.`] : []), m[5].toUpperCase() + m[6]]],
  [/^On (attack|defence), (\S+ trades you|trade \S+)\.$/, (m) => [`On ${m[1]}.`, `${m[2][0] === 't' && m[2].startsWith('trade ')
    ? `T${m[2].slice(1)}` : m[2]}.`]],
  [/^(\S+) leads call (\d)\.$/, (m) => [`${m[1]} leads call ${word(m[2])}.`]],
  [/^Call (\d) is (.+)\.$/, (m) => [`Call ${word(m[1])}.`, `${title(m[2])}.`]],
  [/^They planted most at (\w): (\d+) of (\d+) rounds\.$/, (m) => [`They plant most at ${m[1]}.`,
    percent((100 * Number(m[2])) / Number(m[3]))]],
  [/^(If we see|We expect) (.+): ([^:]+?)(?: \([^)]+\))? leads\.$/, (m) => [`${m[1]} ${title(m[2])}.`, `${m[3]} leads.`]],
  // A call in a practice round: "melya, Toxic screen, Garage"
  [/^([^ ,]+(?: [^ ,]+)?), ([^,]+), ([^,]+?)\.?$/, (m) => saidMove(m[1], m[2], m[3])],
  [/^[^ ]+(?: [^ ]+)?: .+$/, (m) => move(m[0])]
];

/** The pieces the voice says, in order. Text without a rule is said as it is written. */
export function spoken(text: string): string[] {
  return readable(text).split(/(?<=[.!?])\s+/).filter(Boolean).flatMap((s) => {
    for (const [r, say] of RULES) {
      const m = s.match(r);
      if (m) return say(m);
    }
    return [s];
  });
}

/** The recordings for a text, or null when a piece is missing: two voices in one answer sound wrong. */
export function clipsFor(text: string, have: Set<string>): string[] | null {
  const out: string[] = [];
  for (const piece of spoken(text)) {
    // "melya, Haunt." is one recording when they often use it, and two when not.
    const parts = have.has(clipId(piece)) ? [piece] : piece.split(/(?<=^[^,]+), /).map((x, i, l) => (i < l.length - 1
      ? `${x}.`
      : x));
    for (const p of parts) {
      if (!have.has(clipId(p))) return null;
      out.push(clipId(p));
    }
  }
  return out;
}
