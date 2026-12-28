// The counts behind the match plan and the live helper: which site follows early signs, who wins with how many alive, past meetings,
// and what each opponent does with timing. Pure functions. Only counts are published.
import type { LookCount, OpenCount, SiteCount } from '../src/site-choice.ts';
import { cellOf, turn } from './map-counts.ts';
import { hideFew } from '../src/last-match.ts';
import { ASKED } from '../src/live-logic.ts';
import { siteOf, type PistolInput, type PistolMap } from './pistol.ts';
import type { Round } from './types.ts';

export const CAP = 3;
/** The site a place belongs to, from its name: "A Lobby" is A. Null for the middle and the spawns. */
export const letterOf = (place: string, letters: string[]) => letters.find((l) => place.startsWith(`${l} `)) ?? null;
export const lettersOf = (m: { places: { name: string; kind: string }[] }) => m.places.filter((p) => p.kind
  === 'site').map((p) => p.name[0]).sort();
type Use = { t: number; key: string; letter: string };
export type LiveRound = {
  game: string;
  date: string;
  team: string;
  map: string;
  site: string | null;
  plant: number | null;
  end: number | null;
  uses: Use[]
};

export function liveRound(r: Round, m: PistolMap): LiveRound {
  const letters = lettersOf(m), site = siteOf(r, m);
  const uses = r.casts.flatMap((c) => {
    if (c.team !== r.attack.team || !c.ability || c.t < 0 || (r.end !== null && c.t > r.end)) return [];
    const k = cellOf(turn(c), m),
      letter = k === null || m.near[k] < 0 ? null : letterOf(m.places[m.near[k]].name, letters);
    return letter ? [{ t: c.t, key: `${c.player}|${c.ability}`, letter }] : [];
  }).sort((a, b) => a.t - b.t);
  return {
    game: r.game,
    date: r.date,
    team: r.attack.team,
    map: r.map,
    site: site && site[0],
    plant: site ? r.plant!.t : null,
    end: r.end,
    uses
  };
}

/** Every state a round went through before the plant, each once: how many different abilities near each site so far, up to CAP. "20" is two near A and none near B.
 *  Nothing is left out for being close to the plant, because nobody knows that moment during the round. `until` stops at a second in the round. */
export function statesOf(r: LiveRound, letters: string[], until = Infinity): string[] {
  const seen = new Map(letters.map((l) => [l, new Set<string>()])), out = new Set<string>();
  for (const u of r.uses) {
    if (u.t > until || (r.plant !== null && u.t > r.plant)) break;
    seen.get(u.letter)!.add(u.key);
    out.add(letters.map((l) => Math.min(CAP, seen.get(l)!.size)).join(''));
  }
  return [...out];
}

/** The states a person could ask about: what was true at every fifth second while the spike was not down. A state that lasted one second is left out,
 *  and each state counts once a round. */
export const LOOKS = Array.from({ length: 19 }, (_, i) => 5 + 5 * i);
export const heldStates = (r: LiveRound, letters: string[]): string[] => [
  ...new Set(LOOKS.flatMap((t) => (r.plant !== null && r.plant <= t) || (r.end !== null && r.end <= t)
    ? []
    : statesOf(r, letters, t).slice(-1)))
];
/** state → site → rounds. `-` counts rounds without a plant. */
export type Signs = Record<string, Record<string, number>>;

export function countSigns(rounds: LiveRound[], letters: string[]): Signs {
  const out: Signs = {};
  for (const r of rounds) for (const s of heldStates(r, letters)) {
    const at = (out[s] ??= {}), k = r.site ?? '-';
    at[k] = (at[k] ?? 0) + 1;
  }
  return out;
}

/** The same signs mean less or more at another second, so each look has its own table: what was true then, if the spike was not down. */
export function countLooks(rounds: LiveRound[], letters: string[]): Record<string, Signs> {
  return Object.fromEntries(ASKED.map((at) => {
    const out: Signs = {};
    for (const r of rounds) {
      if ((r.plant !== null && r.plant <= at) || (r.end !== null && r.end <= at)) continue;
      const s = statesOf(r, letters, at).at(-1);
      if (!s) continue;
      const row = (out[s] ??= {}), k = r.site ?? '-';
      row[k] = (row[k] ?? 0) + 1;
    }
    return [at, out];
  }));
}

/** "attackers v defenders alive" → [rounds, won by attackers], before the plant and after it. Each state counts once a round. */
export type Alive = Record<'before' | 'after', Record<string, [rounds: number, attackers: number]>>;

export function countAlive(rounds: Round[]): Alive {
  const out: Alive = { before: {}, after: {} };
  for (const r of rounds) {
    if (!r.winner || r.end === null) continue;
    const dead = { [r.attack.team]: new Set<string>(), [r.defend.team]: new Set<string>() }, seen = new Set<string>();
    const note = (when: keyof Alive) => {
      const k = `${5 - dead[r.attack.team].size}v${5 - dead[r.defend.team].size}`,
        id = when + k;
      if (seen.has(id) || k.includes('-') || k.includes('0')) return;
      seen.add(id);
      const s = (out[when][k] ??= [0, 0]);
      s[0]++;
      s[1] += Number(r.winner === r.attack.team);
    };
    let planted = false;
    note('before');
    for (const k of r.kills.filter((x) => x.t >= 0 && x.t <= r.end!).sort((a, b) => a.t - b.t)) {
      if (!planted && r.plant && k.t > r.plant.t) {
        planted = true;
        note('after');
      }
      if (k.victimTeam && k.victim) dead[k.victimTeam]?.add(k.victim);
      note(planted ? 'after' : 'before');
    }
    if (!planted && r.plant && r.plant.t <= r.end) note('after');
  }
  return out;
}

