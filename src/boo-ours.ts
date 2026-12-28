// Questions that name one of our agents or a role: the answer is that player's job, never the job of somebody else.
import { typeOf } from './agent-types.ts';
import type { Asked } from './boo-answers.ts';
import type { Topic } from './boo-topics.ts';
import { ownAbilities } from './boo-words.ts';
import { nice } from './cards.ts';
import { jobFor, SIDES, SMOKES, type Job } from './match-plan.ts';

const JOB = /\b(?:what|where|how) (?:do|does|should|can|am|is|are|will)\b|\b(?:job|role|part|task)\b|\bsmokes?\b/, NOT_JOB = /\b(?:stop|beat|counter|fight|against|kill|punish|avoid|handle|deal)\b/,
  THEIRS = /\b(?:they|them|their|theirs|enemy|enemies|opponents?)\b/;
const people = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] ?? '');

/** "What do I do on Omen", "I'm on Sova": the agent that the player says they play. */
export function agentSaid({ d, h }: Pick<Asked, 'd' | 'h'>): string | null {
  const said = h.t.match(/\bi (?:am )?(?:on|play|playing|as) (\w+)\b/)?.[1] ?? (/\b(?:do|should|can|am|will) i\b|\bmy (?:job|role|part|task)\b/.test(h.t) && !NOT_JOB.test(h.t) ? h.t.match(/\b(?:on|as|playing|play) (\w+)\b/)?.[1] : null);
  return said ? [...new Set(d.abilities.map((r) => r[4]))].find((a) => a === said) ?? null : null;
}
/** An answer about our own five, or null when the question is about something else. */
export function aboutOurs(a: Asked): string | null {
  const { d, o, h, me } = a, mine = o.jobs.find((j) => j.player === me), side = h.side === 'attack' ? 0 : h.side === 'defend' ? 1 : null,
    text = (j: Job) => (side === null ? j.text.replace('\n', ' ') : jobFor(j.text, SIDES[side])), named = (j: Job) => `${j === mine ? `You${j.agent ? ` (${nice(j.agent)})` : ''}` : `${j.name}${j.agent ? ` (${nice(j.agent)})` : ''}`}`;
  // "Who plays sentinel for us and where do they hold": they are ours.
  const forUs = /\b(?:for us|of us|of ours|on our (?:team|side))\b/.test(h.t) && !/\b(?:their|enemy|enemies|opponents?)\b/.test(h.t);
  if (!o.jobs.length || (THEIRS.test(h.t) && !forUs)) return null;
  const agent = agentSaid(a);
  if (agent && !o.jobs.some((j) => j.agent === agent)) return `Nobody of ours plays ${nice(agent)} in this plan.${mine?.agent ? ` The plan has you on ${nice(mine.agent)}, and your job is for that agent. If you change, tell your coach, so the job changes too.` : ''}`;
  const plays = agent && mine && !h.call ? o.jobs.find((j) => j.agent === agent && j !== mine) : null;
  if (plays && mine?.agent !== agent) return `${named(plays)}: ${text(plays)}${mine?.agent ? ` In this plan you are on ${nice(mine.agent)}.` : ''}`;
  if (/\b(?:comp|composition|line ?up|agents)\b/.test(h.t) && /\b(?:our|we|us)\b/.test(h.t) && /\b(?:what|which|who|show)\b/.test(h.t) && !/\b(?:change|switch|better|best|good|counter|should)\b/.test(h.t)) return `Our five in this plan: ${people(o.jobs.map((j) => `${j.name}${j.agent ? ` on ${nice(j.agent)}` : ''}`))}.`;
  if (h.type && (JOB.test(h.t) || forUs) && !NOT_JOB.test(h.t) && !h.mate && !h.foe && !h.agent && !h.call && !/\b(?:i|my|me)\b/.test(h.t)) {
    const l = o.jobs.filter((j) => j.agent && typeOf(j.agent)?.toLowerCase() === h.type);
    if (!l.length) return `Nobody of ours plays a ${h.type} in this plan.`;
    const smoke = /\bsmok/.test(h.t) && !l.some((j) => ownAbilities(d, j).some((x) => SMOKES.has(x) && j.text.includes(nice(x))));
    return `${smoke ? 'The plan names no exact spot for the smokes. ' : ''}${l.map((j) => `${named(j)}: ${text(j)}`).join(' ')}`;
  }
  return null;
}
/** "Sarie job pls", asked by sarie: only the word job is left. */
export const jobOnly = ({ d, o, h, me }: Asked): Topic | null => (me && !h.mate && !h.call && !h.things.length && !THEIRS.test(h.t) && (JOB.test(h.t) && !!agentSaid({ d, h }) && agentSaid({ d, h }) === o.jobs.find((j) => j.player === me)?.agent
  || /^ (?:what is |tell |give |show )?(?:me |my )+(?:job|role|part|task)(?: (?:on|for|in))?(?: the)?(?: attack| defence)? $/.test(h.t))
  ? h.side === 'attack' ? 'job_attack' : h.side === 'defend' ? 'job_defence' : 'job_all' : null);
