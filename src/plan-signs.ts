// When somebody reports the very thing a call of the match plan waits for, Boo says so: "that is the sign of call 2".
// Without this, the plan and the round helper never meet: "Alarmbot at C Lobby" was only one more ability near C.
import { listen } from './boo-words.ts';
import type { MapData } from './data.ts';
import { splitDo, splitLead, type Ours } from './match-plan.ts';
import type { Orders } from './player-side.ts';

/** The answer for a report that is a call's sign, or null. A question is never a report. */
export function signOf(d: MapData, o: Orders, said: string, me = ''): string | null {
  if (said.includes('?') || /^\W*(?:who|what|where|when|why|how|which|do|does|did|can|should|is|are|will)\b/i.test(said)) return null;
  const h = listen(d, o, said, me), places = d.maps[o.map].places, no = /\b(?:no|not|without|didnt|isnt|nothing|never)\b/.test(h.t);
  const five: Ours[] = o.jobs.map((j) => ({ player: j.player, name: j.name, agent: j.agent, type: null })) as unknown as Ours[];
  const near = (place: number) => h.spots.includes(place) || (!!h.letter && places[place]?.name.startsWith(`${h.letter} `));
  for (const [i, c] of o.calls.entries()) {
    if (!c.title.trim() || !c.habit) continue;
    const l = c.habit.replace(/^(?:seen|many)\|/, '').split('|');
    if (l.length !== 7) continue;
    const usual = l[0] === 'usual', side = usual ? l[4] : l[2], player = usual ? l[5] : l[3];
    // A habit of their defence is no sign in a round where they attack.
    if (o.board && o.board.side !== side) continue;
    let hit = false;
    if (usual && l[3] === 'op') hit = /\bop\b/.test(h.t) && (h.foe === player || !h.foe);
    else if (usual && l[3] === 'stand') { const at = places.findIndex((p) => p.name === o.people?.find((x) => x.kind === 'stand' && x.player === player && x.agent === l[6] && x.side === side)?.what);
      hit = h.foe === player && at >= 0 && near(at); }
    else if (!usual) hit = h.things.includes(l[5]) && (near(+l[6]) || (!h.spots.length && !h.letter && (h.foe === player || h.agent === l[4])));
    if (!hit) continue;
    const [we, ifNot] = splitDo(c.detail), [lead, rest] = splitLead(five, we), body = rest.trim().split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
    return no ? ifNot ? `That is the "if not" of call ${i + 1}: ${ifNot}` : null
      : `That is the sign of call ${i + 1}${lead ? `, ${lead.name} leads` : ''}: ${body}`;
  }
  return null;
}

/** True when the words were read as facts of the round and are no question: then the plan stays out of it. */
export const isReport = (said: string, heard: string[]): boolean => !said.includes('?') && !/\b(?:who|whos|what|whats|where|when|why|how|which|should|do i|do we|can we|can i)\b/i.test(said.replace(/[’']/g, ''))
  && heard.some((x) => /of them near|^Nobody near|abilit(?:y|ies) near|of us, \d of them$|^Spike down/.test(x));

/** When the clock reaches the time that a call names ("Go with 50 seconds left"), Boo says so once. `before` and `now` are seconds since the start. */
export function clockDue(o: Orders, before: number | null, now: number | null): string {
  if (now === null) return '';
  const left = 100 - now, was = before === null ? 101 : 100 - before;
  const due = o.calls.flatMap((c, i) => { const we = splitDo(c.detail)[0], m = we.match(/\b(Go|Switch) with (\d+) seconds left/), site = we.match(/\b[A-C] Site\b/g);
    return m && +m[2] >= left && +m[2] < was ? [{ n: i + 1, go: m[1] === 'Go', at: +m[2], site: m[1] === 'Go' ? site?.at(-1) : site?.[0] }] : []; }).sort((a, b) => a.at - b.at)[0];
  return due ? `${left} seconds left. Call ${due.n} says ${due.go ? `go${due.site ? ` to ${due.site}` : ''} now at the latest` : `switch${due.site ? ` to ${due.site}` : ''} by now`}.` : '';
}
