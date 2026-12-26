import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { BotTeam } from '../src/bots.ts';
import type { MapData, WatchData } from '../src/data.ts';
import { fileNames, playRound, setUp, spawn, tryMany, type Files, type Spec, type Style } from '../src/round.ts';
import { callouts, readable } from '../src/callouts.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const d = read('map') as MapData, watch = read('watch') as WatchData, names = fileNames('52324', 'haven', 'defend');
const files: Files = {
  theirs: read(`bots/${names.theirs}`),
  ours: read(`bots/${names.ours}`),
  leagues: { attack: read('bots/everyone-haven-attack'), defend: read('bots/everyone-haven-defend') },
  typical: { attack: read('bots/agents-haven-attack'), defend: read('bots/agents-haven-defend') }
};
const spec: Spec = { team: '52324', map: 'haven', side: 'defend', seed: 1, surprise: true },
  setup = (s: Partial<Spec> = {}) => setUp(d, watch, files, { ...spec, ...s });
const all = (style: Style) => Object.fromEntries(d.lineup['52324'].map((p) => [p, { style }]));

test('the same choices always play the same round, so the chat and the screen agree', () => {
  assert.deepEqual(playRound(setup(), 4, true).log, playRound(setup(), 4, true).log);
  assert.notDeepEqual(playRound(setup(), 4, true).log, playRound(setup(), 5, true).log);
});
test('play styles move bots the way they say', () => {
  const far = (
    style: Style,
    measure: (r: ReturnType<typeof playRound>, s: ReturnType<typeof setup>) => number,
    picks = all(style)
  ) => {
    const s = setup({ picks });
    let n = 0;
    for (let i = 1; i <= 60; i++) n += measure(playRound(s, i, false), s);
    return n / 60;
  };
  const toEnemy: Parameters<typeof far>[1] = (r, s) => {
    const e = spawn(s.g, s.floor, 'attack');
    return r.theirs.reduce((n, x) => n + s.floor.apart(x.path[40], e), 0) / 5;
  };
  const [near, usual, back] = [far('aggressive', toEnemy), far('normal', toEnemy), far('careful', toEnemy)];
  assert.ok(near < usual - 0.5 && usual < back - 0.5, `aggressive ${near}, normal ${usual}, careful ${back}`);
  const p = setup().theirs[0].player,
    mate: Parameters<typeof far>[1] = (
      r,
      s
    ) => Math.min(...r.theirs.slice(1).map((x) => s.floor.apart(r.theirs[0].path[40], x.path[40])));
  const [help, alone, lurk] = (['support', 'normal', 'lurker'] as const).map((style) => far(
    style,
    mate,
    { [p]: { style } }
  ));
  assert.ok(help < alone && alone < lurk, `support ${help}, normal ${alone}, lurker ${lurk}`);
});
test('a changed agent uses that agent, and is never called the player\'s own', () => {
  const p = setup().theirs[0].player, b = setup({ picks: { [p]: { agent: 'jett' } } }).theirs[0];
  assert.deepEqual([b.agent, b.typical], ['jett', true]);
  const used = new Set<string>();
  for (let i = 1; i <= 80; i++) for (const c of
    playRound(setup({ picks: { [p]: { agent: 'jett' } } }), i, false).theirs[0].calls) used.add(c.ability);
  assert.ok(
    used.size > 0 && [...used].every((a) => ['cloudburst', 'updraft', 'tailwind', 'blade-storm'].includes(a)),
    [...used].join()
  );
  assert.equal(setup({ picks: { [p]: { agent: 'nobody' } } }).theirs[0].agent, setup().theirs[0].agent);
});
test('only the chosen matches are used, and a drawn plan can be tried many times', () => {
  const t = files.theirs as BotTeam, one = setup({ matches: [t.matches[0].id] });
  assert.ok(one.theirs.every((b) => b.rounds <= t.matches[0].rounds));
  const m = tryMany(setup({ plan: Array(5).fill([d.maps.haven.outline[100]]) }), 10);
  assert.ok(m.rounds <= 10 && m.at.reduce((a, b) => a + b, 0) <= 5);
});
test('the voice counts the first set-ups, reads later calls, and always says Boo', () => {
  const l = (t: number, text: string, foe: boolean | null = true, boo = false) => ({
      t,
      foe,
      boo,
      cell: 0,
      who: '',
      text
    }),
    log = [
      l(0, 'a: Turret, B Site'),
      l(0, 'b: Cove, B Site'),
      l(7, 'Jazzyk1ns: Alarmbot, Garage', true, true),
      l(9, 'x would meet y near C Site', null)
    ];
  assert.deepEqual(callouts(log, -1, 0).map((s) => s.text), ['Round start. The opponent sets up 2 abilities.']);
  assert.deepEqual(
    callouts(log, 0, 8),
    [{ text: 'Boo! Jazzykins, Alarmbot, Garage. A rare play!', loud: true, who: 'boo' }]
  );
  assert.equal(callouts(log, 9, 20).length, 0);
  assert.equal(readable('L4CE 2026'), 'LaCE 2026');
});
