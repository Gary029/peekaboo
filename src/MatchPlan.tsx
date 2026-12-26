// Part of Eka: our last games, the calls and the jobs.
import type { ReactNode } from 'react';
import type { LiveData } from '../pipeline/live.ts';
import { joinDo, joinLead, splitDo, splitLead, WE, type Job, type Last, type Ours } from './match-plan.ts';
import { moveText } from './live-logic.ts';
import type { Card } from './cards.ts';
import type { MapData } from './data.ts';

const day = (s: string) => new Date(`${s}T00:00:00Z`).toLocaleDateString(
  'en-GB',
  { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }
);

/** Our last games against them, before anything else. */
export function LastTime({ data, last, map, name, rounds }: {
  data: MapData;
  last: Last;
  map: string;
  name: string;
  rounds: number
}) {
  const g = last.here[0], side = (v: [number, number]) => `${v[0]} of ${v[1]}`, m = data.maps[map];
  return <div className="last">
    <h3>Last time we met</h3>
    {g ? <><p className="score"><b>{g.us}<i>:</i>{g.them}</b> <span>{g.us > g.them
        ? 'We won'
        : 'We lost'} on {m.name}, {day(g.date)}. We took {side(g.attack)} attack rounds and {side(g.defend)} defence rounds.</span>
      </p>
        {last.did.length > 0 ? <><p>What they repeated against us:</p>
          <ul>{last.did.map((x) => <li key={`${x.player}${x.ability}${x.place}`}><b>{moveText(
            data,
            map,
            x
          )}</b> in {x.vs[0]} of {x.vs[1]} rounds</li>)}</ul>
        </> : <p>They did not repeat one ability at one place in half of the rounds.</p>}</>
      : <p>We have not played {name} on {m.name} in this data.</p>}
    {last.other.length > 0 && <p className="small">Other maps: {last.other.map((x) => `${data.maps[x.map]?.name
    ?? x.map[0].toUpperCase() + x.map.slice(1)} ${x.us}-${x.them}`).join(', ')}.</p>}
    {rounds < 60 && <p className="unsure">{rounds
      ? `We only have ${rounds} of their rounds here. Treat everything below as a first idea.`
      : `We have none of their rounds here. The calls below are what players of their agents often do on this map, not what this team does.`}</p>}
  </div>;
}

/** One call: what we see, what we do, and what if it does not come. */
export function Call({ n, card, five, proof, more, most, pick, onChange, children }: {
  n: number;
  five: Ours[];
  card: Card;
  proof: string;
  more: string;
  /** They do it in most rounds, so we plan for it. */ most: boolean;
  pick: ReactNode;
  onChange: (c: Partial<Card>) => void;
  children?: ReactNode
}) {
  const [all, no] = splitDo(card.detail), [lead, we] = splitLead(five, all);
  return <fieldset className="card stop">
    <legend>Call {n}</legend>
    {pick}
    <label>{most ? 'We expect' : 'If we see'}<textarea rows={2}
      value={card.title}
      maxLength={80}
      onChange={(e) => onChange({ title: e.target.value.replace(/\n/g, ' ') })} /></label>
    {proof && <p className="proofline">{proof}{more && <span> {more}</span>}</p>}
    <label>Who leads<select value={lead?.player ?? ''}
      onChange={(e) => onChange({
        detail: joinDo(joinLead(five.find((p) => p.player === e.target.value), we), no)
      })}>
      <option value="">Nobody yet</option>
      {five.map((p) => <option key={p.player} value={p.player}>{p.name}</option>)}</select></label>
    <label>We do<textarea rows={4}
      value={we}
      maxLength={WE}
      onChange={(e) => onChange({ detail: joinDo(joinLead(lead, e.target.value), no) })} /></label>
    <label>If it does not come<textarea rows={2}
      value={no}
      maxLength={120}
      onChange={(e) => onChange({ detail: joinDo(all, e.target.value) })} /></label>
    {children}
  </fieldset>;
}

export function Jobs({ jobs, onChange, onReset }: {
  jobs: (Job & { edited: boolean })[];
  onChange: (player: string, text: string) => void;
  onReset: (player: string) => void
}) {
  return <><h3 className="part">One job for each player</h3>
    <p>One line for attack and one for defence, short enough to remember. The site on defence is where they used their abilities most in our past rounds. "No call yet" means that nothing they do on that side is clear. The agent is the one they played most on this map, or on any map. Change any line.</p>
    <ul className="jobs">{jobs.map((j) => <li key={j.player}><h4>{j.name}{j.agent && <span> {j.agent[0].toUpperCase()
      + j.agent.slice(1)}</span>}</h4>
      <textarea aria-label={`Job for ${j.name}`}
        rows={6}
        maxLength={400}
        value={j.text}
        onChange={(e) => onChange(j.player, e.target.value)} />
      {j.tell && <p className="small">{j.tell}</p>}
      {j.edited && <button type="button" className="link" onClick={() => onReset(j.player)}>Use the first
        version</button>}</li>)}</ul>
  </>;
}

export type { LiveData };
