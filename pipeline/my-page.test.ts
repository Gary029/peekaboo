import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import type { LiveData } from './live.ts';
import { jobsFor, ourFive, pickCalls } from '../src/match-plan.ts';
import { myPage, TELLS } from '../src/my-page.ts';
import type { Orders } from '../src/player-side.ts';
import { fair } from './watch.ts';

const read = (n: string) => JSON.parse(readFileSync(new URL(`../public/results/${n}.json`, import.meta.url), 'utf8'));
const d: MapData = read('map'), usual: UsualData = read('usual'), live: LiveData = read('live');
const orders = (team: string, map: string): Orders => {
  const five = ourFive(d, live, map),
    calls = pickCalls(d, usual, live, team, map, five);
  return {
    team,
    map,
    calls,
    jobs: jobsFor(d, live, team, map, calls, five),
    proofs: calls.map((c) => `proof of ${c.habit}`)
  };
};

test('every player gets one job, at most two own habits and one thing to practise', () => {
  for (const team of Object.keys(d.teams).filter((t) => t !== CLOUD9_GC)) for (const map of
    Object.keys(d.maps).filter((m) => !m.includes('-before-'))) {
    const o = orders(team, map);
    for (const p of d.lineup[CLOUD9_GC]) {
      const x = myPage(d, usual, o, p)!;
      assert.equal(x.job.player, p);
      assert.ok(x.tells.length <= TELLS && x.tells.every((h) => h.player === p && h.team === CLOUD9_GC && h.map
        === map));
      assert.ok(x.practise.what && x.practise.done);
      assert.equal(!!x.watch, o.calls.length > 0);
      if (x.watch) {
        assert.equal(x.watch.title, o.calls[x.watch.call - 1].title);
        assert.match(x.job.text, new RegExp(`call ${x.watch.call}\\b`, 'i'));
        assert.ok(x.watch.proof.endsWith(o.calls[x.watch.call - 1].habit));
      }
    }
  }
});
test('a call the coach emptied is not shown, and a stranger has no page', () => {
  const o = orders('52324', 'haven'), p = d.lineup[CLOUD9_GC][0], n = o.jobs.find((j) => j.player === p)!.call!;
  o.calls[n] = { ...o.calls[n], title: ' ' };
  assert.notEqual(myPage(d, usual, o, p)!.watch?.call, n + 1);
  assert.equal(myPage(d, usual, o, 'nobody'), null);
});
test('Boo shows at most three plays for each player, in the same order', () => {
  assert.deepEqual(
    fair(['a1', 'a2', 'a3', 'a4', 'b1', 'a5', 'c1', 'c2'], (x) => x[0], 6),
    ['a1', 'a2', 'a3', 'b1', 'c1', 'c2']
  );
  for (const l of Object.values(read('watch').lists) as { player: string }[][]) for (const p of
    new Set(l.map((x) => x.player))) assert.ok(l.filter((x) => x.player === p).length <= 3);
});
