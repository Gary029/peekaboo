// What a coach can do to a plan without breaking it: empty a call, use any words, and work while the server is away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { draft, findHabits, type Card } from '../src/cards.ts';
import type { MapData } from '../src/data.ts';
import { titleWords, weAttack, withSide } from '../src/match-plan.ts';
import { choose, type Saved } from '../src/plan-copy.ts';
import { packCards } from '../src/spots.ts';

const card = (kind: Card['kind'], title: string, habit = '', detail = ''): Card => ({ kind, title, detail, habit });
const calls = (...t: string[]) => t.map((x) => card('stop', x));

test('when a call is emptied, spots, ways and jobs stay with their own call', () => {
  const out = packCards([...calls('', 'Second', 'Third'), card('spot', 'smoke of 1', 'spot|0|10|1023|dark-cover'), card('spot', 'smoke of 2', 'spot|1|11|1023|dark-cover'),
    card('spot', 'Call 3: in from A Long', 'path|2|A Site|4'), card('job', 'gia', 'job|1023', 'Call 2: smoke. On call 3, wait.')]);
  assert.deepEqual(out.map((c) => c.title), ['Second', 'Third', 'smoke of 2', 'Call 2: in from A Long', 'gia']);
  assert.equal(out[2].habit, 'spot|0|11|1023|dark-cover');
  assert.equal(out[3].habit, 'path|1|A Site|4');
  assert.equal(out[4].detail, 'Call 1: smoke. On call 2, wait.');
});
test('a plan with all its calls is saved as it is', () => {
  const l = [...calls('One', 'Two', 'Three'), card('spot', 'x', 'spot|2|10|1023|dark-cover'), card('job', 'gia', 'job|1023', 'Call 3: smoke.')];
  assert.deepEqual(packCards(l), l);
});
test('new words never change the side of a call', () => {
  for (const attack of [true, false]) for (const words of ['Wall', 'they push us on attack', 'Their OP on defence', 'melya: Toxic screen from Garage'])
    assert.equal(weAttack(withSide(words, attack)), attack, `${words} ${attack}`);
  assert.equal(titleWords(withSide('Wall ', true)), 'Wall ');
  assert.equal(withSide('', false), '');
  assert.ok(withSide('x'.repeat(200), false).length <= 120 && !weAttack(withSide('x'.repeat(200), false)));
});
test('a call from Pe knows which side they are on', () => {
  const d = JSON.parse(readFileSync(join(import.meta.dirname, '../public/results/map.json'), 'utf8')) as MapData, seen = new Set<string>();
  for (const team of Object.keys(d.teams)) for (const h of findHabits(d, team, 'haven')) {
    assert.equal(weAttack(draft(d, 'stop', h).title), h.side === 'defend');
    seen.add(h.side);
  }
  assert.equal(seen.size, 2);
});
test('changes made while the server was away are never replaced by an older copy', () => {
  const plan = (title: string, version: number, unsent?: true): Saved => ({ id: 'p1', key: 'k', title, version, opponent: '', map: 'haven', notes: '', cards: calls(title), ...(unsent && { unsent }) });
  assert.equal(choose(undefined, plan('server', 3)).plan.title, 'server');
  assert.equal(choose(plan('mine', 3), plan('server', 4)).plan.title, 'server');
  assert.deepEqual(choose(plan('mine', 3, true), plan('server', 3)), { plan: plan('mine', 3, true) });
  const both = choose(plan('mine', 3, true), plan('server', 4));
  assert.equal(both.plan.title, 'server');
  assert.equal(both.kept!.title, 'mine (my copy)');
  assert.equal(both.kept!.cards[0].title, 'mine');
  assert.ok(both.kept!.id.startsWith('local-') && !both.kept!.key && !both.kept!.unsent);
});
