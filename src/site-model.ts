// A small model for "which site next, if they plant?". It adds up the signs near each site with weights learned from past rounds (multinomial logistic regression).
// The weights are made by `npm run train:site`. The data licence keeps them inside this project, so they are not in the public repository. Without them the app uses the plain counts.
import type { Now } from './live-logic.ts';

export const RECENT = 10, PARTS = 7;
/** One row of weights for each site: PARTS numbers for each site, then a constant. */
export type SiteModel = Record<string, Record<string, { letters: string[]; w: number[][] }>>;
/** What we know about one site: different abilities near it, how many of them in the last 10 seconds, attackers and defenders killed there. */
export type Sign = { near: number; recent: number; attackers: number; defenders: number };
export const partsOf = (s: Sign): number[] => [Math.min(3, s.near) / 3, +(s.near >= 1), +(s.near >= 2), Math.min(3, s.recent) / 3, +(s.recent >= 1), Math.min(2, s.attackers) / 2, Math.min(2, s.defenders) / 2];
const GROUP = ['near', 'near', 'near', 'recent', 'recent', 'attackers', 'defenders'] as const;
export const chances = (w: number[][], x: number[]): number[] => { const z = w.map((r) => r.reduce((s, v, i) => s + v * (i < x.length ? x[i] : 1), 0)), top = Math.max(...z), e = z.map((v) => Math.exp(v - top)), sum = e.reduce((a, b) => a + b, 0); return e.map((v) => v / sum); };

export type Reason = { letter: string; what: (typeof GROUP)[number]; by: number };
export type Guess = { site: string; share: number; rest: [site: string, share: number][]; reasons: Reason[]; at: number };
/** `all`: abilities whose age nobody said count as new too. */
export const signsOf = (now: Now, letters: string[], all = true): Sign[] => letters.map((l) => ({
  near: now.near[l] ?? 0,
  // Without a time, only the last thing that was said counts as recent.
  recent: Math.min(now.near[l] ?? 0, now.seen.reduce((n, s, i) => n + (s.letter === l && (s.sure || all) && (s.t !== null && now.t !== null ? s.t > now.t - RECENT : i === now.seen.length - 1) ? s.n : 0), 0)),
  attackers: now.theirs[l] ?? 0, defenders: now.ours[l] ?? 0,
}));
/** Null when there is no model for the map or nothing was seen. Without a time, the most careful answer is used. */
export function guess(model: SiteModel | null | undefined, map: string, now: Now, letters: string[]): Guess | null {
  const looks = model?.[map], signs = signsOf(now, letters), other = signsOf(now, letters, false); if (!looks || now.side !== 'attack' || signs.every((s) => !s.near && !s.attackers && !s.defenders)) return null;
  // "Two abilities near A" can be old or new. Both are tried, and the more careful answer is given.
  const xs = [signs, other].map((s) => s.flatMap(partsOf)), times = Object.keys(looks).map(Number), use = now.t === null ? times : [times.reduce((a, b) => (Math.abs(b - now.t!) < Math.abs(a - now.t!) ? b : a))];
  return use.flatMap((at) => xs.map((x) => {
    const m = looks[at], p = chances(m.w, x), order = p.map((_, i) => i).sort((a, b) => p[b] - p[a]), [first, second] = order, by = new Map<string, Reason>();
    // How much each sign speaks for the first site against the second one.
    x.forEach((v, i) => { if (!v) return; const letter = m.letters[Math.floor(i / PARTS)], what = GROUP[i % PARTS], k = letter + what, r = by.get(k) ?? { letter, what, by: 0 }; r.by += v * (m.w[first][i] - m.w[second][i]); by.set(k, r); });
    return { site: m.letters[first], share: p[first], rest: order.slice(1).map((i) => [m.letters[i], p[i]] as [string, number]), reasons: [...by.values()].filter((r) => r.by > 0.1).sort((a, b) => b.by - a.by).slice(0, 3), at };
  })).sort((a, b) => a.share - b.share)[0];
}
export const reasonText = (r: Reason) => ({ near: `abilities near ${r.letter} so far`, recent: `new abilities near ${r.letter}`, attackers: `one of them died at ${r.letter}`, defenders: `a defender died at ${r.letter}` })[r.what];
