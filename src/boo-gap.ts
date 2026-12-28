// What a question asks for that an answer does not hold. Boo then says so first, so nobody takes the rest for the answer.
import type { Topic } from './boo-topics.ts';
import type { Heard } from './boo-words.ts';
import type { MapData } from './data.ts';
import type { Orders } from './player-side.ts';

const has = (l: string) => new Set<string>(l.split(' '));
const HABIT = has('agent_change foe_ability foe_does against_ability at_site watch_for their_setup their_side their_type their_pistol their_money they_op they_plant their_site their_opener they_push they_come weak_site');
/** The coach's words, which Boo never hears. */
const COACH = /\b(?:our |my |the )?coach (?:said|says|told|wants|just said)\b/;
type Gap = { when: (topic: string, h: Heard, says: string) => boolean; say: string };
const GAPS: Gap[] = [
  { say: 'We count where they use it, not when.', when: (t, h, s) => t === 'foe_ability' && /\bwhen\b(?! they| we)|\bwhat time\b|\bhow (?:early|late|fast|soon)\b|\btiming\b/.test(h.t) && !/not when/.test(s) },
  { say: 'We do not count what changes after a round they lost or won.', when: (t, h, s) => HABIT.has(t) && t !== 'their_money' && /\bafter (?:they |a |the |an )*(?:los[et]\w*|win\w*|won|timeout|pistol|eco)\b/.test(h.t) && !/\bafter\b/i.test(s) },
  { say: 'I cannot know what they do today, only what they did before.', when: (t, h, s) => HABIT.has(t) && /\b(?:today|tonight|tomorrow|tmrw|tmr|this (?:game|match|time)|right now)\b|\b(?:they|she|he|gonna|going to|will) (?:gonna|going to|play the same)\b/.test(h.t) && !/cannot know/.test(s) },
  { say: 'I do not know what your coach said, so ask for your part in that.', when: (t, h) => t !== 'coach_said' && COACH.test(h.t) },
  { say: 'We do not count who of them pushes.', when: (t, h, s) => t.startsWith('foe_') && /\bpush\w*|\baggress\w*|\brush\w*/.test(h.t) && !/not count who/.test(s) },
  { say: 'We do not count how fast they move to another site.', when: (t, h, s) => (HABIT.has(t) || t === 'rotate' || t === 'they_speed') && /\bthey (?:\w+ )?rotat\w*|\btheir rotat\w*/.test(h.t) && !/how fast they move/.test(s) },
  { say: 'We do not count which side of the site they plant on.', when: (t, h) => t === 'they_plant' && /\b(?:which (?:side|spot|corner|place)|where exactly|default|open|safe|exact)\b/.test(h.t) }
];
/** Things that nobody counted. Boo says so, and does not answer the nearest other question. */
const UNKNOWN: [RegExp, string][] = [
  [/\b(?:their|they|them|xfoe)\b.*\b(?:record|win ?rate)\b|\b(?:record|win ?rate)\b.*\b(?:they|them|their|xfoe)\b/, 'We do not count their wins and losses against other teams. I know only our own matches against them.'],
  [/\b(?:their|they|them)\b.*\b(?:igl|caller|shot ?caller)\b|\b(?:igl|caller|shot ?caller)\b.*\b(?:their|they|them)\b/, 'We do not know who makes the calls for them.'],
  [/\b(?:their|they|them)\b.*\banti ?(?:eco|bonus)s?\b/, 'We do not count how they do against a team with weak guns.']
];
/** "Our record against them" is something that we do count. */
export const notCounted = (h: Heard): string => (/\b(?:our|we|us|my|site|pistols?|side|def\w*|attack)\b/.test(h.t) ? '' : UNKNOWN.find(([r]) => r.test(` ${h.marked} `) || r.test(h.t))?.[1] ?? '');
/** What the question is about, and what an answer about it has to name. */
const SUBJECT: [RegExp, RegExp, string][] = [[/\b(?:op|ops|operator|awp)\b/, /operator/i, 'the Operator'], [/\bpistols?\b/, /pistol/i, 'the pistol round']];
/** What they usually do, in an answer that never names the subject of the question, is an answer to another question. Then Boo says that it does not know. */
export function offSubject(topic: string, h: Heard, says: string): string {
  const x = HABIT.has(topic) && SUBJECT.find(([q, a]) => q.test(h.t) && !a.test(says));
  return x ? `I have no answer about ${x[2]} for that question. Say it in another way, or ask your coach.` : '';
}
/** A place letter that this map does not have: say that first, whatever the topic. */
const noSite = (d: MapData, o: Orders, h: Heard, says: string) => (h.letter && !h.site && !says.includes('There is no ') ? `There is no ${h.letter} on ${d.maps[o.map].name}.` : '');
export function gapFirst(d: MapData, o: Orders, topic: Topic, h: Heard, says: string): string {
  const l = [noSite(d, o, h, says), GAPS.find((g) => g.when(topic, h, says))?.say ?? ''].filter(Boolean);
  return [...l, says].join(' ');
}
