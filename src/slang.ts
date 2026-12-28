// Player slang and site letters in plain words.
const WORDS: [RegExp, string][] = [
  // Plan B is no site.
  [/\bplan (?:b|be|bee)\b/g, 'second plan'], [/\bno (?:1|one)\b/g, 'nobody'],
  // "Long A" is "A Long". "How long a smoke lasts" is not.
  [/\b(long|short|main|lobby|link|garden|tower) (a|b|c)(?= *$| (?:what|do|they|i|we|is|and|every|all|again|when|where|early|now)\b)/g, '$2 $1'],
  // One spelling for both sides of the ocean, so "on defense" is "on defence".
  [/\bdefense\b/g, 'defence'], [/\b(?:offense|offence)\b/g, 'attack'], [/\bpractice\b/g, 'practise'],
  [/\bfrist\b/g, 'first'], [/\b(?:wich|whitch)\b/g, 'which'], [/\bgettin\b/g, 'getting'], [/\b(?:til|till)\b/g, 'until'], [/\bb4\b/g, 'before'],
  [/\bgonna\b/g, 'going to'], [/\bwanna\b/g, 'want to'], [/\b(?:gotta|gotto)\b/g, 'have to'], [/\b(?:rn|atm)\b/g, 'now'], [/\b(?:def|d side|on d)\b/g, 'on defence'],
  [/\b(?:atk|att|t side)\b/g, 'attack'], [/\bkj\b/g, 'killjoy'], [/\b(?:bomb|spike)\b/g, 'spike'], [/\b(?:nt|gg|yo|bro|boo|pls|plz|please|lol|lmao|fr|tbh|btw|ok|okay|hey|uh|um|just|like|really|actually|literally)\b/g, ' '],
  [/\bu\b/g, 'you'], [/\bur\b/g, 'your'], [/\br\b/g, 'are'], [/\by\b/g, 'why'], [/\bw\b/g, 'with'], [/\bdont\b/g, 'do not'], [/\bdoesnt\b/g, 'does not'], [/\bdidnt\b/g, 'did not'], [/\bcant\b/g, 'can not'],
  [/\btheyre\b/g, 'they are'], [/\bwere (eco|broke|up|down|saving|low|attacking|defending|on)\b/g, 'we are $1'], [/\bim\b/g, 'i am'], [/\bwhats\b/g, 'what is'], [/\bwhos\b/g, 'who is'], [/\bwheres\b/g, 'where is'], [/\bwhens\b/g, 'when is'],
  [/\b(?:gets? picked|goes down|gets? killed|falls)\b/g, 'dies'], [/\bnah\b/g, 'no'], [/\bposs?es\b/g, 'positions'],
  // "Five coming B" and "C is getting rushed" are both "they rush".
  [/\b(?:[2-5]|two|three|four|five|all|everyone|everybody)(?: of (?:them|em))? (?:are )?(?:coming|pushing|going|running|hitting|rushing|flooding|swinging)(?: (?:to|on|into|at|up))? (a|b|c)\b/g, 'they rush $1'],
  [/\b(a|b|c) (?:is |are )?(?:getting|being) (?:rushed|hit|pushed|attacked)\b/g, 'they rush $1'],
  [/\bon on defence\b/g, 'on defence'], [/\bbig (?:gun|green)\b/g, 'op'], [/\b(at|on|if|rush|hit|plant) (?:sea|see)\b/g, '$1 c'], [/\b(?:ops|oper|opper|opping|awp|sniper|operator)\b/g, 'op'], [/\bman (?:up|advantage)\b/g, 'manup'], [/\bman (?:down|disadvantage)\b/g, 'mandown'], [/\bdown (?:a|one)(?: (?:man|player))?\b/g, 'mandown'], [/\bup (?:a|one) (?:man|player)\b/g, 'manup']
];
/** Player slang in plain words. `t` is lower case without marks. */
export function slang(t: string, name = ''): string {
  let s = t;
  for (const [r, to] of WORDS) s = s.replace(r, to);
  // People also speak of themselves by name: "who trades leelee if I push".
  if (name) s = s.replace(new RegExp(`\\b${name.toLowerCase()}\\b`, 'g'), 'me').replace(/\b(does|should|will|can) me (?=[a-z])/g, (_, v) => `${v === 'does' ? 'do' : v} i `);
  return ` ${s.replace(/\s+/g, ' ').trim()} `;
}

/** A site letter. "a" alone is a small word, so it needs a word before it that points to a place, or a word after it that names one. */
export const letterOfText = (t: string): string | null => (t.match(/\b(b|c)\b/) ?? t.match(/\b(?:on|at|to|in|into|attack\w*|exec\w*|hit\w*|rush\w*|push\w*|stack\w*|go|goes|going|take|retak\w*|plant\w*|anchor\w*|hold\w*|all|full|smoke|hear\w*|watch\w*|play\w*|near|from|or|call|tak\w*) (a)\b(?! (?:lot|few|bit|man|smoke|wall|flash|trap|cam|player|retake|plan|call|fake|lurk|good|real|round|op|call))/)
  ?? t.match(/\b(a) (?:site|exec(?:ute)?|again|or what|long|short|main|lobby|link|garden|is|gets|fails|failed|stack\w*|rush|hit|retake|$)/) ?? t.match(/ (a) $/))?.[1].toUpperCase() ?? null;
