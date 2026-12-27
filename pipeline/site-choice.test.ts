// Which site we go to first: the counting, the order of the sites, and the calls that use it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { DETAIL, PLAIN, ourFive, pickCalls, weAttack } from '../src/match-plan.ts';
import { rankSites, share, siteProof } from '../src/site-choice.ts';
import type { LiveData } from './live.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), spike = read('spike');
const maps = Object.keys(d.maps).filter((m) => !m.includes('-before-')), teams = Object.keys(d.teams).filter((t) => t !== CLOUD9_GC);

test('the counts behind each site add up', () => {
  for (const map of maps) for (const s of Object.values(live.sites![map])) {
    for (const [n, w] of [s.all, s.few, s.many]) assert.ok(w >= 0 && w <= n && n <= s.all[0]);
    assert.ok(s.few[0] + s.many[0] <= s.all[0]);
  }
});
test('the site with the best results comes first, and without counts nothing breaks', () => {
  const sites = (l: LiveData | null) => rankSites(d, l, 'haven').map((c) => c.site);
  assert.deepEqual([...sites(live)].sort(), ['A Site', 'B Site', 'C Site']);
  assert.equal(sites(null).length, 3);
  const rows = rankSites(d, live, 'haven').filter((c) => !c.rare);
  for (let i = 1; i < rows.length; i++) assert.ok(rows[i - 1].wins >= rows[i].wins);
});
test('the page shows a proof only with enough rounds', () => {
  assert.match(siteProof(live, 'haven', 'C Site'), /^All teams: when three or more attackers were near C Site at 25 seconds, they won \d+% of [\d,]+ rounds\./);
  assert.equal(siteProof(null, 'haven', 'C Site'), '');
  assert.equal(share([0, 0]), 0);
});
test('every opponent gets one main site, a sign to switch, and no count in the text', () => {
  for (const team of teams) for (const map of maps) {
    const calls = pickCalls(d, usual, live, team, map, ourFive(d, live, map), read('look-back').last), text = calls.map((c) => c.detail).join('\n');
    assert.match(text, /Go to [ABC] Site when [ABC] Site is full|Three or more there early\? Switch to [ABC] Site/, `${team} ${map}`);
    assert.ok(calls.length === 3 || (calls.length === 2 && calls[0].habit.startsWith(PLAIN)), `${team} ${map}: two calls only when we know nothing about them`);
    assert.equal(calls.filter((c) => !weAttack(c.title)).length, 1, 'always a call for our defence');
    assert.doesNotMatch(text, /\b\d+ of \d+\b/);
    for (const c of calls) assert.ok(c.detail.length <= DETAIL);
  }
});
