// Pure post-plant counts. Input rounds and roster/event coverage are private; only the returned totals are publishable.
import { blended } from '../src/cards.ts';
import { cellOf, turn } from './map-counts.ts';
import { PLACES } from './places.ts';
import type { Point } from './types.ts';
import type {
  SparseAbility,
  SpikeAbility,
  SpikeData,
  SpikeInput,
  SpikeMap,
  SpikeRound,
  Tally,
  TeamSide
} from './spike-types.ts';

export const MAX_PLANT = 104; // The 100 s clock can expire during the four-second plant action.
export const roundKey = (series: string, game: string, session: number, round: number) => JSON.stringify([
  series,
  game,
  session,
  round
]);
const empty = (): Tally => ({ plants: 0, wins: 0 });
const sideEmpty = (): TeamSide => ({ rounds: 0, ...empty(), sites: {} });
const add = (t: Tally, win: boolean) => {
  t.plants++;
  t.wins += Number(win);
};
const key = (...parts: string[]) => JSON.stringify(parts);
export const siteOf = (map: string, p: Point) => PLACES[map].filter((x) => x.kind === 'site').reduce((a, b) =>
  Math.hypot(b.x - p.x, b.y - p.y) < Math.hypot(a.x - p.x, a.y - p.y) ? b : a).name;

export function validPlant({ round: r, plants }: SpikeRound, shape: SpikeMap) {
  const p = r.plant;
  return plants === 1 && !!p && Number.isFinite(p.t) && Number.isFinite(p.x) && Number.isFinite(p.y) && p.t >= 0 && p.t
    <= MAX_PLANT &&
    r.end !== null && Number.isFinite(r.end) && r.end >= 0 && p.t <= r.end && cellOf(turn(p), shape) !== null;
}

/** Every count in a compact table. Zeros are kept only for abilities the screen can show, because only those are added up over sites. */
export function packAbilities(data: SpikeData): SpikeData {
  const table: Record<string, SparseAbility[]> = {},
    shown = new Set([
      ...Map.groupBy(
        data.abilities,
        (a) => key(a.team, a.map, a.side, a.player, a.agent, a.ability)
      )
    ].filter(([, rs]) => rs.reduce((n, r) => n + r.n, 0) >= 5 && rs.some((r) => r.games >= 2)).map(([k]) => k));
  for (const a of data.abilities) if (a.n || shown.has(key(a.team, a.map, a.side, a.player, a.agent, a.ability)))
    (table[key(a.team, a.map, a.side, a.player, a.agent)] ??= []).push([
      a.site,
      a.ability,
      a.n,
      a.games,
      a.rounds,
      a.otherN,
      a.others,
      a.place,
      a.placeN,
      a.habit
    ]);
  return { ...data, abilities: [], sparseAbilities: table };
}

/** Restores the count table without access to match data. The screen uses the same function. */
export { allRows as unpackAbilities } from '../src/spike-logic.ts';
type Use = { n: number; games: Set<string>; places: Map<string, number> };