export type Meeting = {
  date: string;
  map: string;
  us: number;
  them: number;
  attack: [won: number, rounds: number];
  defend: [won: number, rounds: number]
};

/** Past games between us and them, newest first. */
export function meetings(rounds: Round[], us: string, them: string): Meeting[] {
  const both = rounds.filter((r) => r.winner && [r.attack.team, r.defend.team].includes(us) && [
    r.attack.team,
    r.defend.team
  ].includes(them));
  return [...Map.groupBy(both, (r) => `${r.game}|${r.session}`).values()].map((l) => {
    const side = (k: 'attack' | 'defend'): [number, number] => {
      const s = l.filter((r) => r[k].team === us);
      return [s.filter((r) => r.winner === us).length, s.length];
    };
    return {
      date: l.reduce((a, r) => (r.date < a ? r.date : a), l[0].date).slice(0, 10),
      map: l[0].map,
      us: l.filter((r) => r.winner === us).length,
      them: l.filter((r) => r.winner === them).length,
      attack: side('attack'),
      defend: side('defend')
    };
  }).sort((a, b) => b.date.localeCompare(a.date));
}

/** What a player uses, where and when. `t`: middle half of the times, in seconds. `vs`: the same against us, null for 1 to 4 because that is one or two matches. */
export type Move = {
  player: string;
  agent: string;
  ability: string;
  place: number;
  n: number;
  rounds: number;
  t: [number, number, number];
  vs: [n: number | null, rounds: number];
  /** Only for a wall or a smoke on their defence: in how many of the `n` rounds none of them stood at that place 20 seconds in. Left out when either part is small. */
  alone?: number;
  /** Beside `alone`: their living players near each site at that second, added up, in the rounds with it (`up`) and in their other rounds (`down`). */
  posts?: { up: number[]; down: number[]; rounds: [up: number, down: number] }
};
export const MOVE_ROUNDS = 8, MOVE_SHARE = 0.25;

export function movesOf(
  rounds: Round[],
  m: PistolMap,
  team: string,
  side: 'attack' | 'defend',
  lineup: string[],
  us: string,
  fives: PistolInput['fives']
): Move[] {
  const played = new Map<string, [number, number]>(), uses = new Map<string, { t: number[]; vs: number }>();
  for (const r of rounds.filter((x) => x[side].team === team)) {
    const vs = Number(r[side === 'attack' ? 'defend' : 'attack'].team === us);
    for (const [p, agent] of fives.get(`${r.game}|${team}`) ?? []) {
      if (!lineup.includes(p) || !agent) continue;
      const who = `${p}|${agent}`, n = played.get(who) ?? [0, 0];
      n[0]++;
      n[1] += vs;
      played.set(who, n);
      const first = new Map<string, number>();
      for (const c of r.casts) if (c.player === p && c.team === team && c.ability && (r.end === null || c.t <= r.end)) {
        const k = cellOf(turn(c), m);
        if (k === null || m.near[k] < 0) continue;
        const id = `${who}|${c.ability}|${m.near[k]}`;
        first.set(id, Math.min(first.get(id) ?? Infinity, c.t));
      }
      for (const [id, t] of first) {
        const u = uses.get(id) ?? { t: [], vs: 0 };
        u.t.push(Math.max(0, t));
        u.vs += vs;
        uses.set(id, u);
      }
    }
  }
  return [...uses].flatMap(([id, u]) => {
    const [player, agent, ability, place] = id.split('|'), [all, vs] = played.get(`${player}|${agent}`)!;
    if (all < MOVE_ROUNDS || u.t.length / all < MOVE_SHARE) return [];
    const t = u.t.sort((a, b) => a - b), q = (p: number) => Math.round(t[Math.floor(p * (t.length - 1))]);
    return [
      {
        player,
        agent,
        ability,
        place: Number(place),
        n: t.length,
        rounds: all,
        t: [q(0.25), q(0.5), q(0.75)] as [number, number, number],
        vs: [hideFew(u.vs), vs] as [number | null, number]
      }
    ];
  }).sort((a, b) => b.n / b.rounds - a.n / a.rounds);
}

export type LiveData = {
  signs: Record<string, Record<string, Signs>>;
  /** The same by where the attackers stand. */ stand?: Record<string, Record<string, Signs>>;
  /** For each map and site: how attackers did there when they went together. */ sites?: Record<string, Record<string, SiteCount>>;
  /** For all maps: how set-ups at a site changed that. */ look?: LookCount;
  /** "team|map": how often each site had one defender or nobody early, with at least four of today's five. Small numbers are left out. */ open?: Record<string, OpenCount>;
  teams: Record<string, Signs>;
  alive: Alive;
  meetings: Record<string, Meeting[]>;
  moves: Record<string, Move[]>;
  agents: Record<string, [agent: string, games: number][]>
};
