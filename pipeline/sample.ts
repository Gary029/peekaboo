// The habit test on made-up matches, for readers without the licensed match data. Usage: npm run sample
// Every player, team and number below is invented by this file from a fixed seed. Nothing here comes from a real match.
// It uses the app's own rule for a habit (isHabit and blended in src/cards.ts) and the same steps as pipeline/habit-check.ts:
// learn from earlier matches, then count in the player's next match, and compare with the other teams.
import { blended, isHabit } from '../src/cards.ts';

/** One player's match: how many rounds they played, and in how many of them they used the ability at each place. */
type Match = { date: number; team: string; player: string; rounds: number; places: number[] };
export type Result = { habits: number; before: number; next: number; others: number; planted: number; plantedFound: number; byChance: number };

const PLACES = 6, MATCHES = 8, TEAMS = 24, PLAYERS = 5;

/** Makes the matches. `strength` is how much more often a player with a planted habit uses their place: 0 plants nothing. */
export function makeMatches(seed: number, strength = 0.35): { matches: Match[]; planted: Set<string> } {
  let s = seed;
  const random = () => { s = (s * 48271) % 2147483647; return s / 2147483647; };
  // What everybody on this agent does: a usual rate for each place.
  const usual = Array.from({ length: PLACES }, () => 0.05 + 0.3 * random());
  const matches: Match[] = [], planted = new Set<string>();
  for (let t = 0; t < TEAMS; t++) for (let p = 0; p < PLAYERS; p++) {
    const player = `Team ${t + 1} player ${p + 1}`, own = [...usual];
    // One player in three has a real habit at one place. The others only vary by chance.
    if (strength > 0 && random() < 1 / 3) { const at = Math.floor(random() * PLACES); own[at] = Math.min(0.95, own[at] + strength); planted.add(`${player}|${at}`); }
    for (let m = 0; m < MATCHES; m++) {
      const rounds = 9 + Math.floor(random() * 4);
      matches.push({ date: m, team: `Team ${t + 1}`, player, rounds, places: own.map((rate) => { let n = 0; for (let r = 0; r < rounds; r++) if (random() < rate) n++; return n; }) });
    }
  }
  return { matches, planted };
}

/** Finds habits in the matches before each date and counts them in the next match. */
export function testHabits(matches: Match[], planted: Set<string>): Result {
  const tests: { before: number; next: number; others: number; real: boolean }[] = [], found = new Set<string>();
  for (let date = 2; date < MATCHES; date++) {
    const earlier = matches.filter((m) => m.date < date);
    for (const now of matches.filter((m) => m.date === date)) {
      const mine = earlier.filter((m) => m.player === now.player), rest = earlier.filter((m) => m.team !== now.team),
        rounds = mine.reduce((a, m) => a + m.rounds, 0), restRounds = rest.reduce((a, m) => a + m.rounds, 0);
      for (let p = 0; p < PLACES; p++) {
        const n = mine.reduce((a, m) => a + m.places[p], 0), games = mine.filter((m) => m.places[p] > 0).length,
          others = rest.reduce((a, m) => a + m.places[p], 0) / restRounds;
        if (!isHabit(n, rounds, games, others)) continue;
        const key = `${now.player}|${p}`;
        found.add(key);
        tests.push({ before: n / rounds, next: now.places[p] / now.rounds, others, real: planted.has(key) });
      }
    }
  }
  const mean = (f: (t: (typeof tests)[number]) => number) => (tests.length ? tests.reduce((a, t) => a + f(t), 0) / tests.length : 0);
  return { habits: tests.length, before: mean((t) => t.before), next: mean((t) => t.next), others: mean((t) => t.others),
    planted: planted.size, plantedFound: [...planted].filter((k) => found.has(k)).length, byChance: [...found].filter((k) => !planted.has(k)).length };
}

if (process.argv[1]?.endsWith('sample.ts')) {
  const pc = (v: number) => `${Math.round(100 * v)}%`, a = makeMatches(7), r = testHabits(a.matches, a.planted), b = makeMatches(7, 0), none = testHabits(b.matches, b.planted);
  console.log('Made-up matches, not real ones. The steps are those of the real test (pipeline/habit-check.ts).\n');
  console.log(`${TEAMS} invented teams, ${TEAMS * PLAYERS} players, ${MATCHES} matches each. ${r.planted} players were given a real habit.`);
  console.table({
    'with planted habits': { 'habits tested': r.habits, 'seen before': pc(r.before), 'next match': pc(r.next), 'other teams': pc(r.others), 'planted ones found': `${r.plantedFound} of ${r.planted}`, 'found by chance': r.byChance },
    'nothing planted': { 'habits tested': none.habits, 'seen before': pc(none.before), 'next match': pc(none.next), 'other teams': pc(none.others), 'planted ones found': '0 of 0', 'found by chance': none.byChance }
  });
  console.log('\nRead it like the table in the README. In real matches "next match" is lower than "seen before", because players change. Here the planted habits never change.');
  console.log(`A forecast pulled towards the usual rate allows for that: the app shows ${pc(blended(12, 20, 0.2))} for 12 of 20 rounds when others do it in 20%.`);
  console.log('With nothing planted, the rule should find few habits, and they should fall back to the rate of the other teams.');
}
