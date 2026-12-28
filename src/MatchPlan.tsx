// Part of Eka: our last games, the calls and the jobs.
import { useState, type ReactNode } from 'react';
import type { LiveData } from '../pipeline/live.ts';
import { fewRounds, joinDo, joinLead, splitDo, splitLead, sureness, titleWords, WE, weAttack, withSide, type Job, type Last, type Ours } from './match-plan.ts';
import { siteIn } from './sites.ts';
import { moveText } from './live-logic.ts';
import { nice, type Card } from './cards.ts';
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
        {last.did.length > 0 ? <details><summary>What they repeated against us</summary>
          <ul>{last.did.map((x) => <li key={`${x.player}${x.ability}${x.place}`}><b>{moveText(
            data,
            map,
            x
          )}</b> in {x.vs[0]} of {x.vs[1]} rounds</li>)}</ul>
        </details> : <p>They did not repeat one ability at one place in half of the rounds.</p>}</>
      : <p>We have not played {name} on {m.name} in this data.</p>}
    {last.other.length > 0 && <p className="small">Other maps: {last.other.map((x) => `${data.maps[x.map]?.name
    ?? x.map[0].toUpperCase() + x.map.slice(1)} ${x.us}-${x.them}`).join(', ')}.</p>}
    {rounds < 60 && <p className="unsure">{fewRounds(rounds)}</p>}
  </div>;
}

/** The count alone goes beside the title: "65 of 76 rounds". */
const count = (proof: string) => proof.match(/^\d+ of \d+ rounds/)?.[0] ?? '';
/** Another kind of proof, and a warning when the last match looked different. The rest is one tap away. */
const shortProof = (proof: string) => [!count(proof) && proof.split(/\. (?=[A-Z])/)[0].replace(/\.?$/, '.'),
  proof.match(/But in their latest match.*$/)?.[0], proof.includes('may have stopped') && 'In the last match they may have stopped doing it.'].filter(Boolean).join(' ');

/** One step per line, so a player finds theirs quickly. What the heading or the Careful line says already is left out,
 * and only our own sentences get shorter: a coach's words stay as they are. */
const steps = (text: string, careful = '') => text.split(/(?<=[a-z)]\.) +/).filter((s) => s && s !== 'The switch.' && !(careful.includes('the Operator') && /holds the Operator there/.test(s)))
  .map((s) => s.replace(/^(Go|Switch) with (\d\d) seconds left(?: at the latest)?\.$/, '$1 by 0:$2 on the clock.'));

