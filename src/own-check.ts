// Were Peekaboo's answers right in the rounds a coach added? Pure functions; the rounds never leave the browser.
import type { Signs } from '../pipeline/live.ts';
import type { BotTeam } from './bots.ts';
import { findHabits, type Habit } from './cards.ts';
import type { MapData } from './data.ts';
import { ASKED, CLEAR, lettersFor, nowLikely } from './live-logic.ts';
import { verdict, type Uses, type Verdict } from './look-back-logic.ts';
import type { Note } from './own-rounds.ts';
import { ask, partsOf, RECENT, STAND_FOR, standKey, type SiteModel } from './site-model.ts';

/** What Boo would have said at one second. `site` is null when it was still open; `seen` is false when there was no sign yet. */
export type Said = { t: number; seen: boolean; site: string | null; share: number; right: boolean };
export type SiteRound = {
  id: string;
  date: string;
  map: string;
  round: string;
  attackers: string;
  plant: [site: string, second: number];
  said: Said[]
};
export type SiteCheck = { rounds: SiteRound[]; named: number; right: number; open: number; blind: number };
const letterAt = (
  d: MapData,
  map: string,
  place: number,
  letters: string[]
) => letters.find((l) => d.maps[map].places[place].name.startsWith(`${l} `)) ?? null;

/** Asks Boo at the same seconds as our own test, with only what was noted by then, and compares the answer with the noted plant. */
export function checkSites(
  notes: Note[],
  d: MapData,
  model: SiteModel | null,
  tables: Record<string, Record<string, Signs>>,
  crowds?: Record<string, Record<string, Signs>>
): SiteCheck {
  const rounds = [...Map.groupBy(notes, (n) => n.key)].flatMap(([id, list]): SiteRound[] => {
    const plant = list.find((n) => n.plant)?.plant, attack = list.find((n) => n.side === 'attack');
    if (!plant || !attack) return [];
    const { map } = attack,
      letters = lettersFor(d, map),
      at = list.map((n) => ({ ...n, letter: letterAt(d, map, n.place, letters) })).filter((n) => n.letter && n.second
        >= 0);
    const said = ASKED.filter((t) => t < plant[1]).map((t): Said => {
      const signs = letters.map((l) => {
        const here = at.filter((n) => n.letter === l && n.second <= t),
          uses = here.filter((n) => n.side === 'attack' && n.ability),
          many = (u: typeof uses) => new Set(u.map((n) => `${n.player}|${n.ability}`)).size,
          dead = here.filter((n) => n.died);
        return {
          near: many(uses),
          recent: many(uses.filter((n) => n.second > t - RECENT)),
          attackers: dead.filter((n) => n.side === 'attack').length,
          defenders: dead.filter((n) => n.side === 'defend').length
        };
      });
      // Where each attacker was noted last, if that was a moment ago and they were still alive.
      const last = new Map<string, (typeof list)[number]>();
      for (const n of list) if (n.side === 'attack' && n.second <= t && (last.get(n.player)?.second ?? -Infinity)
        <= n.second) last.set(n.player, n);
      const stand = letters.map((l) => [...last.values()].filter((n) => !n.died && t - n.second <= STAND_FOR
        && letterAt(d, map, n.place, letters) === l).length), told = stand.some((n) => n) ? stand : null;
      const look = model?.[map]?.[t],
        seen = !!told || signs.some((s) => s.near || (look && (s.attackers || s.defenders)));
      if (!seen) return { t, seen: false, site: null, share: 0, right: false };
      let site = '', share = 0;
      if (look) {
        const { p } = ask(look, signs.flatMap(partsOf), told);
        share = Math.max(...p);
        site = look.letters[p.indexOf(share)];
      } else {
        const key = told && standKey(told, letters),
          l = (key ? nowLikely(crowds?.[map], key, letters, t) : null) ?? nowLikely(
            tables[map],
            signs.map((s) => Math.min(3, s.near)).join(''),
            letters,
            t
          );
        if (l) {
          share = l.share;
          site = l.site;
        }
      }
      return share >= CLEAR ? { t, seen: true, site, share, right: site === plant[0] } : {
        t,
        seen: true,
        site: null,
        share,
        right: false
      };
    });
    return [{ id, date: attack.date, map, round: attack.round, attackers: attack.name, plant, said }];
  });
  const all = rounds.flatMap((r) => r.said), named = all.filter((s) => s.site);
  return {
    rounds,
    named: named.length,
    right: named.filter((s) => s.right).length,
    open: all.filter((s) => s.seen && !s.site).length,
    blind: all.filter((s) => !s.seen).length
  };
}

export type HabitCheck = { habit: Habit; after: Uses | null; word: Verdict };

/** The habits Peekaboo listed without these rounds, next to what the players did in them. */
export function checkHabits(published: MapData, own: BotTeam[]): HabitCheck[] {
  const spots = new Set(own.filter((o) => published.teams[o.team]).map((o) => `${o.team}|${o.map}`));
  return [...spots].flatMap((k) => {
    const [team, map] = k.split('|');
    return findHabits(published, team, map);
  }).map((habit) => {
    const played = new Set<string>(), used = new Set<string>();
    for (const o of own) if (o.team === habit.team && o.map === habit.map && o.side === habit.side) for (const m of
      o.matches) for (const s of m.samples ?? []) {
        if (s.player !== habit.player || s.agent !== habit.agent) continue;
        const id = `${m.id}|${s.round}`;
        played.add(id);
        if (s.uses.some((u) => u.ability === habit.ability && published.maps[habit.map].near[u.cell]
          === habit.place)) used.add(id);
      }
    const after = played.size ? { uses: used.size, rounds: played.size } : null;
    return {
      habit,
      after,
      word: verdict({
        before: { uses: habit.n, rounds: habit.rounds, matches: habit.played, seen: habit.games },
        others: habit.usual,
        after
      })
    };
  });
}
