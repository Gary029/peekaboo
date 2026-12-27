// Words for the pistol screen, its practice cards, the coach page and the list of rounds. The numbers come from pipeline/pistol.ts.
import type { PistolData, PistolSide, PistolUse } from '../pipeline/pistol.ts';
import { nice, type Card } from './cards.ts';
import type { MapData } from './data.ts';
import { csv } from './exports.ts';

export type PistolCheck = {
  uses: { tests: number; players: number; before: number; next: number; others: number };
  sites: { tests: number; same: number; others: number }
};
export type Side = 'attack' | 'defend';
/** Fewer lost pistols than this say too little about one team, so all teams are used. */
export const ENOUGH_HALVES = 10;
const pct = (v: number) => `${Math.round(100 * v)}%`;
export const useTitle = (d: MapData, map: string, u: PistolUse) => `${d.players[u.player]
?? u.player}: ${nice(u.ability)} at ${d.maps[map].places[u.place].name}`;
export const useProof = (u: PistolUse) => `In ${u.n} of ${u.pistols} pistol rounds on ${nice(u.agent)}. Other teams: ${pct(
  u.otherN / u.others)}, from ${u.others} pistol rounds.`;

/** What they did in the round after a lost pistol, or null when there are too few. */
export function secondRound(p: PistolData, team: string): { bought: number; halves: number } | null {
  const a = p.teams[team]?.afterLoss;
  return a && a.halves >= ENOUGH_HALVES ? a : null;
}

/** The answer first. */
export function pistolSay(
  d: MapData,
  p: PistolData,
  check: PistolCheck | null,
  team: string,
  map: string,
  side: Side
): { coach: string; player: string } {
  const name = d.teams[team],
    u = p.sides[`${team}|${map}|${side}`]?.uses[0],
    own = secondRound(p, team),
    all = p.all,
    saved = all.saved.halves / (all.saved.halves + all.bought.halves);
  const later = own
    ? `${name} saved in ${own.halves - own.bought} of ${own.halves} halves after losing the pistol.`
    : `Teams that lost the pistol saved in ${pct(saved)} of halves.`;
  return {
    coach: u ? `Have an answer ready for ${d.players[u.player]
      ?? u.player}'s ${nice(u.ability)} at ${d.maps[map].places[u.place].name}.${check && check.uses.tests
        ? ` Keep a second plan: habits like this came back in only ${pct(check.uses.next)} of later pistol rounds.`
        : ''}`
      : `No clear pistol habit found for ${name} on ${d.maps[map].name} when they ${side}. Run your own best pistol plan.`,
    player: `If we win the pistol, take care in the next round. ${later} Saving teams still won round two ${pct(all.saved.win2
      / all.saved.halves)} of the time, in ${all.saved.halves.toLocaleString('en-GB')} halves.`,
  };
}

export function pistolCard(d: MapData, map: string, side: Side, u: PistolUse): Card {
  const who = d.players[u.player] ?? u.player, what = nice(u.ability), where = d.maps[map].places[u.place].name;
  return {
    kind: 'rehearse', habit: '', title: `Pistol: beat ${who}'s ${what}`.slice(0, 80),
    detail: `Start a pistol round on ${d.maps[map].name} with 800 credits each. We ${side === 'attack'
      ? 'defend'
      : 'attack'}. One of us copies ${who} and uses ${what} at ${where}. Play it five times: three times with the habit, two times without it. Then play the next round with ${side
    === 'attack' ? 'them' : 'the other side'} saving.`
  };
}

/** The pistol rounds as a spreadsheet, so an analyst can find them in the recordings. */
export const pistolCsv = (d: MapData, s: PistolSide, team: string, map: string, side: Side) => csv([
  ['date', 'team', 'against', 'map', 'map number', 'round', 'side', 'result'],
  ...s.watch.map((r) => [
    r.date,
    d.teams[team],
    r.foe,
    d.maps[map].name,
    r.number,
    r.round,
    side === 'attack' ? 'attack' : 'defence',
    r.won ? 'won' : 'lost'
  ])
]);

/** Up to three lines for the printed coach page: their clearest habit on each side, and what they do after a lost pistol. */
export function pistolLines(d: MapData, p: PistolData, team: string, map: string): string[] {
  const lines = ([
    'attack',
    'defend'
  ] as const).flatMap((side) => {
    const u = p.sides[`${team}|${map}|${side}`]?.uses[0];
    return u ? [`When they ${side}: ${useTitle(d, map, u)}. ${useProof(u)}`] : [];
  }), own = secondRound(p, team);
  return own
    ? [...lines, `After a lost pistol they saved in ${own.halves - own.bought} of ${own.halves} halves.`]
    : lines;
}

/** How often this team won the pistol round, on all maps together. */
export function pistolWins(p: PistolData, team: string): string | undefined {
  const t = p.teams[team];
  return t && t.pistols >= 10 ? `They won ${t.won} of ${t.pistols} pistol rounds, on all maps together.` : undefined;
}
/** For our own side: what saving and buying after a lost pistol did for all teams. */
export function lostPistolSay(p: PistolData): string {
  const { saved, bought } = p.all, of = (a: typeof saved, k: 'win2' | 'win3') => pct(a[k] / a.halves);
  return `After a lost pistol, teams that bought won round two ${of(bought, 'win2')} of the time, and teams that saved ${of(saved, 'win2')}. Round three: ${of(bought, 'win3')} and ${of(saved, 'win3')}. Your coach decides.`;
}