/** Rosters are per round. Missing duplicate coverage, end time, or roster is never assumed to be complete. */
export function countSpike(input: SpikeInput): SpikeData {
  const out: SpikeData = {
    all: {},
    teams: {},
    abilities: [],
    invalid: {
      duplicatePlants: 0,
      duplicateUnknown: 0,
      negativePlant: 0,
      latePlant: 0,
      afterEndPlant: 0,
      invalidPlant: 0,
      unknownEnd: 0,
      afterEndUses: 0,
      missingRoster: 0,
      outsideGrid: 0
    }
  };
  const leagueBase = new Map<string, number>(),
    teamBase = new Map<string, number>(),
    ownBase = new Map<string, number>();
  const leagueUse = new Map<string, number>(), teamUse = new Map<string, number>(), ownUse = new Map<string, Use>();
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const { round: r, plants, roster } of input.rounds) {
    const shape = input.maps[r.map];
    if (!shape || !PLACES[r.map] || !r.attack.team || !r.defend.team || r.attack.team === r.defend.team
      || ![r.attack.team, r.defend.team].includes(r.winner ?? '')) continue;
    const selected = (team: string) => {
      const now = input.lineups[team];
      return !!now && [...(input.fives.get(`${r.game}|${team}`) ?? [])].filter((p) => now.includes(p)).length >= 3;
    };
    for (const c of r.casts) if (r.end !== null && Number.isFinite(r.end) && Number.isFinite(c.t) && c.t
      > r.end) out.invalid.afterEndUses++;
    for (const side of ['attack', 'defend'] as const) if (selected(r[side].team)) {
      const t = out.teams[`${r[side].team}|${r.map}`] ??= { attack: sideEmpty(), defend: sideEmpty() };
      t[side].rounds++;
    }
    if (plants === null) {
      out.invalid.duplicateUnknown++;
      continue;
    }
    if (plants > 1) {
      out.invalid.duplicatePlants++;
      continue;
    }
    if (!r.plant) {
      if (plants !== 0) out.invalid.invalidPlant++;
      continue;
    }
    const p = r.plant;
    if (!Number.isFinite(p.t) || !Number.isFinite(p.x) || !Number.isFinite(p.y) || plants !== 1) {
      out.invalid.invalidPlant++;
      continue;
    }
    if (p.t < 0) {
      out.invalid.negativePlant++;
      continue;
    }
    if (p.t > MAX_PLANT) {
      out.invalid.latePlant++;
      continue;
    }
    if (r.end === null || !Number.isFinite(r.end) || r.end < 0) {
      out.invalid.unknownEnd++;
      continue;
    }
    if (p.t > r.end) {
      out.invalid.afterEndPlant++;
      continue;
    }
    const cell = cellOf(turn(p), shape);
    if (cell === null) {
      out.invalid.outsideGrid++;
      continue;
    }
    const site = siteOf(r.map, p), attackWon = r.winner === r.attack.team;
    const all = out.all[r.map] ??= { advantage: {}, sites: {} };
    add(all.sites[site] ??= empty(), attackWon);
    const dead = new Set(r.kills.filter((k) => Number.isFinite(k.t) && k.t >= 0 && k.t <= p.t).map((k) => k.victim));
    const players = roster && Object.entries(roster).filter(([, v]) => v.team === r.attack.team || v.team
      === r.defend.team);
    const complete = !!players && ['attack', 'defend'].every((side) => players.filter(([, v]) => v.team
      === r[side as 'attack' | 'defend'].team).length === 5);
    if (!complete) out.invalid.missingRoster++;
    else {
      const alive = (team: string) => players!.filter(([id, v]) => v.team === team && !dead.has(id)).length;
      add(all.advantage[String(alive(r.attack.team) - alive(r.defend.team))] ??= empty(), attackWon);
    }
    for (const side of ['attack', 'defend'] as const) {
      const team = r[side].team, mine = selected(team), won = r.winner === team;
      if (mine) {
        const t = out.teams[`${team}|${r.map}`][side];
        add(t, won);
        add(t.sites[site] ??= empty(), won);
        if (side === 'attack') {
          const step = String(Math.floor(p.t / 5) * 5), times = (t.times ??= {});
          add((times[site] ??= {})[step] ??= empty(), won);
          const cells = t.cells ??= {};
          cells[cell] = (cells[cell] ?? 0) + 1;
        }
      }
      if (!complete) continue;
      for (const [player, v] of players!) {
        if (v.team !== team || !v.agent || dead.has(player)) continue;
        const base = key(r.map, side, v.agent, site),
          teamB = key(team, r.map, side, v.agent, site),
          ownB = key(team, r.map, side, player, v.agent, site);
        bump(leagueBase, base);
        bump(teamBase, teamB);
        const own = mine && input.lineups[team].includes(player);
        if (own) bump(ownBase, ownB);
        const casts = r.casts.filter((c) => c.team === team && c.player === player && c.agent === v.agent && c.ability
          && Number.isFinite(c.t) && c.t > p.t && c.t <= r.end!);
        for (const [ability, uses] of Map.groupBy(casts, (c) => c.ability)) {
          bump(leagueUse, key(r.map, side, v.agent, site, ability));
          bump(teamUse, key(team, r.map, side, v.agent, site, ability));
          if (!own) continue;
          const k = key(team, r.map, side, player, v.agent, site, ability),
            u = ownUse.get(k) ?? { n: 0, games: new Set<string>(), places: new Map<string, number>() };
          u.n++;
          u.games.add(`${r.series}|${r.game}|${r.session}`);
          const places = new Set<string>();
          for (const c of uses) {
            const cell = cellOf(turn(c), shape),
              place = cell === null ? null : shape.places[shape.near[cell]]?.name;
            if (place) places.add(place);
          }
          for (const place of places) u.places.set(place, (u.places.get(place) ?? 0) + 1);
          ownUse.set(k, u);
        }
      }
    }
  }
  // A site where the player was alive but never used the ability is a zero, not a gap. Without it, sites cannot be added up.
  const sitesOf = Map.groupBy([...ownBase.keys()].map((k) => JSON.parse(k) as string[]), (k) => key(...k.slice(0, 5)));
  for (const k of [...ownUse.keys()]) {
    const v = JSON.parse(k) as string[];
    for (const b of sitesOf.get(key(...v.slice(0, 5))) ?? []) {
      const z = key(...v.slice(0, 5), b[5], v[6]);
      if (!ownUse.has(z)) ownUse.set(z, { n: 0, games: new Set(), places: new Map() });
    }
  }
  for (const [k, u] of ownUse) {
    const [team, map, side, player, agent, site, ability] = JSON.parse(k) as [string, string, 'attack' | 'defend', string, string, string, string];
    const rounds = ownBase.get(key(team, map, side, player, agent, site)) ?? 0;
    const others = (leagueBase.get(key(map, side, agent, site)) ?? 0) - (teamBase.get(key(team, map, side, agent, site))
      ?? 0);
    const otherN = (leagueUse.get(key(map, side, agent, site, ability)) ?? 0) - (teamUse.get(key(
      team,
      map,
      side,
      agent,
      site,
      ability
    )) ?? 0);
    const usual = others ? otherN / others : 0,
      rate = blended(u.n, rounds, usual),
      place = [...u.places].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    const row: SpikeAbility = {
      team,
      map,
      side,
      player,
      agent,
      ability,
      site,
      n: u.n,
      games: u.games.size,
      rounds,
      otherN,
      others,
      place: place?.[0] ?? null,
      placeN: place?.[1] ?? 0,
      habit: others > 0 && rounds >= 15 && u.games.size >= 2 && rate + 1e-12 >= 0.3 && rate - usual + 1e-12 >= 0.1
    };
    out.abilities.push(row);
  }
  return out;
}
