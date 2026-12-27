// What a question to Boo is made of: who does it, whose thing it is about, and what kind of answer is wanted. Read from the words, before any guess.
import { SMOKES } from './match-plan.ts';
import type { Heard } from './boo-words.ts';

const WHO: [RegExp, string][] = [[/\b(?:i|me|my|mine|myself|xself)\b/, 'me'], [/\b(?:we|us|our|ours)\b/, 'we'], [/\b(?:they|them|their|theirs|enemy|enemies|opponents?|xfoe|xtheirs)\b/, 'they'], [/\bxmate\b/, 'mate']];
const ASK: [RegExp, string][] = [
  [/\bhow (?:often|many|much|likely)\b|\busually\b|\bmost(?:ly)?\b|\balways\b|\bpercent\w*\b|\brate\b|\bever\b/, 'often'], [/\bhow (?:long|fast|quick\w*|soon|early|late)\b|\bseconds?\b/, 'long'],
  [/\bwho(?:se)?\b|\bwhich (?:player|one of|of (?:us|them|our|their)|teammate)\b/, 'who'], [/\bwhere\b|\bwhich (?:site|spot|place|corner|angle|side|entrance|way|door)\b|\bwhat (?:spot|place|site|angle)\b/, 'where'],
  [/\bwhen\b|\bbefore\b|\bafter\b|\btiming\b|\bwhat time\b|\bas soon as\b|\bmoment\b/, 'when'], [/\bwhy\b|\breason\b/, 'why'], [/\bor\b/, 'choice'],
  [/\b(?:should|can|could|may|do|shall|must|am) (?:i|we)\b|\ballowed\b|\bok(?:ay)? (?:to|if)\b/, 'may'], [/\bhow (?:do|to|can|should|would)\b/, 'how'], [/\bif\b|\bwhat now\b|\bthen what\b/, 'if']
];
const ABOUT: [RegExp, string][] = [
  [/\bbuy\w*\b|\bspend\b|\bcredits?\b|\brifles?\b|\bspectre\b|\bsheriff\b|\bshorty\b|\bvandal\b|\bphantom\b|\bshields?\b|\barmou?r\b/, 'buy'], [/\b(?:save|eco|economy|money|broke|bonus|force|half ?buy|full ?buy)\b/, 'money'], [/\bpistols?\b/, 'pistol'],
  [/\bfirst (?:one )?in\b|\b(?:go|goes|going|get|gets|goin|enter|enters|run|runs|swing|swings|peek|peeks) (?:in )?first\b|\bentry\b|\bentries\b|\bopen(?:s|er|ers|ing)?\b|\blead(?:s|ing)?\b/, 'first'],
  [/\blurk\w*\b|\bflank\w*\b|\bbehind\b|\bbackstab\w*\b/, 'lurk'], [/\bfirst (?:kill|blood|pick|frag)s?\b|\bgot (?:one|a kill|a pick)\b|\bfirst kill\b/, 'kill'], [/\bplant\w*\b|\bspike\b|\bbomb\b/, 'plant'], [/\bretak\w*\b|\bdefus\w*\b|\bsticking\b/, 'retake'],
  [/\bult(?:s|i|ies|imates?|ing)?\b|\bnightfall\b|\boverdrive\b|\brun it back\b|\bneural theft\b|\bfrom the shadows\b/, 'ult'], [/\bpractis\w*\b|\bpractic\w*\b|\bdrills?\b|\btrain\w*\b|\bwarm ?up\b/, 'practice'],
  [/\brotat\w*\b|\bleave\b|\bcome help\b|\bhelp\b/, 'move'], [/\balone\b|\blast (?:one|alive|player)\b|\bsolo\b|\bby myself\b|\bclutch\b|\bxnumber\b/, 'alone'], [/\bfak\w*\b|\bbait\w*\b|\breal\b/, 'fake'], [/\b(?:op|operator|awp|sniper|scope\w*)\b/, 'op'],
  [/\b(?:down|behind|losing|lost) (?:\d|by|like|a lot|\w+ (?:rounds|in a row))|\bin a row\b|\bscore\b|\bcomeback\b|\bhalf ?time\b|\bat half\b/, 'score'], [/\b(?:broke\w*|break\w*|destroy\w*|shot|gone|used up|no (?:util\w*|smokes?|flash\w*|abilities)|out of|run out|runs out|ran out)\b/, 'gone'],
  [/\bwatch\w*\b.*\b(?:game|match|vod|recording)\w*\b|\b(?:game|match|vod|recording)\w*\b.*\b(?:re)?watch\w*\b/, 'vod'], [/\bcall\b|\bxcall\b|\bswitch\b|\bplan\b/, 'call'], [/\bsafe\w*\b|\bcareful\b|\bdanger\w*\b|\bempty\b|\bwatch out\b/, 'safe'], [/\bplay\w*\b/, 'play'], [/\bwin\w*\b|\bwon\b/, 'win'], [/\blos[et]\w*\b/, 'lose'], [/\bdies?\b|\bdead\b|\bdied\b|\bkilled\b/, 'die']
];
/** Who does it: the word after "do", "should" or "does", or before "always", "usually" and the like. */
const DOER = /\b(?:do|does|did|should|can|could|will|would|are|is|am|if|when|where|how|what) (?:not )?(i|we|they|she|he|you|it|xfoe|xmate|xself)\b/;
const TO: Record<string, string> = { i: 'me', xself: 'me', we: 'we', they: 'they', xfoe: 'they', xmate: 'mate', she: 'she', he: 'she', you: 'boo', it: 'it' };

