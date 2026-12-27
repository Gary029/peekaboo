// Every piece Boo's voice can say with the counts we have, as a list for scripts/make-voice.py.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { nice } from '../src/cards.ts';
import { CLOUD9_GC, type MapData, type UsualData } from '../src/data.ts';
import type { LookBackFile } from '../src/look-back-logic.ts';
import { jobsFor, ourFive, pickCalls } from '../src/match-plan.ts';
import { lostPistolSay } from '../src/pistol-logic.ts';
import { callText, hearPlayer } from '../src/player-side.ts';
import { about, clipId, saidMove, spoken } from '../src/spoken.ts';
import type { LiveData } from './live.ts';
import type { SpikeData } from './spike-types.ts';

const read = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${n}.json`), 'utf8'));

export const QUESTIONS = ['who trades me', 'who do I trade', 'where do I smoke', 'what if it does not come', 'who has the operator', 'they rush A', 'they rush B', 'they rush C', 'what if the wall does not come', 'who goes in first', 'which site', 'who dies', 'what if they stack A', 'who trades me on attack',
  'what do I do on attack', 'what do I do on defence', 'who leads', 'who leads call one', 'what is the plan', 'where do they plant',
  'they planted C', 'how do they retake', 'what can they read about me', 'who trades me on defence', 'what should I do in the pistol', 'should I peek',
  'am I alone', 'do I go first', 'do they have an op', 'what if we lose pistol', 'what should I watch out for', 'who holds A', 'who holds B', 'who holds C',
  'where am I on defence', 'they stack B', 'they stack C', 'what if they stack C', 'first call failed, what now', 'we planted', 'we are 4v5', 'we are 5v4', 'where do I go next', 'am I the anchor',
  'should I rotate', 'what is the short version', 'who goes with me', 'where do they plant fastest', 'what do I do after the plant'];

export function voiceLines(): Map<string, string> {
  const d: MapData = read('map'), live: LiveData = read('live'), usual: UsualData = read('usual'), spike: SpikeData = read('spike'),
    last = (read('look-back') as LookBackFile).last, out = new Map<string, string>();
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
  // The fixed sentences.
  for (let p = 0; p <= 100; p += 5) add(about(p));
  for (const l of ['A', 'B', 'C']) say(`Likely ${l}, about 70% if they plant.`);
  for (let a = 0; a <= 5; a++) for (let b = 0; b <= 5; b++) say(`${a} against ${b} was won 50% of the time.`);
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
    I did not catch that. Please say it another way. Nobody leads a call yet. The plan has no calls yet.
    Nothing about you is clear here. We have too few of their plants here. The plan names nobody for you. Stay close to your team.
    Which player are you? Choose your name on My page, then ask again. The plan has no call about that. Play your normal game, and say it early.
    I am not sure what you mean. Is it one of these?
    I did not understand that. Try "my job", "who trades me", "call one" or "it worked".
    Maybe A: 60% to 70%. Maybe B: 60% to 70%. Maybe C: 60% to 70%. The signs do not agree: A or B. Wait for one more sign. Do not rotate yet.`.replace(/\s+/g, ' '));
  add('And');
  // The calls and jobs of every plan as Eka drafts it. A coach's own words use the voice of the device.
  for (const key of Object.keys(live.moves)) {
    const [team, map] = key.split('|');
    if (team === CLOUD9_GC || map.includes('-before-')) continue;
    const ours = ourFive(d, live, map), calls = pickCalls(d, usual, live, team, map, ours, last, spike);
    for (const j of jobsFor(d, live, team, map, calls, ours)) say(`${j.name}, ${j.text}`);
    const orders = {
      team, map, calls, jobs: jobsFor(d, live, team, map, calls, ours), people: usual[key]?.people ?? [], sites: usual[key]?.sites,
      lostPistol: lostPistolSay(read('pistol'))
    };
    calls.forEach((_, i) => say(callText(orders, i)));
    // What our players ask most. An answer from the plan is said with the same voice.
    for (const j of orders.jobs) for (const q of QUESTIONS) {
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
