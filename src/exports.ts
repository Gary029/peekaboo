// What a coach can take out of Peekaboo: a message for the team chat, a list of rounds to watch, and a drill for a custom game.
import { nice, type Card, type Habit } from './cards.ts';
import { roundClock } from './last-match.ts';
import type { MapData, WatchData } from './data.ts';

export type Sheet = 'coach' | 'players' | 'drill';

/** Plain text that also looks right in Discord. */
export function chatText(
  title: string,
  cards: (Card & { label: string; proof: string })[],
  notes: string,
  link?: string
): string {
  // Discord reads these signs as formatting or as a mention.
  const safe = (s: string) => s.replace(/([*_~`|>])/g, '\\$1').replace(/@/g, '@\u200b');
  return [
    `**${safe(title)}**`,
    ...cards.filter((c) => c.title.trim()).map((c) => [
      `**${c.label}: ${safe(c.title)}**`,
      safe(c.detail),
      c.proof && `Why: ${safe(c.proof)}`
    ].filter(Boolean).join('\n')),
    notes.trim() && `**Notes**\n${safe(notes.trim())}`,
    'Past habits, not predictions. For use before the match.',
    link
  ].filter(Boolean).join('\n\n');
}

export function csv(rows: (string | number)[][]): string {
  // A cell that starts with one of these signs would run as a formula in a spreadsheet.
  const cell = (v: string | number) => {
    const s = String(v),
      t = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** Boo's rounds as a spreadsheet, so an analyst can find them in the recordings. */
export function watchCsv(d: MapData, watch: WatchData, team: string, map: string): string {
  const rows = (watch.lists[`${team}|${map}`] ?? []).map((r) => [
    r.date,
    d.teams[team],
    r.foe,
    d.maps[map].name,
    r.number,
    r.round,
    r.t,
    r.side === 'attack' ? 'attack' : 'defence',
    d.players[r.player] ?? r.player,
    nice(r.ability),
    d.maps[map].places[r.place].name,
    r.won ? 'won' : 'lost'
  ]);
  return csv([
    [
      'date',
      'team',
      'against',
      'map',
      'map number',
      'round',
      'second in round',
      'side',
      'player',
      'ability',
      'place',
      'result'
    ], ...rows
  ]);
}

/** Every round of one habit. Only on a computer that has the match data. */
export const roundsCsv = (d: MapData, h: Habit, rounds: { date: string; attack: string; defend: string; number: number;
  round: number; s: number | null; plant?: number | null; winner: string | null }[]) => csv([
  ['date', 'team', 'against', 'map', 'map number', 'round', 'round clock', 'side', 'player', 'ability', 'place', 'result'],
  ...rounds.map((r) => [r.date, d.teams[h.team], r[h.side === 'attack' ? 'defend' : 'attack'], d.maps[h.map].name, r.number, r.round,
    r.s === null ? 'did not come' : roundClock(r.s, r.plant), h.side === 'attack' ? 'attack' : 'defence', d.players[h.player] ?? h.player, nice(h.ability),
    d.maps[h.map].places[h.place].name, r.winner === d.teams[h.team] ? 'won' : 'lost'])
]);

/** VALORANT cannot load a plan, so these are the settings to switch on by hand in a custom game. */
export const drillSteps = (map: string) => [
  `Open a custom game on ${map}. Allow cheats, and give both teams their real agents.`,
  'Switch on infinite abilities and pause the timer while you learn the spots. Use ghost to walk to them.',
  'Then switch them off and play with real time and real abilities.',
  'Two or three of us copy the opponent from Boo\'s script. The rest play our plan.',
  'After each try say one thing: did our answer work? Tick it in the training mode.',
];
