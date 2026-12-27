// Part of Eka and Pe: the matches behind a habit, so a coach can check the count in the recordings.
import { useEffect, useState } from 'react';
import { day } from './Boo';
import type { Habit } from './cards.ts';
import type { MapData } from './data.ts';
import { roundsCsv } from './exports.ts';
import { matchWords, roundClock, type HabitMatches } from './last-match.ts';
import { saveFile } from './save-file.ts';

export type RoundInfo = {
  game: string;
  date: string;
  number: number;
  patch: string;
  round: number;
  attack: string;
  defend: string;
  winner: string | null;
  /** The second the spike went down. After it, a recording shows no round clock. */
  plant?: number | null
};
type Refs = Record<string, Record<string, [round: number, second: number][]>>;
/** The rounds behind each count. Match data, so only the local dev server has it. */
export type Evidence = { played?: Record<string, number[]>; abilities: Refs; operator: Refs; rounds: RoundInfo[] };

let evidence: Promise<Evidence | null> | undefined, matches: Promise<HabitMatches> | undefined;
export const loadEvidence = () => (evidence ??= import.meta.env.DEV
  ? fetch('/evidence.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)
  : Promise.resolve(null));
const loadMatches = () => (matches ??= fetch(`${import.meta.env.BASE_URL}results/habit-matches.json`).then((r) => {
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<HabitMatches>;
}).catch((e) => {
  matches = undefined; // the next try asks again
  throw e;
}));

/** `s` is null in a round where the habit did not come. */
export type Found = RoundInfo & { s: number | null };
/** Every round the player had that agent, newest match first, with the first second of the habit. */
export function roundsOf(e: Evidence, d: MapData, h: Habit): Found[] {
  const first = new Map<number, number>(), { near } = d.maps[h.map];
  for (const [cell, refs] of Object.entries(e.abilities[[h.team, h.map, h.side, h.player, h.agent, h.ability].join('|')] ?? {})) {
    if (near[Number(cell)] !== h.place) continue;
    for (const [i, s] of refs) first.set(i, Math.min(s, first.get(i) ?? Infinity));
  }
  const all = new Set([...e.played?.[[h.team, h.map, h.side, h.player, h.agent].join('|')] ?? [], ...first.keys()]);
  return [...all].map((i) => ({ ...e.rounds[i], s: first.get(i) ?? null })).sort((a, b) => b.date.localeCompare(a.date)
    || a.game.localeCompare(b.game) || a.round - b.round);
}

export function RoundsBehind({ data, habit: h }: { data: MapData; habit: Habit }) {
  const [open, setOpen] = useState(false), [list, setList] = useState<HabitMatches[string] | null>(null),
    [rounds, setRounds] = useState<Found[]>([]), [state, setState] = useState<'wait' | 'ready' | 'failed'>('wait');
  useEffect(() => {
    if (!open) return;
    let here = true;
    setState('wait');
    Promise.all([loadMatches(), loadEvidence()]).then(([m, e]) => {
      if (!here) return;
      // A coach's own rounds change the count, and then this table no longer adds up to it.
      const l = m[h.id], fits = l && l.n === h.n && l.rounds === h.rounds;
      setList(fits ? l : null);
      setRounds(fits && e ? roundsOf(e, data, h) : []);
      setState('ready');
    }, () => { if (here) setState('failed'); });
    return () => { here = false; };
  }, [open, h.id, h.n, h.rounds, data]);
  return <details className="behind" onToggle={(e) => setOpen(e.currentTarget.open)}>
    <summary>Check it: the {h.played} {h.played === 1 ? 'match' : 'matches'} behind this</summary>
    {state === 'wait' && open && <p>Loading…</p>}
    {state === 'failed' && <p role="alert">The matches did not load. Close this and open it again.</p>}
    {state === 'ready' && !list && <p>This count includes your own rounds, so there is no list of matches for it.</p>}
    {state === 'ready' && list && <>
      <p>One round counts once: they used it here at least once, at any time in the round.</p>
      <table><thead><tr><th>Match</th><th>Against</th><th>Rounds</th></tr></thead>
        <tbody>{list.matches.map(([date, foe, n, all], i) => <tr key={i}>
          <td>{day(date)}</td><td>{foe}</td><td>{matchWords(n)} of {all}</td></tr>)}</tbody></table>
      {rounds.length > 0 ? <>
        <details><summary>All {rounds.length} rounds</summary>
          {[...Map.groupBy(rounds, (r) => r.game).values()].map((rs) => <div key={rs[0].game}>
            <h5>{day(rs[0].date)}, {rs[0].attack === data.teams[h.team] ? rs[0].defend : rs[0].attack}, map {rs[0].number}</h5>
            <ul>{rs.map((r) => <li key={r.round} className={r.s === null ? 'miss' : undefined}><b>Round {r.round}</b> {r.s === null
              ? 'did not come' : roundClock(r.s, r.plant)}</li>)}</ul></div>)}
          <p>The time is the round clock, counting down from 1:40.</p></details>
        <button type="button" className="link" onClick={() => saveFile(
          `peekaboo-${data.players[h.player] ?? h.player}-${h.ability}-${h.map}.csv`.toLowerCase(),
          roundsCsv(data, h, rounds), 'text/csv')}>Save the rounds for a spreadsheet</button>
      </> : <p>Open one of these recordings and count. The data licence does not let us publish the list of single rounds, and
        small numbers stay hidden. With the match data on your own computer, every round is listed here.</p>}
    </>}
  </details>;
}
