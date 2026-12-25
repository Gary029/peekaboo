// What a coach can take out of Peekaboo: a message for the team chat, a list of rounds to watch, and a drill for a custom game.
import { draft, findHabits, nice, proof, type Card } from './cards.ts';
import type { MapData, UsualData, WatchData } from './data.ts';
import { usualCard, usualProof, usualTitle } from './usual.ts';

export type Sheet = 'coach' | 'players' | 'drill';
export type PlayerNote = { player: string; notes: { title: string; proof: string; job: string }[] };
/** Up to three habits for each player of their latest line-up, with what we do about it. */
export function playerNotes(d: MapData, usual: UsualData, team: string, map: string): PlayerNote[] {
  const people = (usual[`${team}|${map}`]?.people ?? []).map((p) => ({ player: p.player, gap: p.gap, title: usualTitle(d, p).split(': ').slice(1).join(': '), proof: usualProof(p), job: usualCard(d, team, map, p).detail }));
  const things = findHabits(d, team, map).map((h) => ({ player: h.player, gap: h.gap, title: `${nice(h.ability)} from ${d.maps[map].places[h.place].name} on ${h.side === 'attack' ? 'attack' : 'defence'}`, proof: proof(d, h), job: draft(d, 'stop', h).detail }));
  return (d.lineup[team] ?? []).map((id) => ({ player: d.players[id] ?? id, notes: [...people, ...things].filter((x) => x.player === id).sort((a, b) => b.gap - a.gap).slice(0, 3).map(({ title, proof, job }) => ({ title, proof, job })) }));
}

/** Plain text that also looks right in Discord. */
export function chatText(title: string, cards: (Card & { label: string; proof: string })[], notes: string, link?: string): string {
  // Discord reads these signs as formatting or as a mention.
  const safe = (s: string) => s.replace(/([*_~`|>])/g, '\\$1').replace(/@/g, '@\u200b');
  return [`**${safe(title)}**`, ...cards.filter((c) => c.title.trim()).map((c) => [`**${c.label}: ${safe(c.title)}**`, safe(c.detail), c.proof && `Why: ${safe(c.proof)}`].filter(Boolean).join('\n')), notes.trim() && `**Notes**\n${safe(notes.trim())}`, 'Past habits, not predictions. For use before the match.', link].filter(Boolean).join('\n\n');
}

/** Boo's rounds as a spreadsheet, so an analyst can find them in the recordings. */
export function watchCsv(d: MapData, watch: WatchData, team: string, map: string): string {
  // A cell that starts with one of these signs would run as a formula in a spreadsheet.
  const cell = (v: string | number) => { const s = String(v), t = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
  const rows = (watch.lists[`${team}|${map}`] ?? []).map((r) => [r.date, d.teams[team], r.foe, d.maps[map].name, r.number, r.round, r.t, r.side === 'attack' ? 'attack' : 'defence', d.players[r.player] ?? r.player, nice(r.ability), d.maps[map].places[r.place].name, r.won ? 'won' : 'lost']);
  return [['date', 'team', 'against', 'map', 'map number', 'round', 'second in round', 'side', 'player', 'ability', 'place', 'result'], ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** VALORANT cannot load a plan, so these are the settings to switch on by hand in a custom game. */
export const drillSteps = (map: string) => [
  `Open a custom game on ${map}. Allow cheats, and give both teams their real agents.`,
  'Switch on infinite abilities and pause the timer while you learn the spots. Use ghost to walk to them.',
  'Then switch them off and play each card with real time and real abilities.',
  'Two or three of us copy the opponent from the cards. The rest play our plan.',
  'After each try say one thing: did we do what the card says? Write yes or no below.',
];
