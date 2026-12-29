// The reader for short reports in a round (src/round-read.ts): it finds the number, the place and the ability in each part of a sentence.
// These cases come from three sets that people who never saw the code wrote. A fourth set stays unseen, for an honest number.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { MapData } from '../src/data.ts';
import { hear } from '../src/listen.ts';
import { fresh, type Now } from '../src/live-logic.ts';

const d: MapData = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/map.json'), 'utf8'));
const after = (map: string, ...said: string[]) => said.reduce<Now>((n, s) => hear(d, map, n, s).now, fresh('attack'));
const stand = (n: Now) => Object.fromEntries(Object.entries(n.stand).filter(([, v]) => v));

test('a place can come before its number, and a place alone waits for it', () => {
  assert.deepEqual(stand(after('pearl', 'b ramp 1, a main 2, mid shops 1')), { A: 2, B: 1 });
  assert.deepEqual(stand(after('split', 'b lobby heaps, 4 i think')), { B: 4 });
  assert.deepEqual(stand(after('split', 'b lobby heaps, 4 i think', 'wait its 3 not for')), { B: 3 });
  assert.deepEqual(stand(after('haven', 'c lobby theres like 3', 'no i mean a lobby not c')), { A: 3 });
});
test('two places of one site are added, and the site alone is the total', () => {
  assert.deepEqual(stand(after('haven', '2 a long 1 sewer')), { A: 3 });
  assert.deepEqual(stand(after('split', 'b lobby 2, b garage 1')), { B: 3 });
  assert.deepEqual(stand(after('split', 'b lobby 2, b garage 1, so 3 b side')), { B: 3 });
});
test('every ability in a sentence is counted, with the agent or without', () => {
  assert.deepEqual(after('haven', 'yoru tp b, skye dog b').near, { B: 2 });
  assert.deepEqual(after('lotus', 'clove smoke c bend, gekko thing c main').near, { C: 2 });
  assert.deepEqual(after('pearl', 'astra stars b hall x2').near, { B: 2 });
  assert.deepEqual(after('split', 'omen smoke a main, smoke a rafters, sage no wait skye flash a lobby').near, { A: 3 });
  assert.deepEqual(after('haven', 'they threw a smoke').near, {}, '"a" is no site here');
});
test('who is alive, however it is said', () => {
  const alive = (...s: string[]) => { const n = after('haven', ...s); return [n.us, n.them]; };
  assert.deepEqual(alive('lost 2 entry', 'got won back'), [3, 4]);
  assert.deepEqual(alive('theyre down to 2'), [5, 2]);
  assert.deepEqual(alive('killed there raze n neon'), [5, 3]);
  assert.deepEqual(alive('uh gia n yunie both gone'), [3, 5]);
  assert.deepEqual(alive('traded, 4 for 4'), [4, 4]);
  assert.deepEqual(alive('got one, 4v5 wait no 5v4 us'), [5, 4], '"4v5" already holds the kill');
  assert.deepEqual(alive('they planted b 1 left'), [5, 1], 'a small number before "left" is players, not time');
});
test('the clock, the side and a question beside facts', () => {
  assert.equal(after('pearl', 'fifty five on the clock').t, 45);
  assert.equal(after('haven', 'eighty left nothing yet').t, 20);
  assert.equal(after('lotus', "they're on defence rn").side, 'defend');
  assert.equal(after('haven', 'new round def side for them').side, 'defend');
  const h = hear(d, 'lotus', after('lotus', '3 c'), '1:12 and nothing on b yet. do they usually hit c from here?');
  assert.deepEqual([stand(h.now), h.now.t, h.ask], [{ C: 3 }, 28, true], 'the question counts nobody');
});
test('what three reviewers typed into Boo and it missed', () => {
  assert.equal(after('haven', 'they def').side, 'defend');
  assert.equal(after('haven', 'spike b').plant, 'B', '"spike B" alone is the plant');
  assert.equal(after('haven', 'the spike is at B').plant, null, 'where the spike was seen is no plant');
  assert.deepEqual(stand(after('haven', '2 c', 'no wait 3 c not 2')), { C: 3 });
  assert.equal(after('haven', 'planted b 0:40 sry i meant c').plant, 'C');
  assert.equal(after('haven', 'killed 2 at c').them, 3);
  assert.deepEqual(hear(d, 'haven', after('haven', 'they defend'), '3 c long 1:15').heard.filter((x) => /seconds left/.test(x)).length, 1, 'the clock is shown once');
});
test('one death told twice is one death', () => { const n = after('haven', 'we lost one, yunie is dead'); assert.deepEqual([n.us, n.them], [4, 5]); });
test('the site of a spike that is down can be put right', () => {
  assert.equal(after('haven', 'spike down c', 'sorry, spike is at A').plant, 'A');
  assert.equal(after('haven', 'spike down a', 'correction: the spike is at C, not A').plant, 'C');
  assert.equal(after('haven', 'spike down c', 'no, spike at A').plant, 'A');
  assert.equal(after('haven', 'the spike is at B').plant, null, 'with no plant yet it is only where the spike was seen');
});
