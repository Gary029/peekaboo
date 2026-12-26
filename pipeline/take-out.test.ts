import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { chatText, watchCsv } from '../src/exports.ts';
import { decide, ENOUGH, share, steps } from '../src/spike-logic.ts';
import { peAnswer, spendingAnswer } from '../src/so-what.ts';
import { findHabits } from '../src/cards.ts';
import { playRound, setUp, sites, fileNames, type Files } from '../src/round.ts';
import type { MapData, UsualData, WatchData } from '../src/data.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const d: MapData = read('map'),
  watch: WatchData = read('watch'),
  usual: UsualData = read('usual'),
  pairs = Object.keys(watch.lists).map((k) => k.split('|') as [string, string]);

test('the list of rounds has one line per round and no formulas', () => {
  for (const [t, m] of pairs) assert.equal(
    watchCsv(d, watch, t, m).trim().split('\r\n').length,
    watch.lists[`${t}|${m}`].length + 1
  );
  const [t, m] = pairs.find(([a, b]) => watch.lists[`${a}|${b}`].length)!, bad = structuredClone(watch);
  bad.lists[`${t}|${m}`][0].foe = '=1+1,"x"';
  assert.ok(watchCsv(d, bad, t, m).includes(`"'=1+1,""x"""`));
});
test('a chat message cannot mention everyone or break its own formatting', () => {
  const s = chatText(
    'A @everyone',
    [{ kind: 'stop', label: 'Stop', title: 'x*y', detail: '`z`', habit: '', proof: '' }],
    ''
  );
  assert.ok(!s.includes('@everyone'));
  assert.ok(s.includes('x\\*y'));
  assert.ok(s.includes('\\`z\\`'));
});
test('retake and hold are two sides of the same rounds, and small groups show no share', () => {
  const adv = {
    '-3': { plants: 10, wins: 1 },
    '-1': { plants: 20, wins: 6 },
    0: { plants: 40, wins: 24 },
    2: { plants: 14, wins: 14 }
  }, r = steps(adv, 'retake'), h = steps(adv, 'hold');
  assert.deepEqual(r.map((s) => s.rounds), [14, 0, 40, 20, 10]);
  assert.deepEqual(h.map((s) => s.rounds), [10, 20, 40, 0, 14]);
  assert.equal(r[2].wins + h[2].wins, 40);
  assert.equal(share(h[4]), null);
  assert.equal(share(h[1]), 6 / 20);
  assert.ok(ENOUGH > 14);
  assert.match(decide(r, 'retake', 'Haven', null).coach, /too few/);
});
test('every answer uses real numbers', () => {
  for (const [t, m] of pairs) {
    const a = peAnswer(d, false, findHabits(d, t, m), usual[`${t}|${m}`]?.people ?? []);
    if (a) assert.doesNotMatch(`${a.coach} ${a.player}`, /NaN|undefined|Infinity/);
    const s = spendingAnswer(read('spending'), t, m, 'They');
    if (s) assert.doesNotMatch(s, /NaN|undefined/);
  }
});
test('leaning to a site moves the bots there, and the same round number gives the same round', () => {
  const bot = (n: string) => read(`bots/${n}`), [team, map] = pairs.find(([t, m]) => d.rounds[`${t}|${m}|defend`]?.[0]
    > 100 && d.rounds[`3429|${m}|attack`])!, f = fileNames(team, map, 'defend');
  const files: Files = {
    theirs: bot(f.theirs),
    ours: bot(f.ours),
    leagues: { attack: bot(`everyone-${map}-attack`), defend: bot(`everyone-${map}-defend`) },
    typical: { attack: bot(`agents-${map}-attack`), defend: bot(`agents-${map}-defend`) }
  };
  const near = (focus?: number) => {
    const s = setUp(
      d,
      watch,
      files,
      { team, map, side: 'defend', seed: 1, surprise: false, focus }
    ), goal = focus ?? sites(s.g)[0], p = s.g.places[goal];
    let far = 0;
    for (let i = 1; i <= 60; i++) for (const r of playRound(s, i, false).theirs) {
      const c = r.path[40];
      far += Math.hypot((c % s.g.cols) + 0.5 - p.col, Math.floor(c / s.g.cols) + 0.5 - p.row);
    }
    return far;
  };
  const first = sites(d.maps[map])[0];
  assert.ok(near(first) < 0.9 * near());
  const s = setUp(d, watch, files, { team, map, side: 'defend', seed: 7, surprise: true, focus: first });
  assert.deepEqual(playRound(s, 7, true).log, playRound(s, 7, true).log);
});
test(
  'after-plant abilities count every planted round of the player, also from sites stored in short form',
  async () => {
    const { afterPlant } = await import('../src/spike-logic.ts'), s = read('spike');
    let seen = 0;
    const base = new Map<string, number>(),
      add = (k: string, site: string, rounds: number) => base.set(`${k}|${site}`, rounds);
    for (const a of s.abilities) add([a.team, a.map, a.side, a.player, a.agent].join('|'), a.site, a.rounds);
    for (const [k, l] of
      Object.entries(s.sparseAbilities as Record<string, [string, string, number, number, number][]>)) for (const x of
      l) add(JSON.parse(k).join('|'), x[0], x[4]);
    for (const [t, m] of pairs) for (const side of ['attack', 'defend'] as const) for (const a of
      afterPlant(s, t, m, side)) {
      seen++;
      const k = [t, m, side, a.player, a.agent].join('|');
      assert.equal(a.rounds, [...base].filter(([x]) => x.startsWith(`${k}|`)).reduce((n, [, v]) => n + v, 0));
      assert.ok(a.n <= a.rounds);
    }
    assert.ok(seen > 20);
  }
);
test('other teams are compared on every site the player played, also where the player never used it', async () => {
  const { afterPlant } = await import('../src/spike-logic.ts'),
    row = (site: string, n: number, otherN: number) => ({
      team: 't',
      map: 'm',
      side: 'attack',
      player: 'p',
      agent: 'a',
      ability: 'x',
      site,
      n,
      games: n ? 2 : 0,
      rounds: 20,
      otherN,
      others: 100,
      place: null,
      placeN: 0,
      habit: false
    });
  const [a] = afterPlant({
    all: {},
    teams: {},
    abilities: [row('A Site', 10, 0), row('B Site', 0, 100)],
    invalid: {}
  } as never, 't', 'm', 'attack');
  assert.equal(a.n / a.rounds, 0.25);
  assert.equal(a.usual, 0.5);
  assert.ok(a.gap < 0);
  const alone = afterPlant({
    all: {},
    teams: {},
    abilities: [row('A Site', 10, 50), { ...row('B Site', 0, 0), others: 0 }],
    invalid: {}
  } as never, 't', 'm', 'attack')[0];
  assert.deepEqual([alone.rounds, alone.usual], [20, 0.5], 'a site without other teams is left out');
  const s = read('spike'),
    k = (x: { team: string; map: string; side: string; player: string; agent: string }) => [
      x.team,
      x.map,
      x.side,
      x.player,
      x.agent
    ].join('|'),
    sites = Map.groupBy((await import('../src/spike-logic.ts')).allRows(s) as {
      site: string;
      ability: string;
      n: number
    }[], (x) => k(x as never));
  for (const rows of sites.values()) {
    const all = new Set(rows.map((r) => r.site)).size;
    for (const g of Map.groupBy(rows, (r) => r.ability).values()) if (g.reduce((n, r) => n + r.n, 0) >= 5
      && g.some((r) => (r as never as { games: number }).games >= 2)) assert.equal(g.length, all);
  }
});
