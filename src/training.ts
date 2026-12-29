// Training: Boo reads the opponent's round aloud to the teammates who copy them. Each move comes up about as often as it did in real rounds,
// so the habit is mixed with rounds without it.
import type { LiveData, Move } from '../pipeline/live.ts';
import { nice } from './cards.ts';
import type { MapData, UsualLine, UsualPerson } from './data.ts';
import { operatorSpot } from './way-in.ts';

export const TRIES = 10, ENOUGH_GOOD = 7, MOST = 8;
export type Line = { t: number; player: string; text: string };
export type Script = { lines: Line[]; site: string | null };

/** The same number always gives the same round, so a try can be repeated. */
export function random(seed: number) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** After a try: what the script showed, and which line of each call it made right. */
export function afterTry(d: MapData, map: string, s: Script, calls: { title: string; detail: string; habit?: string }[], side: 'attack' | 'defend'): string[] {
  const out = [`The script had: ${s.lines.length ? s.lines.slice(0, 4).map((l) => l.text).join('; ') : 'nothing special'}${s.lines.length > 4 ? ', and more' : ''}.`];
  calls.forEach((c, i) => {
    const l = (c.habit ?? '').replace(/^(?:seen|many)\|/, '').split('|');
    if (l.length !== 7 || l[0] === 'usual' || l[2] !== side) return;
    const name = d.players[l[3]] ?? l[3], what = `${name}: ${nice(l[5])} at ${d.maps[map].places[+l[6]]?.name}`, came = s.lines.some((x) => x.text === what), ifNot = c.detail.split('\n')[1] ?? '';
    out.push(came ? `Call ${i + 1}: ${name}'s ${nice(l[5])} came, so the call was right as it is written.` : `Call ${i + 1}: ${name}'s ${nice(l[5])} did not come.${ifNot ? ` The right line was: "${ifNot.replace(/^If (?:it does )?not(?: come)?: ?/i, '')}"` : ''}`);
  });
  return out;
}

/** One agent for each player: the one with the most rounds here. */
export function castOf(moves: Move[]): Map<string, string> {
  const best = new Map<string, Move>();
  for (const m of moves) if ((best.get(m.player)?.rounds ?? 0) < m.rounds) best.set(m.player, m);
  return new Map([...best].map(([p, m]) => [p, m.agent]));
}

export function script(
  d: MapData,
  live: LiveData,
  sites: UsualLine[],
  team: string,
  map: string,
  side: 'attack' | 'defend',
  seed: number,
  /** Our calls and their habits: the script must hold what we train against. */ focus: { calls: string[]; people: UsualPerson[] } = { calls: [], people: [] }
): Script {
  const r = random(seed),
    all = live.moves[`${team}|${map}|${side}`] ?? [],
    cast = castOf(all),
    lines: Line[] = [], must = new Set<Line>();
  // The agent that a call is about counts more than the usual one.
  const about = focus.calls.map((c) => c.replace(/^(?:seen|many)\|/, '').split('|')).filter((l) => l.length === 7);
  for (const l of about) if (l[0] === 'usual' ? l[4] === side : l[2] === side) cast.set(l[0] === 'usual' ? l[5] : l[3], l[0] === 'usual' ? l[6] : l[4]);
  const mine = all.filter((m) => cast.get(m.player) === m.agent);
  for (let i = 0; i < 3; i++) r();
  for (const m of mine) {
    const yes = r() < m.n / m.rounds,
      u = r(),
      t = u < 0.5 ? m.t[0] + 2 * u * (m.t[1] - m.t[0]) : m.t[1] + (2 * u - 1) * (m.t[2] - m.t[1]);
    if (yes) lines.push({
      t: Math.round(t),
      player: m.player,
      text: `${d.players[m.player] ?? m.player}: ${nice(m.ability)} at ${d.maps[map].places[m.place].name}`
    });
  }
  // A start or an Operator is a habit too, and no ability shows it. The ones that a call is about always stay in the script.
  const called = (p: UsualPerson) => about.some((l) => l[0] === 'usual' && l[3] === p.kind && l[5] === p.player && l[6] === p.agent);
  for (const p of focus.people) {
    if (p.side !== side || (p.kind !== 'op' && p.kind !== 'stand') || cast.get(p.player) !== p.agent || r() >= p.n / p.rounds) continue;
    const l = ['usual', '', '', p.kind];
    const at = l[3] === 'op' ? operatorSpot(d, team, map, p) : null, place = l[3] === 'stand' ? p.what : at === null ? '' : d.maps[map].places[at].name,
      line = { t: 0, player: p.player, text: `${d.players[p.player] ?? p.player}: ${l[3] === 'op' ? 'Operator' : 'Start here'}${place ? ` at ${place}` : ''}` };
    lines.unshift(line); if (called(p)) must.add(line);
  }
  const total = sites.reduce((n, s) => n + s.n, 0), letters = new Set(d.maps[map].places.filter((p) => p.kind === 'site').map((p) => p.name[0]));
  let site: string | null = null, x = r() * total;
  if (side === 'attack') for (const s of sites) {
    x -= s.n;
    if (x < 0) {
      site = s.what;
      break;
    }
  }
  // One player cannot be in two places at once, and most abilities come once in a round: each one is read out once.
  // On the way to a site, a late ability at another site would send the copying side two ways.
  const said = new Set<string>(), fits = lines.sort((a, b) => a.t - b.t).filter((l) => { const [who, where] = l.text.split(' at '), key = who;
    if (said.has(key) || lines.some((x) => x !== l && x.player === l.player && x.t === l.t && said.has(x.text.split(' at ')[0]) && x.text.split(' at ')[1] !== where)) return false;
    if (site && l.t > 15 && /^[A-C] /.test(where) && letters.has(where[0]) && where[0] !== site[0]) return false;
    said.add(key);
    return true; });
  // A person can only follow so many calls, so the least common ones are left out.
  const kept = fits.length > MOST
    ? [...fits.filter((l) => must.has(l)), ...fits.filter((l) => l.t > 5)].concat(fits.filter((l) => l.t <= 5 && !must.has(l))).slice(0, MOST)
    : fits;
  return { lines: kept.sort((a, b) => a.t - b.t || a.player.localeCompare(b.player)), site };
}
