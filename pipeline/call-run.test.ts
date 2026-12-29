// The answer to a wall that stands alone, and a call played out in the practice round.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { MapData, UsualData, WatchData } from '../src/data.ts';
import { findHabits } from '../src/cards.ts';
import { aloneProof, joinDo, jobsFor, ourFive, pickCalls, splitDo } from '../src/match-plan.ts';
import { Floor, meetings, sight } from '../src/bots.ts';
import { aboutOf, actCall, cueOf, fileNames, FULL, holds, tidy, tryCallMany, nearSite, pathsOfCall, playRound, resultOf, roundFor, runOfCall, setUp, spawn } from '../src/round.ts';
import { careful, coversFor, operatorSeen, smokeIdea, wayOf } from '../src/way-in.ts';
import type { LookBackFile } from '../src/look-back-logic.ts';
import { countAlone, countPosts } from './stand.ts';
import type { LiveData } from './live.ts';
import type { WaysFile } from './ways-types.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
const d = read('map') as MapData, live = read('live') as LiveData, usual = read('usual') as UsualData, ways = read('ways') as WaysFile, watch = read('watch') as WatchData;
const team = '52324', map = 'haven', five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, (read('look-back') as LookBackFile).last), at = calls.map((_, i) => wayOf(d, ways, map, calls, [], i)),
  jobs = jobsFor(d, live, team, map, calls, five, at.map((w) => w?.from ?? null));

test('a wall that nobody stands behind is watched by one player, and the others go', () => {
  const we = splitDo(calls[1].detail)[0];
  assert.match(we, /Toxic screen usually stands alone\. sarie watches Garage while the others go\./);
  assert.match(jobs.find((j) => j.name === 'sarie')!.text, /watch Garage alone, so the others can go\./);
  assert.doesNotMatch(jobs.find((j) => j.name === 'marceline')!.text, /watch Garage/);
});
test('the count behind it is shown apart from the call, and only where it is clear', () => {
  const wall = findHabits(d, team, map).find((h) => h.ability === 'toxic-screen' && h.side === 'defend')!;
  assert.match(aloneProof(d, live, wall), /in 59 of 69 rounds\./);
  for (const [k, l] of Object.entries(live.moves)) for (const m of l) if (m.alone !== undefined) assert.ok(m.alone >= 5 && m.n - m.alone >= 5, `${k}: a small part shows`);
  assert.equal(countAlone([], { places: [], near: [] } as never, 'x', 'y', 0, () => []), null);
});
const names = fileNames(team, map, 'defend'), files = { theirs: read(`bots/${names.theirs}`), ours: read(`bots/${names.ours}`),
  leagues: { attack: read('bots/everyone-haven-attack'), defend: read('bots/everyone-haven-defend') }, typical: { attack: read('bots/agents-haven-attack'), defend: read('bots/agents-haven-defend') } };
