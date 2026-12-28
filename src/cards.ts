// The rule for a habit, and the cards made from it.
import { CLOUD9_GC, type MapData, type Row } from './data.ts';

/** Agrees with the server: a call about the opponent, a habit of ours to change, an extra drill, a job for one of our players, and an exact spot for one of our abilities. */
export type CardKind = 'stop' | 'hide' | 'rehearse' | 'job' | 'spot';
/** `habit` points to a habit in map.json. The numbers are looked up when a plan opens, so match data is never saved with it. */
export type Card = { kind: CardKind; title: string; detail: string; habit: string };

/** Smokes and recon that a defender repeats from the same place. Movement and damage abilities make poor practice cards. */
export const DEFENCE_ONLY = new Set([
  'dark-cover',
  'sky-smoke',
  'poison-cloud',
  'toxic-screen',
  'cove',
  'nebula',
  'ruse',
  'recon-bolt',
  'haunt'
]);
const BLEND = 20, MIN_ROUNDS = 15, MIN_GAMES = 2, MIN_RATE = 0.3, MIN_GAP = 0.15;

/** The player's rate, pulled towards the usual rate for that agent when there are few rounds. */
export const blended = (n: number, rounds: number, usual: number) => (n + BLEND * usual) / (rounds + BLEND);
/** A habit is common for this player, clearly more common than for others on the agent, and seen in more than one match. */
export const isHabit = (n: number, rounds: number, games: number, usual: number) => {
  const rate = blended(n, rounds, usual);
  return rounds >= MIN_ROUNDS && games >= MIN_GAMES && rate >= MIN_RATE && rate - usual >= MIN_GAP;
};

/** Something used in the team's own spawn was dropped or thrown early, so it tells a coach nothing. */
export const ownSpawn = (side: string, place: string) => place === (side === 'attack'
  ? 'Attacker spawn'
  : 'Defender spawn');

export type Habit = {
  id: string; team: string; map: string; side: string; player: string; agent: string; ability: string; place: number;
  n: number; games: number; rounds: number; played: number; usual: number; others: number; gap: number;
};

/** Every habit of a team's latest line-up on one map, strongest first. `usual` leaves the team's own rounds out. */
export function findHabits(d: MapData, team: string, map: string): Habit[] {
  const out: Habit[] = [], now = new Set(d.lineup[team] ?? []), placed = new Set(d.placed);
  for (const r of d.abilities) {
    const [t, m, side, player, agent, ability, , places] = r;
    if (t !== team || m !== map || !now.has(player) || !(placed.has(ability) || (side === 'defend' && DEFENCE_ONLY.has(
      ability)))) continue;
    const [rounds, played] = d.playerRounds[`${t}|${m}|${side}|${player}|${agent}`] ?? [0, 0],
      league = d.league[`${m}|${side}|${agent}|${ability}`];
    if (!league) continue;
    const same = (x: Row) => x[0] === t && x[1] === m && x[2] === side && x[4] === agent && x[5] === ability;
    const others = league.rounds - (d.agentRounds[`${t}|${m}|${side}|${agent}`]?.[0] ?? 0);
    for (let i = 0; i < places.length; i += 3) {
      const [place, n, games] = places.slice(i, i + 3);
      if (ownSpawn(side, d.maps[m].places[place].name)) continue;
      let elsewhere = 0;
      for (let k = 0; k < league.places.length; k += 2) if (league.places[k] === place) elsewhere =
        league.places[k + 1];
      for (const x of d.abilities) if (same(x)) for (let k = 0; k < x[7].length; k += 3) if (x[7][k]
        === place) elsewhere -= x[7][k + 1];
      if (others < MIN_ROUNDS) continue; // nobody to compare with
      const usual = elsewhere / others;
      if (isHabit(n, rounds, games, usual)) out.push({
        id: `${r.slice(0, 6).join('|')}|${place}`,
        team: t,
        map: m,
        side,
        player,
        agent,
        ability,
        place,
        n,
        games,
        rounds,
        played,
        usual,
        others,
        gap: blended(n, rounds, usual) - usual
      });
    }
  }
  return out.sort((a, b) => Number(placed.has(b.ability)) - Number(placed.has(a.ability)) || b.gap - a.gap);
}

