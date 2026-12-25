import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { hear } from '../src/listen.ts';
import { fresh, tell, type Now } from '../src/live-logic.ts';
import { chances, guess, partsOf, signsOf, type SiteModel } from '../src/site-model.ts';
import { cellOf, turn } from './map-counts.ts';
import type { PistolMap } from './pistol.ts';
import { fit, rowsOf } from './site-train.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const none = { near: 0, recent: 0, attackers: 0, defenders: 0 };
/** Made-up rounds: the site with a new ability is chosen four times out of five. */
const made = Array.from({ length: 400 }, (_, i) => { const at = i % 2, x = [0, 1].flatMap((l) => partsOf(l === at ? { ...none, near: 1, recent: 1 } : none)); return { x, y: i % 5 === 0 ? 1 - at : at }; });
const w = fit(made, 2), toy: SiteModel = { split: { 15: { letters: ['A', 'B'], w }, 45: { letters: ['A', 'B'], w } } };

test('the model learns a made-up rule, and its chances add up to one', () => {
  const p = chances(w, made[0].x); assert.ok(Math.abs(p[0] + p[1] - 1) < 1e-9); assert.ok(p[0] > 0.74 && p[0] < 0.82, `${p[0]}`);
  assert.ok(Math.abs(chances(w, Array(14).fill(0))[0] - 0.5) < 0.02, 'nothing seen: both sites are equal');
});
/** A point inside a cell of the map, found by trying. */
const spot = (m: PistolMap, cell: number) => { for (let x = -16000; x <= 16000; x += 150) for (let y = -16000; y <= 16000; y += 150) if (cellOf(turn({ x, y }), m) === cell) return { x, y }; throw new Error('No such place'); };
test('training only uses what had happened by then', () => {
  const m: PistolMap = read('map').maps.split, i = m.places.findIndex((p) => p.kind === 'site' && p.name.startsWith('A')); assert.ok(i >= 0);
  const cell = m.near.findIndex((n) => n === i), point = spot(m, cell);
  const round = (casts: object[], kills: object[]) => ({ game: 'g', date: '2026-01-01', map: 'split', attack: { team: 'T' }, defend: { team: 'U' }, end: 90, plant: { t: 40, ...point }, casts, kills }) as never;
  const use = (t: number, player: string) => ({ ...point, t, team: 'T', player, agent: 'sova', ability: 'recon-bolt' });
  const early = rowsOf(round([use(5, 'a')], []), m), late = rowsOf(round([use(5, 'a'), use(39, 'b'), use(60, 'c')], [{ t: 50, victimTeam: 'T', victim: 'a', at: point, from: null }]), m);
  assert.deepEqual(early.map((r) => r.t), [15, 25, 35], 'nobody asks after the plant'); assert.deepEqual(late, early, 'what comes later changes nothing');
  const off = partsOf({ ...none, near: 1 }); assert.deepEqual(early[1].x.slice(0, 7), off, 'after ten seconds it is no longer new');
});
test('Boo turns words into signs, and a sign grows old', () => {
  const d = read('map'), say = (words: string[]) => words.reduce<Now>((n, x) => hear(d, 'split', n, x).now, fresh('attack')), now = say(['ten seconds in', 'a smoke near A', 'we lost one at B']);
  assert.deepEqual(signsOf(now, ['A', 'B']), [{ ...none, near: 1, recent: 1 }, { ...none, defenders: 1 }]); assert.equal(signsOf({ ...now, t: 25 }, ['A', 'B'])[0].recent, 0);
  const old = say(['ten seconds in', 'one ability near A']), fresher = say(['ten seconds in', 'one new ability near A']); assert.deepEqual([signsOf(old, ['A', 'B'], false)[0].recent, signsOf(fresher, ['A', 'B'], false)[0].recent], [0, 1]); assert.ok(guess(toy, 'split', old, ['A', 'B'])!.share <= guess(toy, 'split', fresher, ['A', 'B'])!.share, 'an unknown age gives the careful answer');
  assert.equal(guess(toy, 'split', fresh('attack'), ['A', 'B']), null, 'no sign, no guess'); assert.equal(guess(null, 'split', now, ['A', 'B']), null); assert.equal(guess(toy, 'haven', now, ['A', 'B', 'C']), null);
});
test('with a model Boo gives the odds, its reasons and the counts; without one, the counts', () => {
  const src = { data: read('map'), live: read('live'), spike: null, team: Object.keys(read('map').teams)[0], map: 'split' }, now: Now = { ...fresh('attack'), t: 15, near: { A: 1 }, seen: [{ letter: 'A', t: 15, n: 1, sure: true }] };
  const a = tell({ ...src, model: toy }, now), g = guess(toy, 'split', now, ['A', 'B'])!; assert.match(a.say, new RegExp(`^Likely A, about ${Math.round(100 * g.share)}% if they plant`)); assert.match(a.facts[0], /small model, if they plant: A \d+%, B \d+%\. It leaned on: .*near A/); assert.match(a.facts[1], /^Counts to compare/);
  assert.doesNotMatch(tell(src, now).facts.join(' '), /model/);
});
test('the published test is better than the counts on every map', () => {
  const c = read('site-model-check'); assert.ok(c.gain[0] > 0); for (const m of Object.values(c.maps) as { model: { loss: number }; counts: { loss: number } }[]) assert.ok(m.model.loss < m.counts.loss);
  assert.ok(Math.abs(c.model.said - c.model.right) < 0.03, 'what it says is about how often it is right');
});
