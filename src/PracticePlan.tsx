// Part of Eka: which map first, what to practise and for how long.
import type { Card } from './cards.ts';
import { HOURS, practicePlan, scrims, type MapOrder } from './practice-plan.ts';

export function PracticePlanView({ hours, onHours, maps, map, calls, most: often, canTrain, onTrain, onPlan }: {
  hours: number;
  onHours: (h: number) => void;
  maps: MapOrder[];
  map: string;
  calls: Card[];
  /** They do this in most rounds, so the copying side shows it more often. */
  most?: (c: Card) => boolean;
  /** Boo has a script only for maps where we have rounds of theirs. */
  canTrain: (map: string) => boolean;
  onTrain: (map: string) => void;
  onPlan: (map: string) => void
}) {
  const plan = practicePlan(hours, maps, map, calls, often, canTrain(map)), games = scrims(plan), most = maps.find((m) => !m.out) ?? maps[0],
    first = maps.find((m) => m.map === map) ?? most;
  return <div className="practice">
    <label className="hours">Practice hours before the match<select value={hours}
      onChange={(e) => onHours(Number(e.target.value))}>{HOURS.map((h) => <option key={h} value={h}>{h} {h === 1
      ? 'hour'
      : 'hours'}</option>)}</select></label>
    {first ? <>
      <p><b>Start with {first.name}.</b> {games
        ? `Then play ${games} ${games === 1 ? 'scrim' : 'scrims'}.`
        : 'There is no time for a scrim, so practise the calls well.'} They played these maps
        most: {maps.filter((m) => !m.out).map((m) => `${m.name} (${m.games} ${m.games === 1 ? 'game' : 'games'})`).join(
          ', ') || maps.map((m) => m.name).join(', ')}.</p>
      {most.map !== first.map && <p>This plan starts with the map you chose. They played {most.name} more. <button
        type="button"
        className="link"
        onClick={() => onPlan(most.map)}>Open the match plan for {most.name}</button></p>}
      {maps.some((m) => m.map === map && m.out) && <p className="small">{maps.find((m) => m.map === map)!.name} was not
        in the map pool in December 2026. Check that it can still come up.</p>}
      <ol className="hoursplan">{plan.map((h) => <li key={h.hour}><h4>Hour {h.hour}</h4>
        <ul>{h.blocks.map((b, i) => <li key={i} className={b.kind}><span className="min">{b.minutes} min</span>
          <div><b>{b.what}</b><p>{b.how}</p><p className="done">Done when: {b.done}</p>{b.kind === 'run' && h.hour === 1 && h.blocks[i + 1]?.kind !== 'run' && canTrain(first.map)
            && <button type="button" className="link" onClick={() => onTrain(first.map)}>Open Boo's training mode
              for {first.name}</button>}</div>
        </li>)}</ul>
      </li>)}</ol>
      <p className="small">The map order comes from the match data. The minutes and "7 of 10" are our suggestion: a rule for when to
        stop, not a proof. Nobody has tested them with a team yet.</p>
    </> : <p>We have no maps for this team, so we cannot say where to start.</p>}
  </div>;
}
