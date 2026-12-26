// The lines a voice reads during a practice round.
import type { Line } from './round.ts';

export type Said = { text: string; loud: boolean; who: 'foe' | 'us' | 'boo' | 'meet' };

/** Names like Jazzyk1ns are read as letters, not numbers. */
export const readable = (s: string) => s.replace(
  /(?<=[a-z])[0134](?=[a-z])/gi,
  (c) => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a' })[c]!
);

/** What to say for everything after `from` up to `to`. Set-ups at the very start are counted, not listed: six at once would take too long. */
export function callouts(log: Line[], from: number, to: number): Said[] {
  const now = log.filter((l) => l.t > from && l.t <= to),
    start = now.filter((l) => l.t === 0 && !l.boo),
    out: Said[] = [];
  if (from < 0) {
    const n = start.filter((l) => l.foe).length;
    out.push({
      text: `Round start. The opponent sets up ${n} ${n === 1 ? 'ability' : 'abilities'}.`,
      loud: true,
      who: 'meet'
    });
  }
  for (const l of now) if (!start.includes(l)) out.push({
    text: readable(`${l.boo ? 'Boo! ' : ''}${l.text.replace(
      ': ',
      ', '
    )}${l.boo ? '. A rare play!' : ''}`),
    loud: l.boo,
    who: l.boo ? 'boo' : l.foe === null ? 'meet' : l.foe ? 'foe' : 'us'
  });
  return out;
}
