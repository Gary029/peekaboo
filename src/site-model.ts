// A small model for "which site next, if they plant?". It adds up the signs near each site with weights learned from past rounds (multinomial logistic regression).
// The weights are made by `npm run train:site`. The data licence keeps them inside this project, so they are not in the public repository. Without them the app uses the plain counts.
import type { Now } from './live-logic.ts';

export const RECENT = 10, PARTS = 7;
/** One row of weights for each site: PARTS numbers for each site, then a constant.
 *  `p` is a second set for when somebody told where the attackers stand: the same numbers, then STAND_PARTS for each site, then a constant. */
export type SiteModel = Record<string, Record<string, { letters: string[]; w: number[][]; p?: number[][] }>>;
/** Where the attackers stand is news for only a few seconds. In our test a report from ten seconds ago helped no more than none. */
export const STAND_FOR = 5, STAND_PARTS = 3;
export const standParts = (n: number): number[] => [Math.min(5, n) / 5, +(n >= 2), +(n >= 3)];
/** The attackers near each site, when somebody told it a moment ago. Null when nobody did. */
export const standing = (now: Now, letters: string[]): number[] | null => {
  const n = letters.map((l) => now.stand[l] ?? 0);
  return n.every((v) => !v) || (now.t !== null && now.stoodAt !== null && now.t - now.stoodAt > STAND_FOR) ? null : n;
};
/** "A3": the biggest group is three near A. Null when two sites have the same number. */
export const standKey = (n: number[], letters: string[]): string | null => {
  const top = Math.max(...n);
  return top < 1 || n.filter((v) => v === top).length > 1 ? null : `${letters[n.indexOf(top)]}${Math.min(5, top)}`;
};
/** What we know about one site: different abilities near it, how many of them in the last 10 seconds, attackers and defenders killed there. */
export type Sign = { near: number; recent: number; attackers: number; defenders: number };
export const partsOf = (s: Sign): number[] => [
  Math.min(3, s.near) / 3,
  +(s.near >= 1),
  +(s.near >= 2),
  Math.min(3, s.recent) / 3,
  +(s.recent >= 1),
  Math.min(2, s.attackers) / 2,
  Math.min(2, s.defenders) / 2
];
const GROUP = ['near', 'near', 'near', 'recent', 'recent', 'attackers', 'defenders'] as const;
/** The site and the kind of sign behind one number of a row. */
const signAt = (i: number, letters: string[]) => {
  const own = PARTS * letters.length;
  return i < own ? { letter: letters[Math.floor(i / PARTS)], what: GROUP[i % PARTS] } : {
    letter: letters[Math.floor((i - own) / STAND_PARTS)], what: 'stand' as const
  };
};
/** The answer of one look. With positions the second set of weights is used, if the model has it. */
export const ask = (
  look: { w: number[][]; p?: number[][] },
  signs: number[],
  stand: number[] | null
) => {
  const x = stand && look.p ? [...signs, ...stand.flatMap(standParts)] : signs,
    w = stand && look.p ? look.p : look.w;
  return { x, w, p: chances(w, x) };
};
export const chances = (w: number[][], x: number[]): number[] => {
  const z = w.map((r) => r.reduce((s, v, i) => s + v * (i < x.length ? x[i] : 1), 0)),
    top = Math.max(...z),
    e = z.map((v) => Math.exp(v - top)),
    sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
};

export type Reason = { letter: string; what: (typeof GROUP)[number] | 'stand'; by: number };
export type Guess = {
  site: string;
  share: number;
  rest: [site: string, share: number][];
  reasons: Reason[];
  /** What the model alone said for this site, when the answer is an average. */ alone?: number;
  at: number
};
/** `all`: abilities whose age nobody said count as new too. */
export const signsOf = (now: Now, letters: string[], all = true): Sign[] => letters.map((l) => ({
  near: now.near[l] ?? 0,
  // Without a time, only the last thing that was said counts as recent.
  recent: Math.min(
    now.near[l] ?? 0,
    now.seen.reduce((n, s, i) => n + (s.letter === l && (s.sure || all) && (s.t !== null && now.t !== null ? s.t > now.t
      - RECENT : i === now.seen.length - 1) ? s.n : 0), 0)
  ),
  attackers: now.theirs[l] ?? 0, defenders: now.ours[l] ?? 0,
}));

/** Null when there is no model for the map or nothing was seen. Without a time, the most careful answer is used. */
export function guess(
  model: SiteModel | null | undefined,
  map: string,
  now: Now,
  letters: string[],
  /** Counts for the same moment. The answer is then the average of both: in our test that was about as good as the model alone, and better than the counts. */
  counts?: (at: number) => number[] | null
): Guess | null {
  const looks = model?.[map],
    signs = signsOf(now, letters),
    other = signsOf(now, letters, false),
    stand = standing(now, letters);
  if (!looks || now.side !== 'attack' || (!(stand && Object.values(looks)[0]?.p) && signs.every((s) => !s.near
    && !s.attackers && !s.defenders))) return null;
  // "Two abilities near A" can be old or new. Both are tried, and the more careful answer is given.
  const xs = [signs, other].map((s) => s.flatMap(partsOf)),
    times = Object.keys(looks).map(Number),
    use = now.t === null ? times : [times.reduce((a, b) => (Math.abs(b - now.t!) < Math.abs(a - now.t!) ? b : a))];
  return use.flatMap((at) => xs.map((row) => {
    const m = looks[at], { x, w, p: own } = ask(m, row, stand), c = counts?.(at), p = c ? own.map((v, i) => (v + c[i]) / 2) : own,
      order = p.map((_, i) => i).sort((a, b) => p[b] - p[a]), [first, second] = order,
      by = new Map<string, Reason>();
    // How much each sign speaks for the first site against the second one.
    x.forEach((v, i) => {
      if (!v) return;
      const { letter, what } = signAt(i, m.letters), k = letter + what, r = by.get(k) ?? { letter, what, by: 0 };
      r.by += v * (w[first][i] - w[second][i]);
      by.set(k, r);
    });
    return {
      site: m.letters[first],
      share: p[first],
      rest: order.slice(1).map((i) => [m.letters[i], p[i]] as [string, number]),
      ...(c ? { alone: own[first] } : {}),
      reasons: [...by.values()].filter((r) => r.by > 0.1).sort((a, b) => b.by - a.by).slice(0, 3),
      at
    };
  })).sort((a, b) => a.share - b.share)[0];
}

export const reasonText = (r: Reason) => ({
  stand: `attackers standing near ${r.letter}`,
  near: `abilities near ${r.letter} so far`,
  recent: `new abilities near ${r.letter}`,
  attackers: `one of them died at ${r.letter}`,
  defenders: `a defender died at ${r.letter}`
})[r.what];