/** The match-up the app opens on: the opponent and map with the most habits to show, then the most rounds. */
export function firstMatchUp(d: MapData): { team: string; map: string; habit: Habit | null } {
  const all = Object.keys(d.teams).filter((t) => t
    !== CLOUD9_GC).flatMap((team) => Object.keys(d.maps).filter((m) => !m.includes('-before-')).map((map) => {
    const habits = findHabits(d, team, map),
      rounds = (d.rounds[`${team}|${map}|attack`]?.[0] ?? 0) + (d.rounds[`${team}|${map}|defend`]?.[0] ?? 0);
    return { team, map, habit: habits[0] ?? null, score: habits.length * 1e6 + rounds };
  }));
  return all.sort((a, b) => b.score - a.score)[0];
}

export const nice = (id: string) => (id ? id[0].toUpperCase() + id.slice(1).replaceAll('-', ' ') : id);
const names = (d: MapData, h: Habit) => ({
  who: d.players[h.player] ?? h.player,
  what: nice(h.ability),
  where: d.maps[h.map].places[h.place].name
});

/** What a player can do about each ability, from how it works in the game. */
const SMOKE = 'Do not run through it alone. Wait until it ends, or go another way together.',
  EYE = 'Break it or step out of its view, then change your place.';
const JOB: Record<string, string> = {
  trapwire: 'Look for the wire and break it before anyone runs in.',
  spycam: 'Shoot the camera first. Until then, they see us come.',
  'cyber-cage': 'Expect the cage when you go in. Clear close corners, not only the far ones.',
  alarmbot: 'One player goes first and shoots it. A second player is ready for the fight that follows.',
  turret: 'Break the turret first, together. Alone, it shows them where you are.',
  nanoswarm: 'Do not stand still, plant or defuse there until the ground is checked.',
  trademark: 'Shoot the trap while a teammate covers you, or go another way. It slows the first player in.',
  'sonic-sensor': 'Walk, do not run or shoot, until the sensor is broken.',
  'barrier-mesh': 'Shoot the middle of the barrier, or change to the second route early.',
  gravnet: 'Spread out, so one net cannot hold two of us.',
  'arc-rose': 'Expect a flash there. Break it, or look away when you go in.',
  shear: 'A wall can cut off the first player. Go in close together.',
  razorvine: 'Stop moving if it opens on you, and let a teammate cover.',
  'dark-cover': SMOKE,
  'sky-smoke': SMOKE,
  'poison-cloud': SMOKE,
  'toxic-screen': SMOKE,
  cove: SMOKE,
  nebula: SMOKE,
  ruse: SMOKE,
  'recon-bolt': EYE,
  haunt: EYE,
};

/** A first draft in plain words. It gives an option to discuss, never a promise that it works. */
export function draft(d: MapData, kind: CardKind, h: Habit): Card {
  const { who, what, where } = names(d, h);
  if (kind === 'stop') return {
    kind, habit: h.id, title: `${who}: ${what} from ${where} (they ${h.side})`, detail: h.side === 'defend'
      ? `${JOB[h.ability]
      ?? 'Decide who deals with it before we go near.'} Keep a second route ready, because they may move it.`
      : `Agree who watches ${where}. ${JOB[h.ability]
      ?? ''} The others stay put, because they may go somewhere else.`.replace('  ', ' ')
  };
  if (kind === 'hide') return {
    kind,
    habit: h.id,
    title: `Our ${what} from ${where}`,
    detail: `${who} does this often enough to be read. Choose one: keep it, move one piece, or use it as bait.`
  };
  return {
    kind,
    habit: h.id,
    title: `Answer ${who}'s ${what}`,
    detail: `Run it five times with one of us copying ${who} from ${where}. Then run it twice with the set-up moved.`
  };
}

export function proof(d: MapData, h: Habit): string {
  const side = h.side === 'attack' ? 'attack' : 'defence', pct = (v: number) => `${Math.round(v * 100)}%`;
  return `${h.n} of ${h.rounds} rounds (${pct(h.n
    / h.rounds)}) on ${d.maps[h.map].name} ${side}, in ${h.games} of ${h.played} ${h.played === 1
    ? 'match'
    : 'matches'}. Other teams' ${nice(h.agent)} players: ${pct(h.usual)} of ${h.others.toLocaleString('en-GB')} rounds.`;
}
