// A saved plan, and which copy to open when the browser and the server both have one.
import type { Card } from './cards.ts';

export type Plan = { title: string; opponent: string; map: string; notes: string; cards: Card[] };
/** What this browser remembers. Only plans on the server have a `version`; only plans made here have a `key` to change them. */
export type Saved = Plan & { id: string; key?: string; version?: number; /** Changed here while the server did not answer. */ unsent?: true };

export const only = ({ title, opponent, map, notes, cards }: Plan): Plan => ({ title, opponent, map, notes, cards });

/** The server's plan, unless this browser still has changes that never reached it. When somebody saved a newer version since, ours is `kept` as a plan of its own. */
export function choose(here: Saved | undefined, plan: Saved): { plan: Saved; kept?: Saved } {
  if (!here?.unsent) return { plan };
  return here.version === plan.version ? { plan: here }
    : { plan, kept: { ...only(here), title: `${here.title.slice(0, 100)} (my copy)`, id: `local-${crypto.randomUUID()}` } };
}
