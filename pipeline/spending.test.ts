import test from 'node:test';
import assert from 'node:assert/strict';
import { bandOf, countSpending, currentRounds, formatShare } from './spending.ts';
import type { Round } from './types.ts';

const round = (n: number, over: Partial<Round> = {}): Round => ({
  series: 's',
  session: 1,
  game: 'g',
  map: 'haven',
  date: '2030-01-01',
  round: n,
  attack: { team: 'A', name: 'A', loadout: 9999, agents: [] },
  defend: { team: 'B', name: 'B', loadout: 19000, agents: [] },
  winner: 'A',
  winType: null,
  plant: null,
  end: 60,
  kills: [],
  casts: [],
  operator: [], ...over,
});

test('gear bands include the exact boundaries and reject missing or invalid values', () => {
  assert.deepEqual([1, 9999, 10000, 18999, 19000, 25000].map(bandOf), ['low', 'low', 'part', 'part', 'full', 'full']);
  for (const n of [0, -1, NaN, Infinity]) assert.equal(bandOf(n), null);
});

test('only valid VALORANT sessions and current versions of supported maps are included', () => {
  const rows = [
    round(2),
    round(3, { session: 2 }),
    round(4, { game: 'invalid' }),
    round(5, { game: 'other-title' }),
    round(6, { game: 'old-lotus', map: 'lotus' }),
    round(7, { game: 'new-lotus', map: 'lotus' }),
    round(8, { game: 'old-pearl', map: 'pearl' }),
    round(9, { game: 'new-pearl', map: 'pearl' }),
    round(10, { map: 'ascent' })
  ];
  const meta = [
    ['g', '1', 'val', 'True', '12.05'], ['g', '2', 'val', 'False', '12.05'],
    ['invalid', '1', 'val', 'False', '12.05'], ['other-title', '1', 'cs', 'True', '12.05'],
    ['old-lotus', '1', 'val', 'True', '12.04'], ['new-lotus', '1', 'val', 'True', '12.05'],
    ['old-pearl', '1', 'val', 'True', '11.07'], ['new-pearl', '1', 'val', 'True', '11.08'],
  ].map(([game_id, session, title, session_valid, patch]) => ({ game_id, session, title, session_valid, patch }));
  assert.deepEqual(currentRounds(rows, meta).map((r) => r.round), [2, 7, 9]);
});

test('counts both sides, wins and other teams on the same map, excluding pistol rounds', () => {
  const rows = [
    round(1), round(2), round(3, { winner: 'B', attack: { ...round(3).attack, loadout: 10000 } }),
    round(13, { winner: 'B' }), round(14, { winner: 'B' }), round(2, { game: 'other-map', map: 'split' })
  ];
  const result = countSpending(rows, ['A', 'B', 'C'], ['haven', 'split']);
  assert.deepEqual(result['A|haven'].team, {
    rounds: 3, afterLoss: 1, bands: {
      low: { rounds: 2, wins: 1, afterLoss: 1 },
      part: { rounds: 1, wins: 0, afterLoss: 0 },
      full: { rounds: 0, wins: 0, afterLoss: 0 },
    }
  });
  assert.deepEqual(result['A|haven'].others, result['B|haven'].team);
  assert.deepEqual(result['C|haven'].others.rounds, 6);
  assert.equal(result['A|split'].team.rounds, 1);
});

test('other teams include all other teams, not the selected team, and are weighted by rounds', () => {
  const c = { team: 'C', name: 'C', loadout: 18000, agents: [] };
  const rows = [round(2), round(3), round(2, { game: 'h', attack: c, winner: 'C' })];
  const result = countSpending(rows, ['A', 'B', 'C'], ['haven']);
  assert.equal(result['A|haven'].team.rounds, 2);
  assert.equal(result['A|haven'].others.rounds, 4);
  assert.equal(result['A|haven'].others.bands.part.rounds, 1);
  assert.equal(result['A|haven'].others.bands.part.wins, 1);
  assert.equal(result['B|haven'].others.rounds, 3);
  assert.equal(result['C|haven'].others.rounds, 5);
});

test(
  'previous loss uses the immediately preceding round in the same game and session, regardless of input order or side changes',
  () => {
    const flipped = round(
      14,
      { attack: { ...round(1).defend, loadout: 10000 }, defend: { ...round(1).attack, loadout: 19000 }, winner: 'A' }
    );
    const rows = [
      flipped, round(2, { game: 'missing' }), round(3), round(2), round(13, { winner: 'B' }), round(1, { winner: 'B' }),
      round(3, { game: 'unknown', winner: 'A' }), round(2, { game: 'unknown', winner: null }),
      round(4, { session: 2 }), round(3, { game: 'other', winner: 'B' })
    ];
    const a = countSpending(rows, ['A'], ['haven'])['A|haven'].team;
    assert.equal(a.afterLoss, 2);
    assert.equal(a.bands.low.afterLoss, 1);
    assert.equal(a.bands.full.afterLoss, 1);
  }
);

test('missing loadouts and unknown outcomes never produce misleading wins', () => {
  const rows = [
    round(2, { attack: { ...round(2).attack, loadout: 0 } }),
    round(3, { winner: null }),
    round(4, { winner: 'X' })
  ];
  const a = countSpending(rows, ['A'], ['haven'])['A|haven'].team;
  assert.equal(a.rounds, 0);
});

test('each share applies the minimum to its own denominator', () => {
  assert.equal(formatShare(5, 14), 'not enough data (14 rounds)');
  assert.equal(formatShare(5, 15), '5 of 15 rounds (33%)');
  assert.equal(formatShare(0, 0), 'not enough data (0 rounds)');
});