/** One call: what we see, what we do, and what if it does not come. */
export function Call({ n, card, seen, five, home, before, proof, more, says, pick, editing, map, spots, way, wayMore, why, whyMore, careful, onChange, children }: {
  /** The way into the site: a line to read, or the menu to change it. */ way?: ReactNode;
  /** Where that way comes from. */ wayMore?: string;
  /** The short warning of this call, so that a step does not repeat it. */ careful?: string;
  /** In how many rounds they did it. */ seen?: { n: number; rounds: number } | null;
  /** Why the first attack starts at its site, in one line and in full. */ why?: string; whyMore?: string;
  /** The exact spots: a map to read, or the one to tap. */
  spots?: ReactNode;
  /** The small map with their spot and our way. */
  map?: (to: string | null) => ReactNode;
  n: number;
  /** False shows the finished words to read, true the boxes to change them. */
  editing: boolean;
  five: Ours[];
  card: Card;
  /** The site where their habit is: naming it in the way out is no mistake. */
  home?: string | null;
  /** Where call 1 goes, for the call that is its switch. */
  before?: string | null;
  proof: string;
  more: string;
  /** What the title is: a sign to watch for, something we expect, or only our own plan. */ says: string;
  pick: ReactNode;
  onChange: (c: Partial<Card>) => void;
  children?: ReactNode
}) {
  // An empty title has no side, so the last one is kept while the coach writes new words.
  const [side, setSide] = useState(weAttack(card.title)), attack = card.title.trim() ? weAttack(card.title) : side;
  const [all, no] = splitDo(card.detail), [lead, we] = splitLead(five, all), to = siteIn(we),
    // The coach sent the call somewhere else, and the way out still names a site that is nowhere in it.
    old = no.match(/\b[A-C] Site\b/g)?.find((s) => !we.includes(s) && s !== to && s !== home),
    // Call 1 was changed, and this one still waits for the old site.
    late = before && we.match(/when ([A-C] Site) is full/)?.[1], stale = late && late !== before && to !== before ? late : null;
  const warnings = <>
    {to && old && <p className="unsure">This still says {old}, but the call goes to {to}. <button type="button" className="link"
      onClick={() => onChange({ detail: joinDo(all, no.replaceAll(old, to)) })}>Change it to {to}</button></p>}
    {before && to === before && <p className="unsure">Call 1 goes to {to} too, so this is no switch. Choose another site here.</p>}
    {stale && <p className="unsure">This still waits for {stale}, but call 1 goes to {before}. <button type="button" className="link"
      onClick={() => onChange({ detail: joinDo(joinLead(lead, we.replaceAll(stale, before!)), no) })}>Change it to {before}</button></p>}
  </>;
  const sure = sureness(card.habit, seen);
  if (!editing) return <article className={`card stop read${sure?.weak ? ' weak' : ''}`} aria-label={`Call ${n}`}>
    <h4 className="call-head">Call {n}{weAttack(card.title) ? to && `: ${to}` : /\(they attack\)/.test(card.title) && ': defence'}{lead && <span>{lead.name} leads</span>}</h4>
    {map?.(to)}{sure && <p className="sure">{sure.text}</p>}<p className="sign"><span>{says}</span> <b>{titleWords(card.title)}</b>{count(proof) && <small> {count(proof)}</small>}</p>
    {we && <ul className="do">{steps(we, careful).map((s) => <li key={s}>{s}</li>)}</ul>}
    {why && <p className="why-site"><b>Why {to} first:</b> {why}</p>}
    {way}
    {no && <p><b>If it does not come:</b> {no}</p>}
    {spots}
    {warnings}
    {shortProof(proof) && <p className="proofline">{shortProof(proof)}</p>}
    <details className="why"><summary>Why this call</summary>
      {proof && <p>{proof}</p>}{whyMore && <p>Why {to} first: {whyMore}</p>}{more && <p>{more}</p>}{wayMore && <p>{wayMore}</p>}{children}</details>
  </article>;
  return <fieldset className="card stop">
    <legend>Call {n}</legend>
    {pick}
    <label>{says}<textarea rows={2}
      value={titleWords(card.title)}
      maxLength={80}
      onChange={(e) => { setSide(attack); onChange({ title: withSide(e.target.value.replace(/\n/g, ' '), attack) }); }} /></label>
    <label>In this call<select value={attack ? 'attack' : 'defend'}
      onChange={(e) => { setSide(e.target.value === 'attack'); onChange({ title: withSide(card.title.replace(/ on (?:attack|defence)$/, ''), e.target.value === 'attack') }); }}>
      <option value="attack">we attack</option><option value="defend">we defend</option></select></label>
    {proof && <p className="proofline">{proof}</p>}
    {more && <details className="why"><summary>Why this call</summary><p className="proofline"><span>{more}</span></p></details>}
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
    {warnings}
    {way}
    {spots}
    {children}
  </fieldset>;
}

export function Jobs({ jobs, editing, open, onChange, onReset }: {
  open: boolean;
  editing: boolean;
  jobs: (Job & { edited: boolean; /** What the coach's own words and the calls disagree about. */ drift: string })[];
  onChange: (player: string, text: string) => void;
  onReset: (player: string) => void
}) {
  return <><h3 className="part">One job for each player</h3>
    {editing && <p>One line for attack and one for defence, short enough to remember. The site on defence is where they used their abilities most in our past rounds. "No call yet" means that nothing they do on that side is clear. The agent is the one they played most on this map, or on any map. Change any line.</p>}
    {!editing ? <ul className="jobs">{jobs.map((j) => <li key={j.player}><details open={open}><summary><b>{j.name}</b>{j.agent && <span> {nice(j.agent)}</span>}</summary>
      {j.text.split('\n').filter((l) => l.trim()).map((l) => <p key={l}>{l}</p>)}
      {j.drift && <p className="danger"><b>Check this job:</b> {j.drift}</p>}
      {j.tell && <p className="small">{j.tell}</p>}</details></li>)}</ul>
    : <ul className="jobs">{jobs.map((j) => <li key={j.player}><h4>{j.name}{j.agent && <span> {j.agent[0].toUpperCase()
      + j.agent.slice(1)}</span>}</h4>
      <textarea aria-label={`Job for ${j.name}`}
        rows={6}
        maxLength={400}
        value={j.text}
        onChange={(e) => onChange(j.player, e.target.value)} />
      {j.drift && <p className="danger" role="status"><b>Check this job:</b> {j.drift}</p>}
      {j.tell && <p className="small">{j.tell}</p>}
      {j.edited && <button type="button" className="link" onClick={() => onReset(j.player)}>Use the first
        version</button>}</li>)}</ul>}
  </>;
}

export type { LiveData };