const s = setUp(d, watch, files, { team, map, side: 'defend', seed: 1, surprise: false }), home = spawn(s.g, s.floor, 'attack'), people = usual[`${team}|${map}`].people, who = (p: string) => d.players[p] ?? p;
/** Call 2 as the coach left it: `add` is typed behind our words. */
const play = (add = '') => {
  const [we, not] = splitDo(calls[1].detail), c = calls.map((x, i) => (i === 1 ? { ...x, detail: joinDo(`${we} ${add}`.trim(), not) } : x)), covers = coversFor(d, ways, people, team, map, at, c, five),
    run = runOfCall(s.g, s.floor, { calls: c, jobs, covers, ways: at.filter((w) => w !== null) }, at[1]!)!, acted = pathsOfCall(run, home, s.floor, s.g.near), setup = { ...s, plan: acted.paths, names: run.names, casts: acted.casts };
  return { run, acted, setup, covers, seed: roundFor(setup, run, acted, 1) };
};
test('call 2 starts at C, and we switch in a round where C is full', () => {
  const { run, acted, setup, seed } = play(), round = playRound(setup, seed, false), said = resultOf(s.g, run, round, who, { switchAt: acted.switchAt });
  assert.equal(run.names[run.first], 'marceline');
  assert.equal(run.look?.site, 'C Site');
  assert.ok(acted.paths.every((p) => s.g.places[s.g.near[p[acted.switchAt! * 2]]].name === run.look!.at), 'all five look from the same place');
  assert.ok(nearSite(s.g, round.theirs, 'C Site', acted.switchAt!) >= FULL);
  assert.match(said[0], /near C Site\. That is full, so we switched\./);
  assert.match(said[1], /^\d of 4 reached A Site/);
  assert.equal(run.watcher?.at, 'Garage');
  assert.match(said.at(-1)!, /sarie (?:met|watched)/);
});
test('the coach writes a smoke, and it is played before the flash of the plan', () => {
  // The flash for A Long, and the site smoke that stands in gia's job.
  assert.deepEqual(play().run.casts.map((c) => `${c.name} ${c.place}`), ['yunie A Long', 'gia A Site']);
  const { run, acted, covers } = play('gia smokes A Long first.');
  assert.deepEqual(run.casts.map((c) => [c.name, c.smoke, c.place]), [['gia', true, 'A Long'], ['yunie', false, 'A Long']]);
  assert.ok(acted.casts[0].t < acted.casts[1].t && acted.casts[0].t >= acted.switchAt!);
  assert.match(careful(d, live, ways, people, team, map, at[1]!, '', covers[1]), /gia uses Dark cover at A Long, then yunie uses Curveball there\. After that marceline goes in\./i);
  // Words that name no real place or no smoke add nothing: only the plan's flash and the site smoke of a job are played.
  for (const no of ['gia smokes the Moon first.', 'sarie smokes A Long.', 'nobody smokes A Long.']) assert.ok(play(no).run.casts.every((c) => `${c.name} ${c.place}` === 'yunie A Long' || `${c.name} ${c.place}` === 'gia A Site'), no);
});
test('a smoke hides and a flash blinds, only near them and only while they last', () => {
  const row = { cols: 12, rows: 1, outline: Array.from({ length: 12 }, (_, i) => i), near: Array(12).fill(0) }, f = new Floor(row), us = [[0, 1, 2, 3, 4, 5]], foe = [[6, 6, 6, 6, 6, 6]];
  const first = (x: Parameters<typeof meetings>[4]) => meetings(us, foe, f, 3, x)[0];
  assert.deepEqual([first([]).cell, first([]).blind], [3, undefined]);
  assert.equal(first([{ t: 0, cell: 6, smoke: true, seconds: 15 }]).cell, 5);
  assert.equal(first([{ t: 0, cell: 6, smoke: true, seconds: 1 }]).cell, 3);
  assert.equal(first([{ t: 1, cell: 6, smoke: false, seconds: 2 }]).blind, true);
  assert.equal(first([{ t: 0, cell: 6, smoke: false, seconds: 1 }]).blind, undefined);
});
test('with the wall they stand about the same, and small counts stay hidden', () => {
  const wall = findHabits(d, team, map).find((h) => h.ability === 'toxic-screen' && h.side === 'defend')!, m = live.moves[`${team}|${map}|defend`].find((x) => x.ability === 'toxic-screen' && x.alone !== undefined)!;
  assert.deepEqual(m.posts!.rounds, [69, 19]);
  assert.match(aloneProof(d, live, wall), /it warns about Garage\. It does not show which site is better\.$/);
  for (const l of Object.values(live.moves)) for (const x of l) if (x.posts) assert.ok(Math.min(...x.posts.rounds) >= 10);
  assert.equal(countPosts([], { places: [], near: [] } as never, 'x', 'y', 0, () => []), null);
});
test('with their Operator at A Long, a smoke there keeps us out of its view', () => {
  const x = people.find((p) => p.kind === 'op' && p.side === 'defend')!, seen = operatorSeen(d, team, map, x)!, [we] = [splitDo(calls[1].detail)[0]];
  assert.deepEqual([who(x.player), x.n, x.rounds, d.maps[map].places[seen.place].name, seen.at, seen.n], ['edith', 31, 88, 'A Long', 17, 31]);
  const op = holds(s.g, s.floor, { player: x.player, place: seen.place }), covers = coversFor(d, ways, people, team, map, at, calls, five);
  // The offer is for the coach. Once it is in the call, it is gone.
  assert.equal(smokeIdea(d, ways, people, team, map, at[1]!, calls[1], five, covers[1]), 'gia smokes A Long first.');
  assert.equal(smokeIdea(d, ways, people, team, map, at[0]!, calls[0], five, covers[0]), null);
  assert.ok(!we.includes('gia smokes'));
  const smoked = play('gia smokes A Long first.'), plain = play();
  assert.equal(smokeIdea(d, ways, people, team, map, at[1]!, calls[1], five, smoked.covers[1]), null);
  const far = (p: ReturnType<typeof play>) => { let n = 0; for (let k = 1; k <= 100; k++) { const r = playRound({ ...p.setup, op }, k, true), i = r.theirs.findIndex((y) => y.player === x.player);
    assert.equal(s.g.places[s.g.near[r.theirs[i].path[40]]].name, 'A Long'); assert.ok(!r.log.some((l) => l.boo && l.who === 'edith'));
    if (r.meets.some((m) => m.far)) n++; assert.ok(r.meets.every((m) => !m.far || m.theirs === i)); } return n; };
  const [a, b] = [far(plain), far(smoked)];
  assert.ok(b < a);
  // Off is the round as it was.
  assert.deepEqual(playRound({ ...plain.setup, op: null }, 759, false), playRound(plain.setup, 759, false));
});
test('the Operator sees over open ground only, not around a corner and not through a smoke', () => {
  const g = { cols: 12, rows: 2, outline: [...Array.from({ length: 12 }, (_, i) => i), 12], near: Array(24).fill(0) }, f = new Floor(g), us = [[0, 1, 2, 3, 4, 5]], foe = [[10, 10, 10, 10, 10, 10]];
  assert.equal(sight(f, 0, 9), null); // too far
  assert.equal(sight(f, 12, 3), null); // no floor between
  assert.deepEqual([meetings(us, foe, f, 3, [], 0)[0].cell, meetings(us, foe, f, 3, [], 0)[0].far], [2, true]);
  assert.equal(meetings(us, foe, f, 3)[0], undefined);
  assert.equal(meetings(us, foe, f, 3, [{ t: 0, cell: 8, smoke: true, seconds: 15 }], 0)[0], undefined);
});

