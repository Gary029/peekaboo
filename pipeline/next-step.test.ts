// What a practice round says to do next, and our defence call as five who hold their sites.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import type { MapData, UsualData, WatchData } from '../src/data.ts';
import { jobsFor, ourFive, ownTool, pickCalls, weAttack } from '../src/match-plan.ts';
import { typeOf } from '../src/agent-types.ts';
import { aboutOf, actCall, fileNames, playRound, roundFor, runOfCall, setUp, spawn, type CallOrders, type CallRun, type Picks, type Side } from '../src/round.ts';
import { coversFor, wayOf } from '../src/way-in.ts';
import { nextStep, resultOfHold, runOfHold, tryHoldMany } from '../src/next-step.ts';
import { stays, wayWords, type Orders } from '../src/player-side.ts';

const at = (n: string) => join(import.meta.dirname, `../public/results/${n}.json`), read = (n: string) => JSON.parse(readFileSync(at(n), 'utf8'));
const d = read('map') as MapData, live = read('live'), usual = read('usual') as UsualData, ways = read('ways'), watch = read('watch') as WatchData, last = read('look-back').last;
const plan = (team: string, map: string) => {
  const five = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, five, last), wayIns = calls.map((_, i) => wayOf(d, ways, map, calls, [], i)), covers = coversFor(d, ways, usual[`${team}|${map}`].people, team, map, wayIns, calls, five);
  return { five, orders: { team, map, calls, covers, jobs: jobsFor(d, live, team, map, calls, five, wayIns.map((w) => w?.from ?? null), covers), ways: wayIns.filter((w) => w !== null) } as Orders & CallOrders };
};
const side = (team: string, map: string, s: Side, picks: Picks) => {
  const n = fileNames(team, map, s);
  return existsSync(at(`bots/${n.theirs}`)) && existsSync(at(`bots/${n.ours}`)) ? setUp(d, watch, { theirs: read(`bots/${n.theirs}`), ours: read(`bots/${n.ours}`), leagues: { attack: read(`bots/everyone-${map}-attack`), defend: read(`bots/everyone-${map}-defend`) },
    typical: { attack: read(`bots/agents-${map}-attack`), defend: read(`bots/agents-${map}-defend`) } }, { team, map, side: s, seed: 1, surprise: false, picks }) : null;
};
const name = (p: string) => d.players[p] ?? p, all = Object.keys(usual).map((k) => k.split('|')).filter(([, m]) => d.maps[m]);

test('every call of every plan ends with a result and one next step', () => {
  let attack = 0, defend = 0;
  for (const [team, map] of all) {
    const { orders } = plan(team, map);
    orders.calls.forEach((c, i) => {
      const ours = weAttack(c.title), about = aboutOf(c.habit), s = side(team, map, ours ? 'defend' : 'attack', about ? { [about.player]: { agent: about.agent } } : {}), w = orders.ways!.find((x) => x.call === i);
      if (!s) return;
      const run: CallRun | null = ours ? w ? runOfCall(s.g, s.floor, orders, w) : null : runOfHold(s.g, s.floor, orders, i);
      if (!run) return;
      const home = spawn(s.g, s.floor, ours ? 'attack' : 'defend'), a = actCall(s, run, home, 1), seed = roundFor({ ...s, plan: a.paths }, run, a, 1), b = actCall(s, run, home, seed), r = playRound({ ...s, plan: b.paths, names: run.names, casts: b.casts }, seed, false);
      const next = nextStep(s.g, s.floor, run, r, b, name, (_, busy) => { for (const j of orders.jobs) if (!busy.includes(j.name)) { const t = ownTool(d, map, { ...j, type: j.agent ? typeOf(j.agent) : null, here: true }, true); if (t) return { name: j.name, ability: t }; } return null; });
      assert.ok(next.length > 20 && next.length < 260 && !/undefined|NaN|null/.test(next), `${team} ${map} ${i}: ${next}`);
      if (ours) attack++; else { defend++; const l = resultOfHold(s.g, s.floor, run, r, name); assert.ok(l.length >= 3 && l.every((x) => !/undefined|NaN/.test(x)), l.join(' ')); }
    });
  }
  assert.ok(attack > 20 && defend > 20, `${attack} ${defend}`);
});
test('the defence call of SEN Otters on Lotus: five on their sites, and a count of where three come first', () => {
  const [team, map] = all.find(([t, m]) => t === '55796' && m === 'lotus')!, { orders } = plan(team, map), i = orders.calls.findIndex((c) => !weAttack(c.title)), about = aboutOf(orders.calls[i].habit), s = side(team, map, 'attack', about ? { [about.player]: { agent: about.agent } } : {})!, run = runOfHold(s.g, s.floor, orders, i)!;
  assert.equal(run.hold!.sites.length, 5);
  const m = tryHoldMany(s, run, spawn(s.g, s.floor, 'defend'), 40);
  assert.equal(m.none + m.sites.reduce((n, x) => n + x.n, 0), m.rounds);
});
test('the words beside our way in never tell another thing than the job', () => {
  for (const [team, map] of all) {
    const { orders } = plan(team, map);
    for (const w of orders.ways!) for (const j of orders.jobs) {
      const say = wayWords(orders, j.player, w.call), watches = !!stays(orders, j.player, w.call);
      if (watches) continue;
      if (/watch our back/.test(j.text.split('\n')[0]) && !/Call 2/.test(j.text)) assert.match(say, /watch our back/, `${team} ${map} ${j.name}`);
      assert.ok((say === 'You go in first.') === j.first.includes(w.call), `${team} ${map} ${j.name}: ${say}`);
    }
  }
});
test('"gia smokes A Long first" is added to the job and does not take the site smoke away', () => {
  const five = ourFive(d, live, 'haven'), calls = pickCalls(d, usual, live, '52324', 'haven', five, last).map((c, i) => (i === 1 ? { ...c, detail: c.detail.replace('\n', ' gia smokes A Long first.\n') } : c)), at2 = calls.map((_, i) => wayOf(d, ways, 'haven', calls, [], i)),
    covers = coversFor(d, ways, usual['52324|haven'].people, '52324', 'haven', at2, calls, five), gia = jobsFor(d, live, '52324', 'haven', calls, five, at2.map((w) => w?.from ?? null), covers).find((j) => j.name === 'gia')!;
  assert.match(gia.text, /Call 2: smoke A Long, then A Site, with Dark cover\./);
});
