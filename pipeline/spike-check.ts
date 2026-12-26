// Chronological holdout for spike counts. Only aggregate comparisons are written publicly.
import type { Round } from './types.ts';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadSpike } from './export-spike.ts';
import { roundKey, siteOf, validPlant } from './spike.ts';

/** Hold out whole series; overlapping or tied series cannot train a later series. */
export function splitHalf(rounds: Round[], endOf: (r: Round) => number) {
  const series = [...Map.groupBy(rounds, (r) => r.series).values()].map((rs) => ({
    rounds: rs, start: Math.min(...rs.map((r) => Date.parse(r.date))), end: Math.max(...rs.map(endOf)),
  })).sort((a, b) => a.start - b.start);
  if (series.some((s) => !Number.isFinite(s.start))) throw new Error('Invalid match date');
  if (series.length < 2) return { earlier: [] as Round[], later: [] as Round[] };
  const cutoff = series[Math.floor(series.length / 2)].start;
  return {
    earlier: series.filter((s) => s.start < cutoff && s.end < cutoff).flatMap((s) => s.rounds),
    later: series.filter((s) => s.start >= cutoff).flatMap((s) => s.rounds),
  };
}

export type Pair = { before: number; next: number; beforeN: number; nextN: number };

/** Unweighted mean across cases, not across repeated round observations. */
export function compare(pairs: Pair[]) {
  const mean = (f: (p: Pair) => number) => pairs.length ? pairs.reduce((n, p) => n + f(p), 0) / pairs.length : null;
  const before = mean((p) => p.before), next = mean((p) => p.next);
  const cross = pairs.reduce((s, p) => s + (p.before - before!) * (p.next - next!), 0);
  const bv = pairs.reduce((s, p) => s + (p.before - before!) ** 2, 0),
    nv = pairs.reduce((s, p) => s + (p.next - next!) ** 2, 0);
  return {
    cases: pairs.length,
    beforeRounds: pairs.reduce((n, p) => n + p.beforeN, 0),
    nextRounds: pairs.reduce((n, p) => n + p.nextN, 0),
    before,
    next,
    meanAbsoluteChange: mean((p) => Math.abs(p.before - p.next)),
    correlation: bv > 0 && nv > 0 ? cross / Math.sqrt(bv * nv) : null
  };
}

/** Private observations, one per eligible team and round, never written to the result. */
export type CheckObservation = {
  series: string; game: string; start: number; end: number; team: string; map: string; side: 'attack' | 'defend';
  site: string | null; time: number | null; won: boolean; eligible: boolean;
  alive: { player: string; agent: string; uses: string[]; focus: boolean }[];
};
type AbilityCount = { n: number; rounds: number; games: Set<string> };
const key = (...parts: string[]) => JSON.stringify(parts);

