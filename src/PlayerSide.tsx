// Part of training: one player hears their job and says if it worked.
import { useEffect, useRef, useState } from 'react';
import type { LiveData } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import { nice } from './cards.ts';
import type { MapData } from './data.ts';
import { Mic } from './Mic.tsx';
import { DID_YOU_MEAN, hearPlayer, isEcho, jobText, type Orders } from './player-side.ts';
import { afterTry, ENOUGH_GOOD, script, TRIES } from './training.ts';

const MINE = 'peekaboo.mytries';
const read = (k: string): Record<string, boolean[]> => {
  try {
    const v = JSON.parse(localStorage.getItem(k) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch { return {}; }
};
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* only this visit */ } };

const mark = (s: string) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);

/** Training for one of our players: hear your job, ask a question, and say after each try if you did it. */
export function PlayerSide({ data, live, spike, orders, on, cheer, say, me, onMe }: {
  me: string;
  onMe: (player: string) => void;
  data: MapData;
  live: LiveData;
  spike: SpikeData | null;
  orders: Orders;
  on: boolean;
  cheer: () => void;
  say: (text: string) => void
}) {
  const [all, setAll] = useState(() => read(MINE)), [told, setTold] = useState(''), [heard, setHeard] = useState(''), [near, setNear] = useState<string[]>([]),
    last = useRef(''), [after, setAfter] = useState<string[]>([]);
  const job = orders.jobs.find((j) => j.player === me),
    // Another job is another training, so its tries start again.
    key = `${orders.team}|${orders.map}|${me}|${mark(job?.text ?? '')}`,
    tries = Array.isArray(all[key]) ? all[key].slice(0, TRIES) : [],
    good = tries.filter(Boolean).length,
    done = tries.length >= TRIES;
  const box = useRef<HTMLDivElement>(null);
  const talk = (text: string, mine = false) => {
    requestAnimationFrame(() => { const top = box.current?.getBoundingClientRect().top ?? 0; if (top < 0 || top > innerHeight - 120) box.current?.scrollIntoView({ block: 'center' }); });
    setNear([]);
    if (!mine) setHeard(''); // a tap answers itself, so the last question does not stay under it
    setTold(text);
    last.current = text;
    say(text);
  };
  const write = (list: boolean[]) => {
    const next = { ...read(MINE), [key]: list };
    setAll(next);
    keep(MINE, JSON.stringify(next));
  };
  useEffect(() => {
    setTold('');
    setHeard('');
    setNear([]);
    setAfter([]);
  }, [key]);
  const score = (l: boolean[]) => {
    const n = l.filter(Boolean).length;
    return !l.length ? 'No tries yet.' : l.length < TRIES
      ? `You did your job in ${n} of ${l.length}.`
      : `You did your job in ${n} of ${TRIES}. ${n >= ENOUGH_GOOD
        ? 'You are ready for a scrim.'
        : 'Talk to your coach: change the job, or run it again.'}`;
  };
  const result = (ok: boolean) => {
    if (done) return talk(score(tries));
    const next = [...tries, ok];
    write(next);
    // Now the try is over, so the player may know what the others copied.
    const side = live.moves[`${orders.team}|${orders.map}|defend`]?.length ? 'defend' as const : 'attack' as const;
    setAfter(afterTry(data, orders.map, script(data, live, orders.sites ?? [], orders.team, orders.map, side, next.length, { calls: orders.calls.map((c) => c.habit ?? ''), people: orders.people ?? [] }), orders.calls, side));
    cheer();
    talk(next.length >= TRIES ? score(next) : `${ok ? 'Good.' : 'Okay, next one.'} ${next.length} of ${TRIES} done.`);
  };
  const undo = () => {
    if (!tries.length) return;
    write(tries.slice(0, -1));
    setAfter([]);
    talk('Taken back.');
  };
  const tell = () => {
    talk(`${job!.name}, ${jobText(orders, me)}`);
    cheer();
  };
  const said = (text: string) => {
    if (isEcho(text, last.current)) return; // Boo heard itself
    const a = hearPlayer(data, live, orders, text, me, spike);
    if (a.kind === 'answer') {
      talk(a.say, true);
      setHeard(text);
      cheer();
    } else if (a.kind === 'job') tell(); else if (a.kind === 'good' || a.kind === 'bad') result(a.kind
      === 'good'); else if (a.kind === 'undo') undo(); else if (a.kind === 'score') talk(score(tries));
    else {
      const close = 'near' in a && a.near ? a.near : [];
      talk(close.length ? DID_YOU_MEAN : 'I did not understand that. Try "my job", "who trades me", "call one" or "it worked".');
      setHeard(text);
      setNear(close);
    }
  };
  return <>
    <p>Boo tells you your job before a try and answers questions between tries. It does not tell you what the others
      will copy. Use it in a custom game, never in an official match.</p>
    <div className="filters"><label>Who are you?<select value={job ? me : ''} onChange={(e) => onMe(e.target.value)}>
      <option value="">Choose your name</option>
      {orders.jobs.map((j) => <option key={j.player} value={j.player}>{j.name}{j.agent
        ? ` (${nice(j.agent)})`
        : ''}</option>)}</select></label></div>
    {job && <>
      <div ref={box} className={`bubble${done && good >= ENOUGH_GOOD ? ' sure' : ''}`} aria-live="polite"><p className="job">{told
        || jobText(orders, me)}</p>{told && !told.includes(jobText(orders, me)) && <p className="small"><b>Your job:</b> {jobText(orders, me)}</p>}</div>
      {after.length > 0 && <div className="after-try"><p className="small"><b>After try {tries.length}</b>, if your teammates used Boo's script for it:</p><ul className="facts">{after.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {heard && <p className="heard"><span>You: "{heard}"</span></p>}
      {near.length > 0 && <div className="tokens" role="group" aria-label="Did you mean">{near.map((q) => <button key={q}
        type="button"
        className="wide"
        onClick={() => said(q)}>{q}</button>)}</div>}
      <Mic on={on} hint="They rush B, what do I do?" onSaid={said} />
      <div className="actions">
        <button type="button" className="main" onClick={tell}>Say my job</button>
        {done ? <button type="button" onClick={() => {
          write([]);
          setTold('');
        }}>Start ten new tries</button> : <>
          <button type="button" onClick={() => result(true)}>I did my job</button>
          <button type="button" onClick={() => result(false)}>I did not</button>
        </>}
        {tries.length > 0 && <button type="button" onClick={undo}>Undo the last one</button>}
      </div>
      {!done && <p className="small">This counts your own job, not the call. The call failed but you did your part? Press "I did my job".</p>}
      <ol className="tries" aria-label="My tries">{Array.from(
        { length: TRIES },
        (_, i) => <li key={i}
          className={tries[i] === undefined ? (i === tries.length ? 'now' : '') : tries[i] ? 'good' : 'bad'}><span
          className="sr">{tries[i] === undefined ? 'not played' : tries[i]
          ? 'did my job'
          : 'did not do my job'}</span>{i + 1}</li>
      )}</ol>
      <div className="tokens" role="group" aria-label="Or tap">{['Who goes in first?', 'Who trades me?', 'What if it does not come?'].map((q) =>
        <button key={q} type="button" className="wide" onClick={() => said(q)}>{q}</button>)}{orders.calls.map((c, i) => c.title.trim() &&
        <button key={i} type="button" className="wide" onClick={() => said(`call ${i + 1}`)}>Call {i
          + 1}</button>)}{data.maps[orders.map].places.filter((p) => p.kind === 'site').map((p) => <button key={p.name}
        type="button"
        className="wide"
        onClick={() => said(`what is at ${p.name[0]}`)}>What is at {p.name[0]}?</button>)}</div>
      <p className="small">Your job comes from Eka's match plan on this device. If the coach changed the plan on another
        device, open their plan link first. Your results stay in this browser. What to do is our suggestion, and the
        coach can change it.</p>
    </>}
  </>;
}
