// Compares the rounds we read with the official scores in meta/games.csv.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_DIR, DERIVED_DIR, readCsv } from './paths.ts';
import type { SeriesResult } from './types.ts';

const games = readCsv(join(DATA_DIR, 'meta/games.csv')).filter((g) => g.title === 'val');
const cache = new Map<string, SeriesResult | null>();
const load = (id: string) => {
  if (!cache.has(id)) {
    const f = join(DERIVED_DIR, 'rounds', `${id}.json`);
    cache.set(id, existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
  }
  return cache.get(id)!;
};
let same = 0, unread = 0, rounds = 0, casts = 0, plants = 0, op = 0;
const wrong: string[] = [];
for (const g of games) {
  const s = load(g.series_id);
  if (!s) {
    unread++;
    continue;
  }
  const r = s.rounds.filter((x) => x.game === g.game_id && x.session === Number(g.session));
  const wins = (id: string) => r.filter((x) => x.winner === id).length;
  const mine = `${wins(g.team1_id)}-${wins(g.team2_id)}`, official = `${g.team1_score}-${g.team2_score}`;
  if (mine === official && r.every((x) => x.map === g.map)) same++;
  else wrong.push(`${g.series_id} game ${g.game_number} ${g.map}: read ${mine}, official ${official}, valid ${g.session_valid}`);
  rounds += r.length;
  casts += r.reduce((n, x) => n + x.casts.length, 0);
  plants += r.filter((x) => x.plant).length;
  op += r.filter((x) => x.operator.length).length;
}
console.log({
  maps: games.length,
  sameScore: same,
  different: wrong.length,
  unread,
  rounds,
  casts,
  plants,
  roundsWithOperator: op
});
console.log(wrong.slice(0, 25).join('\n'));