/** Any attack call of any opponent, as the practice screen plays it. */
function callOf(t: string, m: string, i: number) {
  const f = ourFive(d, live, m), c = pickCalls(d, usual, live, t, m, f, (read('look-back') as LookBackFile).last), w = c.map((_, k) => wayOf(d, ways, m, c, [], k)), cov = coversFor(d, ways, usual[`${t}|${m}`]?.people ?? [], t, m, w, c, f),
    o = { calls: c, jobs: jobsFor(d, live, t, m, c, f, w.map((x) => x?.from ?? null), cov), covers: cov, ways: w.filter((x) => x !== null) }, n = fileNames(t, m, 'defend'), need = aboutOf(c[i].habit)!;
  const set = setUp(d, watch, { theirs: read(`bots/${n.theirs}`), ours: read(`bots/${n.ours}`), leagues: { attack: read(`bots/everyone-${m}-attack`), defend: read(`bots/everyone-${m}-defend`) }, typical: { attack: read(`bots/agents-${m}-attack`), defend: read(`bots/agents-${m}-defend`) } },
    { team: t, map: m, side: 'defend', seed: 1, surprise: false, picks: { [need.player]: { agent: need.agent } } }), start = spawn(set.g, set.floor, 'attack');
  return { set, start, need, run: runOfCall(set.g, set.floor, o, w[i]!)! };
}
test('call 1 is played as written: two look at B for the Alarmbot, the others wait, then all go to C', () => {
  const { set, start, run } = callOf(team, map, 0), a = actCall(set, run, start, 1), seed = roundFor(set, run, a, 1), r = playRound({ ...set, plan: a.paths, casts: a.casts, names: run.names }, seed, false), cue = cueOf(run, r.theirs, set.g.near, who), said = resultOf(set.g, run, r, who, { ...a, cue }),
    at = (i: number, t: number) => set.g.places[set.g.near[a.paths[i][Math.round(t / 0.5)]]].name;
  assert.deepEqual([run.peek?.at, run.peek?.who.map((i) => run.names[i])], ['B Site', ['yunie', 'marceline']]);
  assert.ok(cue !== null && cue <= a.lookAt! + 2.5);
  for (const i of [1, 2, 4]) assert.equal(at(i, a.lookAt! + 2), 'C Lobby', run.names[i]);
  for (let i = 0; i < 5; i++) { assert.equal(a.paths[i][a.goAt! * 2], a.paths[0][a.goAt! * 2], 'all stand together before we go'); assert.ok(a.paths[i].slice(0, a.goAt! * 2).every((c) => set.g.near[c] !== run.place), 'nobody is on C before we go'); assert.equal(set.g.near[a.paths[i].at(-1)!], run.place); }
  assert.match(said[0], /yunie and marceline looked at B Site after \d+ seconds\. Jazzyk1ns's Alarmbot was there: shoot it/);
  assert.match(said[2], /gia's Dark cover at C Site, then yunie went in\./);
  assert.match(resultOf(set.g, run, r, who, { ...a, cue: null })[0], /No Alarmbot there this time/);
});
test('a call about Razorvine has the player on Vyse, and waits for its end', () => {
  const sen = Object.keys(d.teams).find((t) => d.teams[t] === 'SEN Otters')!, { set, start, run, need } = callOf(sen, 'lotus', 0);
  assert.deepEqual([who(need.player), need.agent, set.theirs.find((b) => b.player === need.player)!.agent], ['invert', 'vyse', 'vyse']);
  const seed = roundFor(set, run, actCall(set, run, start, 1), 1), a = actCall(set, run, start, seed), r = playRound({ ...set, plan: a.paths }, seed, false), cue = cueOf(run, r.theirs, set.g.near, who)!;
  assert.ok(cue !== null && a.goAt! >= cue + run.peek!.wait);
  assert.equal(aboutOf('usual|52324|haven|op|defend|1|x'), null);
});
test('a hundred rounds of a call show what the smoke does, only in rounds that suit it', () => {
  const x = people.find((p) => p.kind === 'op' && p.side === 'defend')!, op = holds(s.g, s.floor, { player: x.player, place: operatorSeen(d, team, map, x)!.place }), smoked = play('gia smokes A Long first.'), m = tryCallMany({ ...s, op }, smoked.run, home), off = tryCallMany(s, smoked.run, home);
  assert.ok(m.seenBare > 0.9 * m.rounds && m.seen < 0.1 * m.rounds, JSON.stringify(m));
  // The numbers that our film tells.
  assert.deepEqual([off.rounds, off.later, off.blind, off.same], [100, 13, 1, 86]);
  assert.ok(off.tried > off.rounds);
});
test('five who meet the same player at once are one line', () => {
  const line = (t: number, text: string, foe = 'foe0') => ({ t, foe: null, boo: false, cell: 0, who: '', text, about: ['us0', foe] });
  assert.deepEqual(tidy([line(5, 'gia would meet evv near A Site'), line(5.5, 'sarie would meet evv near A Long'), line(6, 'yunie would meet evv near A Site'), line(6, 'gia would meet edith near A Site', 'foe1'), line(9, 'leelee would meet evv near A Site')]).map((l) => l.text),
    ['gia, sarie and yunie would meet evv near A Site', 'gia would meet edith near A Site', 'leelee would meet evv near A Site']);
  assert.deepEqual(tidy([line(5, "edith's Operator could see gia near A Lobby"), line(6, "edith's Operator could see yunie near A Lobby")]).map((l) => l.text), ["edith's Operator could see gia and yunie near A Lobby"]);
});