export type Facts = { who: string[]; does: string; asks: string[]; about: string[]; tool: string };
export function factsOf(h: Pick<Heard, 'marked' | 'things' | 't'>): Facts {
  const m = ` ${h.marked} `, find = (l: [RegExp, string][], s: string) => [...new Set(l.filter(([r]) => r.test(s)).map(([, x]) => x))],
    smoke = h.things.length > 0 && SMOKES.has(h.things[0]), owner = /\bx(?:theirs)\b/.test(m) || /\b(?:their|xfoe) (?:\w+ )?(?:smokes?|walls?|flash\w*|trips?|util\w*|dart|drone)\b/.test(m) ? 'their' : /\b(?:my|mine|our)\b|\bi\b|\bxours\b/.test(m) ? 'our' : 'some';
  return { who: find(WHO, m), does: TO[m.match(DOER)?.[1] ?? ''] ?? '', asks: find(ASK, m), about: find(ABOUT, `${m}| ${h.t}`), tool: h.things.length ? `${owner} ${smoke ? 'smoke' : 'tool'}` : '' };
}
const has = (l: string) => new Set<string>(l.split(' '));
/** Topics about us, which cannot answer a question about them only, and the other way round. */
const US = has('job_all job_attack job_defence my_site my_agent am_i_first who_trades_me who_do_i_trade alone my_smoke my_ability my_practice who_first mate_job who_holds_site everyone who_leads read_us read_me our_site our_money our_risk our_lurk who_helps_me spike_who my_way my_move my_pistol which_first real_or_fake my_ult tool_where tool_choice may_lurk no_tools help_comes we_plant hardest_job what_buy pistol_won'),
  THEM = has('they_plant they_speed they_op their_team their_type foe_does foe_ability their_money their_pistol their_setup their_side they_come they_push agent_change their_opener their_site how_they_retake');
/** How well a topic fits the facts: 1 is fine, less speaks against it, more speaks for it. The model still decides between topics that fit. */
export function fits(topic: string, f: Facts, side: 'attack' | 'defend' | null): number {
  const only = f.who.length === 1 ? f.who[0] : '', asks = (x: string) => f.asks.includes(x), about = (x: string) => f.about.includes(x), we = f.does === 'me' || f.does === 'we' || only === 'me' || only === 'we', our = f.tool.startsWith('our');
  let n = 1;
  if (only === 'they' && f.does !== 'me' && f.does !== 'we' && US.has(topic)) n *= 0.1;
  if (we && !f.who.includes('they') && !f.tool.startsWith('their') && THEM.has(topic)) n *= 0.2;
  if (f.tool === 'our tool' && topic === 'my_smoke') n *= 0.1;
  if (f.tool === 'our tool' && we && asks('where') && !about('ult') && !about('gone') && topic === 'tool_where') n *= 4;
  if (about('ult') && we && !f.who.includes('they')) n *= topic === 'my_ult' ? 6 : topic === 'my_ability' || topic === 'my_smoke' ? 0.2 : 1;
  if (about('first') && f.does === 'me' && !asks('who') && !our) n *= topic === 'am_i_first' ? 4 : topic === 'call_n' ? 0.3 : 1;
  if (about('buy') && we) n *= topic === 'what_buy' ? 4 : topic === 'our_money' ? 0.5 : 1;
  if (about('pistol') && about('win') && !about('lose') && topic === 'lost_pistol') n *= 0.1;
  if (about('vod') && !about('safe') && topic === 'evidence') n *= 6;
  if ((side === 'defend' && topic === 'job_attack') || (side === 'attack' && topic === 'job_defence')) n *= 0.1;
  return n;
}