/** Compare team/map halves, using only other-team observations completed before each cutoff. */
export function checkObservations(rows: CheckObservation[]) {
  const site: Pair[] = [], time: Pair[] = [], win: Pair[] = [], retake: Pair[] = [];
  const habits: (Pair & { others: number })[] = [];
  const seriesEnds = new Map<string, number>();
  for (const r of rows) seriesEnds.set(r.series, Math.max(seriesEnds.get(r.series) ?? -Infinity, r.end));
  let groups = 0;
  for (const [, all] of Map.groupBy(rows.filter((r) => r.eligible), (r) => key(r.team, r.map))) {
    const series = [...Map.groupBy(all, (r) => r.series).values()].map((rs) => ({
      start: Math.min(...rs.map((r) => r.start)), end: seriesEnds.get(rs[0].series) ?? Infinity, rows: rs,
    })).sort((a, b) => a.start - b.start);
    if (series.length < 2 || series.some((s) => !Number.isFinite(s.start))) continue;
    const cutoff = series[Math.floor(series.length / 2)].start;
    const before = series.filter((s) => s.start < cutoff && s.end < cutoff).flatMap((s) => s.rows);
    const next = series.filter((s) => s.start >= cutoff).flatMap((s) => s.rows);
    if (!before.length || !next.length) continue;
    groups++;
    for (const side of ['attack', 'defend'] as const) {
      const b = before.filter((r) => r.side === side && r.site !== null),
        n = next.filter((r) => r.side === side && r.site !== null);
      if (!b.length || !n.length) continue;
      const pair = (bv: number, nv: number): Pair => ({ before: bv, next: nv, beforeN: b.length, nextN: n.length });
      if (side === 'attack') {
        for (const s of new Set([...b, ...n].map((r) => r.site!))) site.push(pair(b.filter((r) => r.site === s).length
          / b.length, n.filter((r) => r.site === s).length / n.length));
        time.push(pair(b.reduce((x, r) => x + r.time!, 0) / b.length, n.reduce((x, r) => x + r.time!, 0) / n.length));
        win.push(pair(b.filter((r) => r.won).length / b.length, n.filter((r) => r.won).length / n.length));
      } else retake.push(pair(b.filter((r) => r.won).length / b.length, n.filter((r) => r.won).length / n.length));

      const count = (rs: CheckObservation[]) => {
        const denominators = new Map<string, number>(), uses = new Map<string, AbilityCount>();
        for (const r of rs) for (const p of r.alive) {
          if (!p.focus) continue;
          const base = key(p.player, p.agent, r.site!);
          denominators.set(base, (denominators.get(base) ?? 0) + 1);
          for (const ability of new Set(p.uses)) {
            const k = key(p.player, p.agent, r.site!, ability),
              v = uses.get(k) ?? { n: 0, rounds: 0, games: new Set<string>() };
            v.n++;
            v.games.add(r.game);
            uses.set(k, v);
          }
        }
        for (const [k, v] of uses) {
          const [p, a, s] = JSON.parse(k) as string[];
          v.rounds = denominators.get(key(p, a, s))!;
        }
        return { denominators, uses };
      };
      const early = count(b), late = count(n);
      const other = rows.filter((r) => r.map === all[0].map && r.side === side && r.team !== all[0].team && r.site
        !== null && (seriesEnds.get(r.series) ?? Infinity) < cutoff);
      const totals = new Map<string, number>(), used = new Map<string, number>();
      for (const r of other) for (const p of r.alive) {
        const k = key(p.agent, r.site!);
        totals.set(k, (totals.get(k) ?? 0) + 1);
        for (const ability of new Set(p.uses)) {
          const u = key(p.agent, r.site!, ability);
          used.set(u, (used.get(u) ?? 0) + 1);
        }
      }
      for (const [k, value] of early.uses) {
        const [player, agent, s, ability] = JSON.parse(k) as string[], othersN = totals.get(key(agent, s)) ?? 0;
        const nextN = late.denominators.get(key(player, agent, s)) ?? 0;
        if (!othersN || !nextN || value.rounds < 15 || value.games.size < 2) continue;
        const usual = (used.get(key(agent, s, ability)) ?? 0) / othersN,
          blend = (value.n + 20 * usual) / (value.rounds + 20);
        if (blend + 1e-12 < 0.3 || blend - usual + 1e-12 < 0.1) continue;
        habits.push({
          before: value.n / value.rounds,
          next: (late.uses.get(k)?.n ?? 0) / nextN,
          others: usual,
          beforeN: value.rounds,
          nextN
        });
      }
    }
  }
  const meanOthers = habits.length ? habits.reduce((n, h) => n + h.others, 0) / habits.length : null;
  return {
    teamMaps: groups,
    site: compare(site),
    plantTimeSeconds: compare(time),
    attackWin: compare(win),
    retake: compare(retake),
    habits: {
      ...compare(habits),
      others: meanOthers,
      laterAboveOthers: habits.length ? habits.filter((h) => h.next > h.others).length / habits.length : null
    }
  };
}

async function main() {
  const { input, ends, missingFeeds } = await loadSpike(), rows: CheckObservation[] = [];
  for (const record of input.rounds) {
    const r = record.round;
    if (!input.maps[r.map] || !r.attack.team || !r.defend.team || r.attack.team === r.defend.team || ![
      r.attack.team,
      r.defend.team
    ].includes(r.winner ?? '')) continue;
    const plant = validPlant(record, input.maps[r.map]) ? r.plant : null, site = plant ? siteOf(r.map, plant) : null;
    const dead = new Set(plant ? r.kills.filter((k) => Number.isFinite(k.t) && k.t >= 0 && k.t
      <= plant.t).map((k) => k.victim) : []);
    const roster = record.roster && Object.entries(record.roster).filter(([, p]) => p.team === r.attack.team || p.team
      === r.defend.team);
    const complete = !!roster && ['attack', 'defend'].every((side) => roster.filter(([, p]) => p.team
      === r[side as 'attack' | 'defend'].team).length === 5);
    for (const side of ['attack', 'defend'] as const) {
      const team = r[side].team,
        lineup = input.lineups[team] ?? [],
        played = input.fives.get(`${r.game}|${team}`) ?? new Set<string>();
      const eligible = [...played].filter((p) => lineup.includes(p)).length >= 3;
      const alive = complete && plant ? roster!.filter(([id, p]) => p.team === team && !!p.agent
        && !dead.has(id)).map(([player, p]) => ({
        player, agent: p.agent, focus: lineup.includes(player),
        uses: r.casts.filter((c) => c.team === team && c.player === player && c.agent === p.agent && c.ability
          && Number.isFinite(c.t) && c.t > plant.t && c.t <= r.end!).map((c) => c.ability),
      })) : [];
      rows.push({
        series: r.series,
        game: `${r.series}|${r.game}|${r.session}`,
        start: Date.parse(r.date),
        end: ends.get(roundKey(r.series, r.game, r.session, r.round)) ?? Infinity,
        team,
        map: r.map,
        side,
        site,
        time: plant?.t ?? null,
        won: r.winner === team,
        eligible,
        alive
      });
    }
  }
  const result = { ...checkObservations(rows), missingFeeds };
  writeFileSync(join(import.meta.dirname, '../public/results/spike-check.json'), JSON.stringify(result));
  console.log(JSON.stringify(result, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
