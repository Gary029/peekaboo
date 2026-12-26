// Loads every supported round as playstyle marks. Shared by the export and the check.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { forMap, lineups, MAPS, publishableMap } from './map-counts.ts';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import { marksOf, type Mark } from './styles.ts';
import type { Round, SeriesResult } from './types.ts';

/** Every supported round, with the five and their agents for each team. */
export function loadRounds(): {
  round: Round;
  players: (team: string) => Map<string, string>;
  who: Map<string, Map<string, string>>
}[] {
  const info = new Map(readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val' && g.session_valid
    === 'True').map((g) => [`${g.game_id}|${g.session}`, g])), dir = join(DERIVED_DIR, 'rounds');
  return readdirSync(dir).flatMap((f) => {
    const rounds = (JSON.parse(readFileSync(
      join(dir, f),
      'utf8'
    )) as SeriesResult).rounds.filter((r) => MAPS.includes(r.map)
      && info.has(`${r.game}|${r.session}`)).map((r) => forMap(
      r,
      info.get(`${r.game}|${r.session}`)!.patch
    )).filter((r) => publishableMap(r.map)), who = lineups(rounds);
    return rounds.map((round) => ({
      round,
      who,
      players: (t: string) => who.get(`${round.game}|${t}`) ?? new Map<string, string>()
    }));
  });
}

export function loadMarks(): { players: Mark[]; teams: Mark[]; fives: Map<string, Set<string>> } {
  const players: Mark[] = [], teams: Mark[] = [], fives = new Map<string, Set<string>>();
  for (const { round, players: five, who } of loadRounds()) {
    for (const [k, v] of who) if (!fives.has(k)) fives.set(
      k,
      new Set(v.keys())
    );
    const m = marksOf(round, five);
    players.push(...m.players);
    teams.push(...m.teams);
  }
  return { players, teams, fives };
}
