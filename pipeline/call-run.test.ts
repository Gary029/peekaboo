// The answer to a wall that stands alone, and a call played out in the practice round.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { MapData, UsualData, WatchData } from '../src/data.ts';
import { findHabits } from '../src/cards.ts';
import { aloneProof, jobsFor, ourFive, pickCalls, splitDo } from '../src/match-plan.ts';
import { fileNames, playRound, resultOf, runOfCall, setUp, spawn, walkPlan } from '../src/round.ts';
import { wayOf } from '../src/way-in.ts';
import type { LookBackFile } from '../src/look-back-logic.ts';
import { countAlone } from './stand.ts';
import type { LiveData } from './live.ts';
import type { WaysFile } from './ways-types.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const d = read('map') as MapData, live = read('live') as LiveData, usual = read('usual') as UsualData, ways = read('ways') as WaysFile, watch = read('watch') as WatchData;
const team = '52324', map = 'haven', five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, (read('look-back') as LookBackFile).last), at = calls.map((_, i) => wayOf(d, ways, map, calls, [], i)),
  jobs = jobsFor(d, live, team, map, calls, five, at.map((w) => w?.from ?? null));

test('a wall that nobody stands behind is watched by one player, and the others go', () => {
  const we = splitDo(calls[1].detail)[0];
  assert.match(we, /Toxic screen usually stands alone\. sarie watches Garage while the others go\./);
  assert.match(jobs.find((j) => j.name === 'sarie')!.text, /watch Garage alone, so the others can go\./);
  assert.doesNotMatch(jobs.find((j) => j.name === 'marceline')!.text, /watch Garage/);
});
test('the count behind it is shown apart from the call, and only where it is clear', () => {
  const wall = findHabits(d, team, map).find((h) => h.ability === 'toxic-screen' && h.side === 'defend')!;
  assert.match(aloneProof(d, live, wall), /in 59 of 69 rounds\.$/);
  for (const [k, l] of Object.entries(live.moves)) for (const m of l) if (m.alone !== undefined) assert.ok(m.alone >= 5 && m.n - m.alone >= 5, `${k}: a small part shows`);
  assert.equal(countAlone([], { places: [], near: [] } as never, 'x', 'y', 0, () => []), null);
});
test('call 2 can be played: four go to the site, one watches the wall, and the result says who was met', () => {
  const names = fileNames(team, map, 'defend'), files = { theirs: read(`bots/${names.theirs}`), ours: read(`bots/${names.ours}`),
    leagues: { attack: read('bots/everyone-haven-attack'), defend: read('bots/everyone-haven-defend') }, typical: { attack: read('bots/agents-haven-attack'), defend: read('bots/agents-haven-defend') } };
  const s = setUp(d, watch, files, { team, map, side: 'defend', seed: 1, surprise: false }), run = runOfCall(s.g, s.floor, { calls, jobs }, at[1]!)!;
  assert.equal(run.names[run.first], 'marceline');
  assert.equal(run.watcher?.at, 'Garage');
  assert.equal(new Set(run.stops.map((x) => x.join())).size, 2);
  const round = playRound({ ...s, plan: walkPlan(run.stops, spawn(s.g, s.floor, 'attack'), s.floor), names: run.names }, 1, false), said = resultOf(s.g, run, round, (p) => d.players[p] ?? p);
  assert.match(said[0], /^\d of 4 reached A Site/);
  const [, place] = said[1].match(/near (.+?), after/)!;
  assert.match(resultOf(s.g, run, round, (p) => p, [{ name: 'yunie', ability: 'Curveball', place }])[1], /The plan has yunie's Curveball/);
  assert.match(said.at(-1)!, /sarie (?:met|watched)/);
});
