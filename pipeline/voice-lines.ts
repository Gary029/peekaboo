// Every piece Boo's voice can say with the counts we have, as a list for scripts/make-voice.py.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { explained } from '../src/ability-facts.ts';
import { nice } from '../src/cards.ts';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import { lossSay, type LookBackFile } from '../src/look-back-logic.ts';
import { starSay } from '../src/player-logic.ts';
import { castOf, jobsFor, ourFive, pickCalls } from '../src/match-plan.ts';
import { lostPistolSay, pistolWins } from '../src/pistol-logic.ts';
import { callText, hearPlayer } from '../src/player-side.ts';
import { NO_BUTTON, TOPICS, type Topic } from '../src/boo-topics.ts';
import { percent, clipId, saidMove, spoken } from '../src/spoken.ts';
import { useModel } from '../src/understand.ts';
import { ULTS } from '../src/ability-use.ts';
import { ownAbilities } from '../src/boo-words.ts';
import { careful, coversFor, onWay, wayOf, waysTo } from '../src/way-in.ts';
import type { WaysFile } from './ways-types.ts';
import type { LiveData } from './live.ts';
import type { SpikeData } from './spike-types.ts';
const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));
useModel(read('boo-model'));

/** Every question on a button, and the site questions once for each site. */
export const QUESTIONS = [...Object.entries(TOPICS).filter(([k]) => !NO_BUTTON.has(k as Topic)).map(([, q]) => q),
  ...['A', 'B', 'C'].flatMap((l) => [`they rush ${l}`, `who holds ${l}`, `they stack ${l}`, `what is at ${l}`, `can we go ${l}`]),
  'who trades me on attack', 'who trades me on defence', 'we are 4v5', 'we are 5v4', 'who leads call one', 'where do they plant fastest', 'thanks boo',
  ...explained.map((a) => `what does ${nice(a)} do`), 'how long does Dark cover last', 'when should I ult', 'what is my way in on call two', 'which way do they come', 'how long is the plant', 'how long is a round',
  'how much is a vandal', 'how much is armor', 'do they push garage', 'they are defusing what do i do',
  'we planted should i hide or peek', 'what do I buy with 3k', 'what do i buy with 2k', 'what do i buy with 4k', 'what do i buy on pistol', 'where do they use viper\'s pit', 'where do they use lockdown',
  'where do they use hunter\'s fury', 'do they leave B empty', 'I had a fight with my mom',
  'who is their best player', 'what did we do wrong last time', 'should i buy an operator', 'when do we switch to call two', 'what do i do on call one', 'what do i do on call two', 'who trades me on call one', 'who trades me on call two',
  ...['A', 'B', 'C'].map((l) => `where do i smoke for a ${l} hit`), 'where do i go on defence', 'should we go A or B',
  // Answered from the plan first (src/boo-plan.ts).
  'when do we go at the latest', ...['A', 'B', 'C'].flatMap((l) => [`who goes in first at ${l}`, `where do i flash on ${l}`, `post plant on ${l}, where do i stand`])];

