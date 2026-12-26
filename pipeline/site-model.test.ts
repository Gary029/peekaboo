import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { hear } from '../src/listen.ts';
import { fresh, putAt, tell, type Now } from '../src/live-logic.ts';
import {
  chances,
  guess,
  partsOf,
  signsOf,
  STAND_FOR,
  standing,
  standKey,
  standParts,
  type SiteModel
} from '../src/site-model.ts';
import { cellOf, turn } from './map-counts.ts';
import type { PistolMap } from './pistol.ts';
import { biggest, fit, rowsOf } from './site-train.ts';
import { nearSites } from './stand.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const none = { near: 0, recent: 0, attackers: 0, defenders: 0 };
/** Made-up rounds: the site with a new ability is chosen four times out of five. */
const made = Array.from(
  { length: 400 },
  (_, i) => {
    const at = i % 2, x = [0, 1].flatMap((l) => partsOf(l === at ? { ...none, near: 1, recent: 1 } : none));
    return { x, y: i % 5 === 0 ? 1 - at : at };
  }
);
const w = fit(made, 2), toy: SiteModel = { split: { 15: { letters: ['A', 'B'], w }, 45: { letters: ['A', 'B'], w } } };

test('the model learns a made-up rule, and its chances add up to one', () => {
  const p = chances(w, made[0].x);
  assert.ok(Math.abs(p[0] + p[1] - 1) < 1e-9);
  assert.ok(p[0] > 0.74 && p[0] < 0.82, `${p[0]}`);
  assert.ok(Math.abs(chances(w, Array(14).fill(0))[0] - 0.5) < 0.02, 'nothing seen: both sites are equal');
});
/** A point inside a cell of the map, found by trying. */
const spot = (m: PistolMap, cell: number) => {
  for (let x = -16000; x <= 16000; x += 150) for (let y = -16000; y <= 16000; y += 150) if (cellOf(turn({ x, y }), m)
    === cell) return { x, y };
  throw new Error('No such place');
};
test('training only uses what had happened by then', () => {
  const m: PistolMap = read('map').maps.split,
    i = m.places.findIndex((p) => p.kind === 'site' && p.name.startsWith('A'));
  assert.ok(i >= 0);
  const cell = m.near.findIndex((n) => n === i), point = spot(m, cell);
  const round = (casts: object[], kills: object[]) => ({
    game: 'g',
    date: '2026-01-01',
    map: 'split',
    attack: { team: 'T' },
    defend: { team: 'U' },
    end: 90,
    plant: { t: 40, ...point },
    casts,
    kills
  }) as never;
  const use = (t: number, player: string) => ({ ...point, t, team: 'T', player, agent: 'sova', ability: 'recon-bolt' });
  const early = rowsOf(round([use(5, 'a')], []), m),
    late = rowsOf(round(
      [use(5, 'a'), use(39, 'b'), use(60, 'c')],
      [{ t: 50, victimTeam: 'T', victim: 'a', at: point, from: null }]
    ), m);
  assert.deepEqual(early.map((r) => r.t), [15, 25, 35], 'nobody asks after the plant');
  assert.deepEqual(late, early, 'what comes later changes nothing');
  const off = partsOf({ ...none, near: 1 });
  assert.deepEqual(early[1].x.slice(0, 7), off, 'after ten seconds it is no longer new');
});
test('Boo turns words into signs, and a sign grows old', () => {
  const d = read('map'),
    say = (words: string[]) => words.reduce<Now>((n, x) => hear(d, 'split', n, x).now, fresh('attack')),
    now = say(['ten seconds in', 'a smoke near A', 'we lost one at B']);
  assert.deepEqual(signsOf(now, ['A', 'B']), [{ ...none, near: 1, recent: 1 }, { ...none, defenders: 1 }]);
  assert.equal(signsOf({ ...now, t: 25 }, ['A', 'B'])[0].recent, 0);
  const old = say(['ten seconds in', 'one ability near A']),
    fresher = say(['ten seconds in', 'one new ability near A']);
  assert.deepEqual([signsOf(old, ['A', 'B'], false)[0].recent, signsOf(fresher, ['A', 'B'], false)[0].recent], [0, 1]);
  assert.ok(
    guess(toy, 'split', old, ['A', 'B'])!.share <= guess(toy, 'split', fresher, ['A', 'B'])!.share,
    'an unknown age gives the careful answer'
  );
  assert.equal(guess(toy, 'split', fresh('attack'), ['A', 'B']), null, 'no sign, no guess');
  assert.equal(guess(null, 'split', now, ['A', 'B']), null);
  assert.equal(guess(toy, 'haven', now, ['A', 'B', 'C']), null);
});
test('with a model Boo gives the odds, its reasons and the counts; without one, the counts', () => {
  const src = {
    data: read('map'),
    live: read('live'),
    spike: null,
    team: Object.keys(read('map').teams)[0],
    map: 'split'
  }, now: Now = { ...fresh('attack'), t: 15, near: { A: 1 }, seen: [{ letter: 'A', t: 15, n: 1, sure: true }] };
  const a = tell({ ...src, model: toy }, now), g = guess(toy, 'split', now, ['A', 'B'])!;
  assert.match(a.say, new RegExp(`^Likely A, about ${Math.round(100 * g.share)}% if they plant`));
  assert.match(a.facts[0], /small model, if they plant: A \d+%, B \d+%\. It leaned on: .*near A/);
  assert.match(a.facts[1], /^Counts to compare/);
  assert.doesNotMatch(tell(src, now).facts.join(' '), /model/);
});
test('the published test is better than the counts on every map', () => {
  const c = read('site-model-check');
  assert.ok(c.gain[0] > 0);
  for (const m of
    Object.values(c.maps) as { model: { loss: number }; counts: { loss: number } }[]) assert.ok(m.model.loss
    < m.counts.loss);
  assert.ok(Math.abs(c.model.said - c.model.right) < 0.03, 'what it says is about how often it is right');
});

