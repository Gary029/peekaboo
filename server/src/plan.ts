// Checks that a saved plan has the right shape.
export type Card = { kind: 'stop' | 'hide' | 'rehearse' | 'job' | 'spot'; title: string; detail: string; habit: string };
export type PlanInput = { title: string; opponent: string; map: string; notes: string; cards: Card[] };

export class BadInput extends Error {}

/** Three calls, one habit of ours, one drill, five jobs, and four spots and a way in for each call. */
const MAX_CARDS = 25;
const KINDS = ['stop', 'hide', 'rehearse', 'job', 'spot'];

function text(v: unknown, name: string, max: number, min = 0): string {
  if (v === undefined && min === 0) return '';
  // PostgreSQL cannot store a zero character, so refuse it here with a clear message.
  if (typeof v !== 'string' || v.includes('\0')) throw new BadInput(`${name} must be text`);
  const s = v.trim(), length = [...s].length;
  if (length < min || length > max) throw new BadInput(`${name} must be ${min} to ${max} characters`);
  return s;
}

export function readPlan(body: unknown): PlanInput {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new BadInput('Send a plan');
  const b = body as Record<string, unknown>, cards = b.cards ?? [];
  if (!Array.isArray(cards) || cards.length > MAX_CARDS) throw new BadInput(`A plan has at most ${MAX_CARDS} cards`);
  return {
    title: text(b.title, 'title', 120, 1),
    opponent: text(b.opponent, 'opponent', 80),
    map: text(b.map, 'map', 40),
    notes: text(b.notes, 'notes', 4000),
    cards: cards.map((c) => {
      if (typeof c !== 'object' || c === null || !KINDS.includes(c.kind)) throw new BadInput(
        'Card kind must be stop, hide, rehearse, job or spot');
      return {
        kind: c.kind,
        title: text(c.title, 'card title', 120, 1),
        detail: text(c.detail, 'card detail', 600),
        habit: text(c.habit, 'card habit', 200)
      };
    }),
  };
}