export function voiceLines(): Map<string, string> {
  const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), spike: SpikeData = read('spike'), ways: WaysFile = read('ways'),
    lookBack: LookBackFile = read('look-back'), last = lookBack.last, out = new Map<string, string>();
  const add = (...texts: string[]) => texts.forEach((t) => out.set(clipId(t), t)),
    say = (text: string) => add(...spoken(text)), name = (p: string) => d.players[p] ?? p;
  // Names, abilities and places, and each pair of player and ability that belongs to a known move.
  for (const m of Object.values(d.maps)) m.places.forEach((p) => say(`x: y at ${p.name}`));
  for (const [key, moves] of Object.entries(live.moves)) for (const m of moves) add(...spoken(
    `${name(m.player)}: ${nice(m.ability)} at ${d.maps[key.split('|')[1]].places[m.place].name}`));
  for (const a of d.abilities) {
    const [who, what] = saidMove(name(a[3]), nice(a[5]), '')[0].slice(0, -1).split(', ');
    say(`${who}.`);
    add(`${what}.`);
  }
  const mine = d.lineup[CLOUD9_GC].map(name), five = [1, 2, 3, 4, 5].map((i) => `Your player ${i}`);
  for (const who of [...mine, ...five]) say(`${who} would meet x near y`);
  for (const who of [...mine, ...five]) add(`${who}.`);
  for (const u of Object.values(usual)) for (const p of u.people) if (p.kind !== 'first') add(spoken(`${name(p.player)}: ${p.kind === 'op' ? 'Operator' : 'Start here'} at A Site`)[0]);
  for (const u of Object.values(usual)) for (const p of u.people) if (p.kind === 'op') say(`${name(p.player)}'s Operator could see x near y`);
  // The fixed sentences.
  for (let p = 0; p <= 100; p++) add(percent(p));
  for (const l of ['A', 'B', 'C']) say(`Likely ${l}, about 70% if they plant.`);
  for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5; b++) say(`${a} against ${b} was won 50% of the time.`);
  for (let n = 1; n <= 5; n++) for (const l of ['A', 'B', 'C']) say(`${n} of them near ${l}. Three or more is the sign to help there. Three or more means that site is full.`);
  add('Three is our sign. Send one to help.');
  for (let m = 1; m <= 10; m++) for (let n = 0; n <= m; n++) say(`You did your job in ${n} of ${m}.`);
  for (let n = 1; n <= 10; n++) {
    say(`${n} of 10 done.`);
    say(`Try ${n}. You attack. You defend. Get ready.`);
  }
  for (const l of ['A Site', 'B Site', 'C Site']) say(`You attack and go to ${l}.`);
  for (let n = 0; n <= 20; n++) say(`Round start. The opponent sets up ${n} ${n === 1 ? 'ability' : 'abilities'}.`);
  say(`B is only 50%, so do not rotate yet. No sign yet. Too few rounds like this to say. Watch for x. Expect x.
    I only have a few rounds, but look for x. I do not know what x usually have there.
    I have no clear habit for x after a plant. Go. Voice on. Boo! A rare play! No tries yet. Good. Okay, next one. Taken back.
    You are ready for a scrim. Talk to your coach: change the job, or run it again.
    The plan has no call for it, so ask your coach. When they attack. When they defend.
    We do not count their wins and losses against other teams. I know only our own matches against them. We do not know who makes the calls for them.
    We do not count how they do against a team with weak guns. I have no answer about the Operator for that question.
    I have no answer about the pistol round for that question. Say it in another way, or ask your coach.
    I did not catch that. Please say it another way. Nobody leads a call yet. The plan has no calls yet.
    Nothing about you is clear here. We have too few of their plants here. The plan names nobody for you. Stay close to your team.
    Which player are you? Choose your name on My page, then ask again. The plan has no call about that. Play your normal game, and say it early.
    I am not sure what you mean. Is it one of these?
    I did not understand that. Try "my job", "who trades me", "call one" or "it worked".
    Maybe A: 60% to 70%. Maybe B: 60% to 70%. Maybe C: 60% to 70%. The signs do not agree: A or B. Wait for one more sign. Do not rotate yet.`.replace(/\s+/g, ' '));
  add('And');
  // The calls and jobs of every plan as Eka drafts it. A coach's own words use the voice of the device.
  for (const key of new Set(Object.keys(live.moves).map((k) => k.split('|').slice(0, 2).join('|')))) {
    const [team, map] = key.split('|');
    if (team === CLOUD9_GC || map.includes('-before-')) continue;
    const ours = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, ours, last);
    const at = calls.map((_, i) => wayOf(d, ways, map, calls, calls, i)), covers = coversFor(d, ways, usual[key]?.people ?? [], team, map, at, calls, ours),
      jobs = jobsFor(d, live, team, map, calls, ours, at.map((w) => w?.from ?? null), covers);
    for (const j of jobs) say(`${j.name}, ${j.text}`);
    // The other ways that a coach can choose from the menu.
    at.forEach((w, i) => w && waysTo(d, ways, map, w.site).slice(1).forEach((x) => { const other = at.map((y, k) => (k === i ? { ...x, call: i, chosen: true } : y));
      jobsFor(d, live, team, map, calls, ours, other.map((y) => y?.from ?? null), coversFor(d, ways, usual[key]?.people ?? [], team, map, other, calls, ours)).forEach((j) => say(`${j.name}, ${j.text}`)); }));
    const orders = {
      team, map, calls, jobs, ways: at.filter((w) => w !== null), onWays: at.map((w) => (w ? onWay(d, live, ways, team, map, w) : '')),
      careful: at.map((w, i) => (w ? careful(d, live, ways, usual[key]?.people ?? [], team, map, w, calls[i].detail, covers[i], at.find((y, k) => y && k !== i), false, castOf(calls)) : '')), covers,
      foeWays: ways.foes[key], people: usual[key]?.people ?? [], sites: usual[key]?.sites,
      pistolWins: pistolWins(read('pistol'), team), lostPistol: lostPistolSay(read('pistol')),
      star: starSay(d, team, read('players')), lossSay: lossSay(lookBack.entries[key], live.meetings[team], map, d.maps[map].name)
    };
    calls.forEach((_, i) => say(callText(orders, i)));
    // What our players ask most. An answer from the plan is said with the same voice.
    // Their own abilities and their ultimate, in each moment of a round.
    const mates = [...jobs.flatMap((x) => [...[1, 2].map((n) => `who trades ${x.name} on call ${n}`), `${x.name} died, who goes first now`]), ...d.maps[map].places.filter((p) => !/^[A-C] |spawn/.test(p.name)).map((p) => `they rush ${p.name}, what do i do`)];
    const own = (j: (typeof jobs)[number]) => [...ownAbilities(d, j).map((x) => nice(x)), ...ULTS.filter((x) => x[2] === j.agent).map((x) => nice(x[1]))]
      .flatMap((x) => ['', ' on defence', ' after we plant', ' in a retake'].map((when) => `when do I use my ${x}${when}`).concat(`where do I use my ${x}`));
    for (const j of orders.jobs) for (const q of [...QUESTIONS, ...mates, ...own(j)]) {
      const a = hearPlayer(d, live, orders, q, j.player, spike);
      if (a.kind === 'answer') say(a.say);
    }
  }
  for (let i = 0; i < 3; i++) say(callText({ team: '', map: '', calls: [], jobs: [] }, i));
  for (const [id, t] of out) if (!/[a-z0-9]/i.test(t) || /^x[.!]?$|^x, y/.test(t)) out.delete(id);
  return out;
}

if (process.argv[2]) {
  const l = voiceLines();
  writeFileSync(process.argv[2], JSON.stringify([...l].map(([id, text]) => ({ id, text })), null, 1));
  console.log(`${l.size} pieces, ${[...l.values()].join(' ').length} letters`);
}