test('Boo hears where they stand, and never counts our own players', () => {
  const d = read('map'),
    at = (words: string[], n: Now = fresh('attack')) => words.reduce<Now>(
      (x, w) => hear(d, 'haven', x, w).now,
      n
    ).stand;
  for (const [said, want] of [
    ['three at A', { A: 3 }],
    ['three of them are at bee', { B: 3 }],
    ['two players near C and one at B', { C: 2, B: 1 }],
    ['three A lobby', { A: 3 }],
    ['everyone is at A', { A: 5 }],
    ['all five going B', { B: 5 }],
    ['a couple at see', { C: 2 }],
    ['nobody on C', { C: 0 }],
    ['I think there are four rushing B', { B: 4 }],
    ['we see three at A', { A: 3 }],
    ['we lost one, three at A', { A: 3 }],
    ['we have two at A', {}],
    ['we lost one at A', {}],
    ['they lost one at A', {}],
    ['not three at A', {}],
    ['two at garage', {}],
    ['one at a time', {}],
    ['two on two', {}],
    ['two smokes on A', {}],
    ['one smoke at A', {}]
  ] as const) assert.deepEqual(at([said]), want, said);
  const both = hear(d, 'haven', fresh('attack'), 'three at A with two smokes').now;
  assert.deepEqual([both.stand, both.near], [{ A: 3 }, { A: 2 }]);
  assert.deepEqual(at(['three at A', 'they lost one at A']), { A: 2 });
  assert.deepEqual(at(['three at A', 'four at C']), { A: 1, C: 4 }, 'nobody stands twice');
  assert.deepEqual(putAt({ ...fresh('attack'), them: 2 }, 'A', 4).stand, { A: 2 });
  assert.deepEqual(at(['three at A'], fresh('defend')), {}, 'only when they attack');
});
test('a position gets old after a few seconds', () => {
  const d = read('map'), now = hear(d, 'haven', fresh('attack'), 'three at A, 20 seconds in').now;
  assert.deepEqual([now.stand, now.stoodAt], [{ A: 3 }, 20]);
  assert.deepEqual(standing({ ...now, t: 20 + STAND_FOR }, ['A', 'B', 'C']), [3, 0, 0]);
  assert.equal(standing({ ...now, t: 21 + STAND_FOR }, ['A', 'B', 'C']), null);
  assert.deepEqual(hear(d, 'haven', now, '30 seconds in').now.stand, {});
  assert.deepEqual([
    standKey([1, 3, 0], ['A', 'B', 'C']),
    standKey([2, 2, 0], ['A', 'B', 'C']),
    standKey([0, 0, 0], ['A', 'B', 'C'])
  ], ['B3', null, null]);
});
test('the answer never points away from the counts under it', () => {
  const d = read('map'), live = read('live'), base = { data: d, live, spike: null, team: Object.keys(d.teams)[0] };
  // A model that is sure of B, while the counts for five near A say A.
  const w = [0, 1].map((k) => [...Array(14).fill(0), 0, 0, 0, 0, 0, 0, k * 4]),
    model = { split: Object.fromEntries([15, 25, 35, 45].map((t) => [t, { letters: ['A', 'B'], w: w.map((r) => r.filter((_, i) => i < 14 || i === 20)), p: w }])) };
  const a = tell({ ...base, map: 'split', model }, putAt({ ...fresh('attack'), t: 15 }, 'A', 5));
  assert.ok(!a.clear && /do not agree|Maybe|Still open/.test(a.say), a.say);
  for (const [said, want] of [['3 A 2 C', { A: 3, C: 2 }], ['A is empty', { A: 0 }], ['six at A', { A: 5 }]] as const) assert.deepEqual(
    hear(d, 'haven', fresh('attack'), said).now.stand, want, said);
  const faked = ['three at A', 'they faked A and went B'].reduce<Now>((n, s) => hear(d, 'haven', n, s).now, fresh('attack'));
  assert.deepEqual(faked.stand, { A: 0, B: 3 });
  assert.deepEqual(hear(d, 'haven', fresh('attack'), 'they faked a flash and went B').now.stand, { B: 4 }, 'a flash is not A');
});
test('the newest place wins, and both numbers in one sentence are heard', () => {
  const d = read('map'), after = (...said: string[]) => said.reduce<Now>((n, s) => hear(d, 'haven', n, s).now, fresh('attack'));
  const c = after('4 on A', 'they\'re all C, 4v5');
  assert.deepEqual([c.stand.A, c.stand.C, c.us, c.them], [0, 5, 4, 5]);
  assert.deepEqual(after('3 at A', 'all B now').stand, { A: 0, B: 5 });
  assert.equal(after('viper wall up garage, 3 showing C').stand.C, 3);
  const both = after('three at C, smoke on C');
  assert.deepEqual([both.stand.C, both.near.C], [3, 1]);
  const down = after('spike down C, we are 3 they are 4');
  assert.deepEqual([down.us, down.them, down.plant], [3, 4, 'C']);
});
test('positions use their own weights, and count without a model', () => {
  const d = read('map'),
    told = putAt({ ...fresh('attack'), t: 15 }, 'B', 3),
    zero = Array(14).fill(0),
    side = (l: number) => [0, 1].flatMap((i) => standParts(i === l ? 3 : 0));
  const p = fit(Array.from(
    { length: 300 },
    (_, i) => ({ x: [...zero, ...side(i % 2)], y: i % 10 === 0 ? 1 - (i % 2) : i % 2 })
  ), 2), model: SiteModel = { split: { 15: { letters: ['A', 'B'], w, p } } };
  const g = guess(model, 'split', told, ['A', 'B'])!;
  assert.equal(g.site, 'B');
  assert.ok(g.share > 0.8);
  assert.equal(g.reasons[0].what, 'stand');
  assert.equal(guess(toy, 'split', told, ['A', 'B']), null, 'an older model without positions stays silent');
  const live = read('live'),
    src = { data: d, live, spike: null, team: Object.keys(d.teams)[0], map: 'split' },
    a = tell(src, told),
    row = live.stand.split['15'].B3,
    all = (row.A ?? 0) + (row.B ?? 0);
  assert.ok(a.facts.some((f) => f.includes(`3 near B`)
    && f.includes(`of ${all.toLocaleString('en-GB')} planted rounds`)), a.facts.join(' | '));
});
test('positions come from the last known place of living attackers, never from later', () => {
  const m: PistolMap = read('map').maps.split,
    cell = (l: string) => spot(
      m,
      m.near.findIndex((n) => n >= 0 && m.places[n].kind === 'site' && m.places[n].name.startsWith(l))
    ),
    a = cell('A'),
    b = cell('B');
  const r = { kills: [{ t: 12, victim: 'dead' }] } as never,
    tracks = { moves: [0, a.x, a.y, 30, b.x, b.y], dead: [0, a.x, a.y], late: [28, b.x, b.y], enemy: [0, b.x, b.y] },
    five = ['moves', 'dead', 'late'];
  assert.deepEqual(nearSites(tracks, five, r, m, 10), [2, 0]);
  assert.deepEqual(nearSites(tracks, five, r, m, 15), [1, 0]);
  assert.deepEqual(nearSites(tracks, five, r, m, 35), [0, 2]);
  assert.deepEqual(biggest([1, 3, 1]), [0, 3, 0]);
});
test('with positions the published test is better than without, and as sure as it is right', () => {
  const { stand, model } = read('site-model-check');
  assert.ok(stand.gain[0] > 0);
  assert.ok(stand.group.named > model.named + 0.1);
  assert.ok(stand.late.loss < model.loss, 'also when five seconds old');
  for (const k of ['all', 'group', 'late', 'counts']) assert.ok(Math.abs(stand[k].said - stand[k].right) < 0.03, k);
});
