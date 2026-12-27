// First thing in Know it: a match we lost, what was known the day before, and what came back in that match.
import type { Meeting } from '../pipeline/live.ts';
import { nice } from './cards.ts';
import { few } from './last-match.ts';
import type { LookBackEntry, LookBackFile } from './look-back-logic.ts';

/** Only a match we lost, when the look-back is about that same match and something did come back. */
export const ourLoss = (e: LookBackEntry | undefined, meetings: Meeting[] | undefined, map: string): Meeting | null => (e?.habits.some((h) => h.word === 'Came back')
  ? meetings?.find((m) => m.map === map && m.date === e.date && m.us < m.them) ?? null : null);

/** Every opponent's latest match, so one good example does not stand alone. */
export function allMatches(f: LookBackFile): string {
  const w = Object.values(f.entries).flatMap((e) => e.habits.map((h) => h.word)), n = (x: string) => w.filter((y) => y === x).length;
  return `Over all opponents and maps we checked: ${n('Came back')} habits came back, ${n('Did not')} did not, and ${n('Not tested')} could not be tested.`;
}

export function OurLoss({ file, entry, game, name, mapName, onPlan }: {
  file: LookBackFile; entry: LookBackEntry; game: Meeting; name: string; mapName: string; onPlan: () => void
}) {
  const came = entry.habits.filter((h) => h.word === 'Came back'), not = entry.habits.filter((h) => h.word !== 'Came back'),
    date = new Date(`${game.date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  return <section className="last our-loss" aria-labelledby="our-loss">
    <h3 id="our-loss">We lost this one. The signs were there.</h3>
    <p className="score"><b>{game.us}<i>:</i>{game.them}</b> <span>Against {name} on {mapName}, {date}. The day before, their earlier
      matches already showed {entry.habits.length} {entry.habits.length === 1 ? 'habit' : 'habits'}. <strong>{came.length} came back.</strong></span></p>
    <div className="actions"><button type="button" onClick={onPlan}>See our answer for next time</button></div>
    <details className="more"><summary>What came back, and what did not</summary>
    <ul>{came.map((h) => <li key={`${h.side}${h.player}${h.ability}${h.place}`}>
      <b>{h.player}: {nice(h.ability)} from {h.place}</b>
      <span>Before: {h.before.uses} of {h.before.rounds} rounds</span>
      <span className="then">Against us: {few(h.after!.uses)} of {h.after!.rounds}</span></li>)}</ul>
    {not.length > 0 && <p className="small">Did not come back: {not.map((h) => `${h.player}'s ${nice(h.ability)}`).join(', ')}.</p>}
    <p className="small">{allMatches(file)} Knowing a habit does not win a match. It gives the team something to prepare.</p></details>
  </section>;
}
