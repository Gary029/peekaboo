import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { callouts } from '../src/callouts.ts';
import { nice } from '../src/cards.ts';
import { isEcho } from '../src/player-side.ts';
import { clipsFor, spoken } from '../src/spoken.ts';
import { fresh, lettersFor, putAt, tell } from '../src/live-logic.ts';
import { hearPlayer } from '../src/player-side.ts';
import { script } from '../src/training.ts';
import { useModel } from '../src/understand.ts';
import { voiceLines } from './voice-lines.ts';

const dir = join(import.meta.dirname, '../public/voice');

test('the voice uses short words, gives the number on the page, and keeps what was said', () => {
  assert.deepEqual(
    spoken("Likely B, about 67% if they plant. Next, watch for melya's Toxic screen at Garage."),
    ["I think it's B!", '67 percent.', 'If they plant.', 'Watch for', 'melya, Toxic screen.', 'Garage.']
  );
  assert.deepEqual(spoken('Still open. A is only 41%, so do not rotate yet.'), ["I'm not sure yet. Don't rotate."]);
  assert.deepEqual(spoken('4 against 5 was won 31% of the time.'), ['four against five.', 'Teams win that', '31 percent.']);
  assert.deepEqual(
    spoken('Jazzyk1ns: Alarmbot, B Site'), ['Jazzykins, Alarmbot.', 'B Site.'], 'a call in a practice round');
  assert.deepEqual(
    spoken("Expect may2's Ruse at A Main when they attack, 5 of 10 rounds, and jid's Shear at B Site when they defend, 9 of 10 rounds."),
    ['Watch for', 'may2, Ruse.', 'A Main.', 'When they attack.', '50 percent.', 'And', 'jid, Shear.', 'B Site.',
      'When they defend.', '90 percent.']
  );
  assert.ok(isEcho("I think it's B 67 percent", 'Likely B, about 67% if they plant.'), 'Boo hears itself');
  assert.deepEqual(spoken('Wait for me, then go.'), ['Wait for me, then go.'], "a coach's own words stay");
});

test('every piece was recorded, and no recording is left over', () => {
  const lines = voiceLines(), have = new Set<string>(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8')));
  assert.deepEqual([...lines].filter(([id]) => !have.has(id)).map(([, t]) => t), [], 'run npm run voice');
  assert.equal(have.size, lines.size);
  assert.ok([...have].every((id) => existsSync(join(dir, `${id}.mp3`))));
});

test('Boo has a recording for every answer in a live match and in training', () => {
  const read = (n: string) => JSON.parse(readFileSync(join(dir, `../results/${n}.json`), 'utf8')),
    data = read('map'), live = read('live'), spike = read('spike'), usual = read('usual'),
    have = new Set<string>(JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'))), silent = new Set<string>();
  useModel(read('boo-model'));
  let n = 0;
  const check = (text: string) => {
    n++;
    if (!clipsFor(text, have)) silent.add(text);
  };
  for (const key of Object.keys(live.moves)) {
    const [team, map, side] = key.split('|') as [string, string, 'attack' | 'defend'], letters = lettersFor(data, map);
    for (const t of [null, 20, 45]) for (const them of [5, 3]) for (const l of [null, ...letters]) for (const plant of [null, letters[0]]) {
      const now = { ...fresh(side), t, them, plant, site: l, near: l ? { [l]: 2 } : {} };
      check(tell({ data, live, spike, team, map }, now).say);
      if (l) check(tell({ data, live, spike, team, map }, putAt(now, l, 3)).say);
    }
    for (let seed = 1; seed <= 10; seed++) for (const line of script(
      data, live, usual[`${team}|${map}`]?.sites ?? [], team, map, side, seed).lines) check(line.text);
    for (const l of letters) {
      const a = hearPlayer(data, live, { team, map, calls: [], jobs: [] }, `what is at ${l}`);
      if (a.kind === 'answer') check(a.say);
    }
  }
  // Every ability of every player in a practice round, with and without the surprise, and two players who meet.
  const line = (text: string, boo = false) => ({ t: 5, foe: true, boo, cell: 0, who: '', text });
  for (const a of data.abilities) for (const boo of [false, true]) for (const s of callouts(
    [line(`${data.players[a[3]] ?? a[3]}: ${nice(a[5])}, B Site`, boo)], 0, 9)) check(s.text);
  for (const us of ['Your player 2', 'sarie']) for (const s of callouts([line(`${us} would meet melya near Garage`)], 0, 9)) check(s.text);
  for (const s of callouts([line("edith's Operator could see sarie near A Lobby"), line("battison's Operator could see Your player 2 near A Main")], 0, 9)) check(s.text);
  for (const s of callouts([{ ...line('x'), t: 0 }], -1, 0)) check(s.text);
  assert.ok(n > 3000);
  assert.deepEqual([...silent].slice(0, 20), []);
});
