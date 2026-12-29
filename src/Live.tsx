// Screen: talk to Boo, while watching a match or in training.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { LiveData } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import type { MatchUp } from './Boo';
import { readable } from './callouts.ts';
import type { MapData, UsualData } from './data.ts';
import { hear } from './listen.ts';
import { fresh, lettersFor, putAt, tell, type Now, type Told } from './live-logic.ts';
import { Mascot } from './Mascot';
import { laterText } from './later.ts';
import { clockDue, isReport, signOf } from './plan-signs.ts';
import { ENOUGH_GOOD, script, TRIES } from './training.ts';
import { Mic } from './Mic.tsx';
import { aboutPast, aboutPlan, DID_YOU_MEAN, hearPlayer, heardResult, isEcho, planAnswer, type Orders } from './player-side.ts';
import { HowAi } from './HowAi.tsx';
import { PlayerSide } from './PlayerSide.tsx';
import { STAND_FOR, type SiteModel } from './site-model.ts';
import { canHearTab, canListen, getPack, listen, whereHeard } from './voice-in.ts';
import { canSpeak, hush, speak } from './voice.ts';

export type LiveCheck = { rounds: number; planted: number; right: number; usual: number };
export type LiveMode = 'live' | 'training';
/** In training, some copy the opponent and the others practise their job. */
export type Role = 'copy' | 'player';
export type ModelCheck = {
  matches: number;
  model: { named: number; right: number };
  counts: { named: number; right: number };
  /** With the attackers' positions told: all of them, only the biggest group, that group just counted, what Boo says then, and what the public version without the trained model says. */ stand?: Record<'all' | 'group' | 'counts' | 'boo' | 'open', {
    named: number;
    right: number
  }>
};
type Props = {
  data: MapData;
  live: LiveData;
  usual: UsualData;
  spike: SpikeData | null;
  check: LiveCheck | null;
  match: MatchUp;
  active: boolean;
  model: SiteModel | null;
  modelCheck: ModelCheck | null;
  orders: Orders | null;
  me: string;
  onMe: (player: string) => void;
  role: Role;
  onRole: (r: Role) => void;
  mode: LiveMode;
  onMode: (m: LiveMode) => void
};
const MISSED = 'I did not catch that. Please say it another way.';
const aloud = (text: string, loud = true) => { if (canSpeak()) speak([{ text: readable(text), loud, who: 'boo' }]); };

/** Boo listens. Two modes: follow a match, or train against their rounds. */
export function LiveView(p: Props) {
  const [cheer, setCheer] = useState(0), [seen, setSeen] = useState(p.active);
  useEffect(() => { if (p.active) setSeen(true); else hush(); }, [p.active]);
  return <section id="live" className="live-view boo-view" aria-labelledby="live-title">
    <div className="livehead">{seen && <div className="face"><Mascot kind="boo" value={3} cheer={cheer} /></div>}
      <div><h2 id="live-title">Boo listens</h2><p>Tell Boo what happens, and hear what usually came next in past rounds. Or ask
        about our plan: "who goes first on call 2?"</p>
        <div className="modes" role="group" aria-label="Mode">
          <button type="button" aria-pressed={p.mode === 'live'} onClick={() => p.onMode('live')}>Watch a match</button>
          <button type="button"
            aria-pressed={p.mode === 'training'}
            onClick={() => p.onMode('training')}>Training
          </button>
        </div>
      </div>
    </div>
    <div hidden={p.mode !== 'live'}><Follow key={`${p.match.team}|${p.match.map}`} {...p}
      on={p.active && p.mode === 'live'}
      cheer={() => setCheer((n) => n + 1)} /></div>
    <div hidden={p.mode !== 'training'}><TrainingFor key={`${p.match.team}|${p.match.map}`} {...p}
      on={p.active && p.mode === 'training'}
      cheer={() => setCheer((n) => n + 1)} /></div>
  </section>;
}

function Follow({ me, orders, data, live, usual, spike, check, model, modelCheck, match: { team, map }, on, cheer }: Props & {
  on: boolean;
  cheer: () => void
}) {
  const letters = lettersFor(data, map), src = { data, live, spike, team, map, model, sites: usual[`${team}|${map}`]?.sites },
    start = fresh('attack');
  const [now, setNow] = useState<Now>(start), [told, setTold] = useState<Told>(() => tell(
    src,
    start
  )), [heard, setHeard] = useState<{
    said: string;
    got: string[];
    guess?: string;
    near?: string[]
  } | null>(null), [text, setText] = useState(''), [sound, setSound] = useState(true);
  const [where, setWhere] = useState<'here' | 'pack' | 'away'>('away'), [ears, setEars] = useState<'' | 'mic' | 'tab'>(
    ''), [note, setNote] = useState(''), [ai, setAi] = useState(false), [thinking, setThinking] = useState(false);
  const asking = useRef(0), stop = useRef<(() => void) | null>(null),
    latest = useRef(now),
    set = useRef(0),
    stood = useRef(0),
    turn = useRef(0),
    loud = useRef(true);
  loud.current = sound;
  const keep = (n: Now) => {
    if (n.t !== latest.current.t) set.current = Date.now();
    if (n.stand !== latest.current.stand && n.stoodAt === n.t) stood.current = Date.now();
    latest.current = n;
    setNow(n);
  };
  // The clock runs on after a time was said.
  const current = (): Now => {
    let n = latest.current;
    if (Object.values(n.stand).some(Boolean) && Date.now() - stood.current > 1000 * STAND_FOR) n =
      latest.current = { ...n, stand: {}, stoodAt: null }; // people move, so old positions are dropped
    if (n.t === null) return n;
    const t = Math.min(100, n.t + Math.round((Date.now() - set.current) / 1000));
    set.current = Date.now();
    return (latest.current = { ...n, t });
  };
  /** `first`: a line that comes before the counts, such as the time a call names. */
  const reply = (n: Now, first = '', only = false) => {
    const t = tell(src, n), a = first ? { ...t, say: only ? first : `${first} ${t.say}` } : t;
    turn.current++;
    setTold(a);
    cheer();
    if (loud.current) aloud(a.say);
  };
  /** `stream`: words from a tab, so casters and not our own player. Boo counts what they see and answers no questions. */
  const said = async (s: string, stream = false) => {
    if (!s.trim()) return;
    const h = hear(data, map, current(), s);
    // The very thing a call waits for: say which call, then what the counts say.
    // The clock has reached the time that a call names: said once, when it is crossed.
    const due = orders && !stream && h.now.side === 'defend' ? clockDue(orders, current().t, h.now.t) : '';
    const sign = orders && !stream ? signOf(data, { ...orders, board: { side: h.now.side, stand: h.now.stand } }, s, me) : null;
    if (sign) {
      const odds = h.now.side === 'attack' && h.ask ? tell(src, h.about ?? h.now) : null, say = `${odds && !/^No sign yet/.test(odds.say) ? `${sign} ${odds.say}` : sign}${due ? ` ${due}` : ''}`;
      setHeard({ said: s, got: [...h.heard.filter((x) => !/^(?:Asking about|An Operator alone|I need a place|I count only)/.test(x)), 'A sign from the match plan'], guess: h.guess });
      keep(h.now);
      turn.current++;
      setTold({ say, facts: odds?.facts ?? [], clear: odds?.clear ?? false });
      cheer();
      if (loud.current) aloud(say);
      return;
    }
    // A question for the plan changes nothing in the round.
    // What was understood as a report of this round is no question for the plan: "no wait 2 C not 3", "flash B main".
    const report = h.now.side === 'attack' && isReport(s, h.heard);
    const plan = !!orders && !stream && !report && aboutPlan({ ...orders, board: { side: h.now.side, stand: h.now.stand } }, s, h.heard);
    if (!plan) {
      setHeard({ said: s, got: h.heard, guess: h.guess });
      keep(h.now);
    } else if (h.heard.some((x) => /^\d of us, \d of them$/.test(x) || (/^\d of them near/.test(x) && !/\bif\b/i.test(s)))) keep(h.now); // "marceline died, who goes first now?" asks the plan and tells the round
    // A question about the opponent, not about the round: the match plan and the counts answer it.
    if (orders && !stream && (plan || aboutPast(s, h.heard))) {
      const o = { ...orders, board: { side: h.now.side, stand: h.now.stand } }, a = plan ? planAnswer(data, live, o, s, me, spike) : hearPlayer(data, live, o, s, me, spike);
      if (a?.kind === 'answer') {
        setHeard({ said: s, got: ['A question for the match plan'] });
        setTold({ say: a.say, facts: [], clear: false });
        cheer();
        if (loud.current) aloud(a.say);
        return;
      }
      if ((plan || !h.heard.length) && !ai && a?.kind === 'none' && a.near?.length) {
        setHeard({ said: s, got: [], near: a.near });
        setTold({ say: DID_YOU_MEAN, facts: [], clear: false });
        if (loud.current && ears !== 'tab') aloud(DID_YOU_MEAN);
        return;
      }
      if (plan) {
        setHeard({ said: s, got: h.heard, guess: h.guess });
        keep(h.now);
      }
    }
    // With only a clock said, the time of the call is the answer. With a place asked too, both.
    if (h.ask) return reply(h.about ?? h.now, due, !h.heard.some((x) => /^Asking about/.test(x)));
    // The last answer was about something else, so it does not stay on top as if it fits.
    if (!h.heard.length) setTold({ ...told, say: MISSED, facts: [], clear: false });
    if (!ai) {
      // A stream is full of other words, so there Boo stays quiet.
      if (loud.current && ears !== 'tab') aloud(MISSED);
      return;
    }
    const mine = ++turn.current;
    setThinking(true);
    try {
      const r = await fetch(
        `${import.meta.env.BASE_URL}api/live`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: s.slice(0, 300), team, map, now: h.now })
        }
      ), b = await r.json().catch(() => ({}));
      if (mine !== turn.current) return; // something newer was said
      if (r.ok) {
        const n: Now = {
          ...h.now, ...b.now,
          seen: h.now.seen,
          ours: h.now.ours,
          theirs: h.now.theirs, ...(Object.values(b.now.stand ?? {}).some(Boolean) ? {} : {
            stand: h.now.stand,
            stoodAt: h.now.stoodAt
          })
        };
        for (const l of letters) {
          const more = (n.near[l] ?? 0) - (h.now.near[l] ?? 0);
          if (more > 0) n.seen = [...n.seen, { letter: l, t: n.t, n: more, sure: false }];
        }
        const a = tell(src, n);
        keep(n);
        setHeard({ said: s, got: ['Read by the AI'] });
        setTold(a);
        cheer();
        if (loud.current) aloud(a.say);
      } else setNote(b.error ?? 'The AI is not available.');
    } catch { setNote('The AI is not answering.'); } finally { if (mine === turn.current) setThinking(false); }
  };
  const saidNow = useRef(said);
  saidNow.current = said;
  const quiet = () => {
    asking.current++;
    stop.current?.();
    stop.current = null;
    setEars('');
  };
  useEffect(() => {
    if (import.meta.env.VITE_HAS_CHAT) fetch(`${import.meta.env.BASE_URL}api/ask`).then((r) => (r.ok ? r.json() : null)).then(
      (s) => setAi(!!s?.on),
      () => {}
    );
    return () => { asking.current++; stop.current?.(); };
  }, []);
  useEffect(() => { if (!on) quiet(); }, [on]);
  const open = async (kind: 'mic' | 'tab') => {
    if (ears) return quiet();
    setNote('');
    let track: MediaStreamTrack | undefined;
    if (kind === 'tab') try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      s.getVideoTracks().forEach((t) => t.stop());
      track = s.getAudioTracks()[0];
      if (!track) return setNote('That tab shared no sound. Choose a browser tab and switch on its sound.');
    } catch { return; }
    // Asked only now: this question alone can close the test browsers that AI agents use.
    const mine = ++asking.current, heardAt = await whereHeard();
    if (mine !== asking.current) return track?.stop(); // closed, or pressed again, while the browser was answering
    setWhere(heardAt);
    // Boo's own voice would be heard as an answer, so it is quiet while the microphone is open without headphones: the coach decides with the box below.
    stop.current = listen({
      local: heardAt === 'here',
      track,
      onSaid: (t) => void saidNow.current(t, kind === 'tab'),
      onStop: (why) => {
        stop.current = null;
        setEars('');
        setNote(why);
      }
    });
    setEars(kind);
  };
  const tap = (change: Partial<Now>, label: string) => {
    const n = { ...current(), place: null, site: null, ...change };
    setHeard({ said: label, got: [] });
    keep(n);
    reply(n);
  };
  return <>
    <p className="rule"><b>For watching only.</b> Use it on their other matches or on a recording. Riot's event rules do
      not allow devices like this in the match area, and players and coaches may not use a stream of their own match.
    </p>
    <div className={`bubble${told.clear ? ' sure' : ''}`} aria-live="polite"><p>{thinking ? 'Thinking…' : told.say}</p>
    </div>
    {heard && <p className="heard"><span>You: "{heard.said}"</span> {heard.got.length ? heard.got.map((h) =>
      <b key={h}>{h}</b>) : null}</p>}
    {heard?.near && <div className="tokens" role="group" aria-label="Did you mean">{heard.near.map((q) => <button key={q}
      type="button"
      className="wide"
      onClick={() => void said(q)}>{q}</button>)}</div>}
    {heard && !heard.near && !heard.got.length && !ai && !thinking && heard.said !== '' &&
      <p className="small">{/^(New|Near|At |We |They |Spike|Switch)/.test(heard.said)
        ? ''
        : 'I did not understand that. Try "three at A", "two abilities near A", "five against four" or "spike down on B".'}</p>}
    {heard?.guess && <div className="tokens" role="group" aria-label={`How many near ${heard.guess}?`}>
      <span className="small">How many near {heard.guess}? Tap, or say "only two".</span>
      {[1, 2, 3, 4, 5].filter((n) => n <= now.them).map((n) => <button key={n}
        type="button"
        aria-pressed={now.stand[heard.guess!] === n}
        onClick={() => {
          const l = heard.guess!, { stand, stoodAt } = putAt(current(), l, n);
          tap({ stand, stoodAt }, `At ${l}: ${n}`);
        }}>{n}</button>)}
    </div>}
    {/* The box to type in sits right under what Boo understood, so both are in view with a phone keyboard open. */}
    <form className="say-it" onSubmit={(e: FormEvent) => {
      e.preventDefault();
      void said(text);
      setText('');
    }}><input aria-label="Tell Boo"
      value={text}
      maxLength={200}
      placeholder={now.side === 'attack' ? 'Four at A, 30 seconds in' : 'What do they have at B?'}
      onChange={(e) => setText(e.target.value)} />
      <button className="go" disabled={!text.trim()}>Tell Boo</button>
    </form>
    {told.facts.length > 0 && <ul className="facts">{told.facts.map((f) => <li key={f}>{f}</li>)}</ul>}
    <HowAi model={model ? modelCheck : null} crowd={modelCheck?.stand?.open} check={check} chat={ai} />

    <div className="actions">
      {canListen() && <button type="button"
        className={ears === 'mic' ? 'main on' : 'main'}
        aria-pressed={ears === 'mic'}
        disabled={ears === 'tab'}
        onClick={() => void open('mic')}>{ears === 'mic' ? 'Stop listening' : 'Talk to Boo'}</button>}
      {canHearTab() && <button type="button"
        aria-pressed={ears === 'tab'}
        disabled={ears === 'mic'}
        onClick={() => void open('tab')}>{ears === 'tab' ? 'Stop the tab' : 'Listen to a stream tab (test)'}</button>}
      {canSpeak() && <label className="check"><input type="checkbox"
        checked={sound}
        onChange={(e) => {
          setSound(e.target.checked);
          if (!e.target.checked) hush();
        }} /> Boo speaks (use headphones)</label>}
    </div>
    <p className="small" role="status">{note || (!canListen() ? 'This browser cannot listen, so type or tap.' : where
    === 'here'
      ? 'Your voice stays on this device.'
      : 'Your browser may send the sound to its maker, such as Google or Apple, to turn it into words. Peekaboo does not keep it.')}
      {where === 'pack' && !note && <>{' '}
        <button type="button" className="link" onClick={() => {
          setNote('Downloading the language pack…');
          void getPack().then((ok) => {
            setNote(ok ? '' : 'The pack could not be installed.');
            if (ok) setWhere('here');
          });
        }}>Keep it on this device (downloads a language pack)
        </button>
      </>}</p>
    <div className="tokens" role="group" aria-label="Or tap">
      <button type="button" className="wide" onClick={() => tap({ ...fresh(now.side) }, 'New round')}>New round</button>
      <button type="button"
        className="wide"
        onClick={() => tap({ ...fresh(now.side === 'attack' ? 'defend' : 'attack') }, 'Switch sides')}>They {now.side
      === 'attack' ? 'attack' : 'defend'} (switch)
      </button>
      {letters.map((l) => now.side === 'attack' ? <button key={l}
        type="button"
        className="wide"
        onClick={() => tap({
          near: { ...now.near, [l]: Math.min(9, (now.near[l] ?? 0) + 1) },
          seen: [...now.seen, { letter: l, t: current().t, n: 1, sure: true }]
        }, `Near ${l}: one more`)}>Ability near {l}: {now.near[l] ?? 0}</button> : <button key={l}
        type="button"
        className="wide"
        onClick={() => tap({ site: l }, `Near ${l}?`)}>What is at {l}?</button>)}
      {now.side === 'attack' && letters.map((l) => <button key={`at-${l}`}
        type="button"
        className="wide"
        onClick={() => {
          const c = current(), n = (c.stand[l] ?? 0) + 1, { stand, stoodAt } = putAt(
            c,
            l,
            n > c.them ? 0 : n
          );
          tap({ stand, stoodAt }, `At ${l}: ${stand[l]} of them`);
        }}>Players at {l}: {now.stand[l] ?? 0}</button>)}
      <button type="button" className="wide" onClick={() => tap({ us: Math.max(1, now.us - 1) }, 'We lost one')}>We lost
        one ({now.us})
      </button>
      <button type="button"
        className="wide"
        onClick={() => tap({ them: Math.max(1, now.them - 1) }, 'They lost one')}>They lost one ({now.them})
      </button>
      <button type="button" className="wide" onClick={() => tap({ plant: '?' }, 'Spike down')}>Spike down</button>
    </div>
    {now.side === 'attack' && <p className="small">Players move, so Boo forgets where they stand
      after {STAND_FOR} seconds. Tell only what you see: the biggest group is enough.</p>}
  </>;
}

/** Two groups train together: some copy the opponent, the others practise their job. */
function TrainingFor(p: Props & { on: boolean; cheer: () => void }) {
  const who = p.role, pick = (w: Role) => {
    hush();
    p.onRole(w);
  };
  // The match plan follows the chosen opponent a moment later.
  const orders = p.orders && p.orders.team === p.match.team && p.orders.map === p.match.map ? p.orders : null;
  return <>
    <div className="tokens" role="group" aria-label="Who is using Boo?">
      <button type="button" className="wide" aria-pressed={who === 'copy'} onClick={() => pick('copy')}>I copy the
        opponent
      </button>
      <button type="button" className="wide" aria-pressed={who === 'player'} onClick={() => pick('player')}>I play for
        us
      </button>
    </div>
    <div hidden={who !== 'copy'}><Training {...p} on={p.on && who === 'copy'} /></div>
    {who === 'player' && orders && <PlayerSide me={p.me}
      onMe={p.onMe}
      data={p.data}
      live={p.live}
      spike={p.spike}
      orders={orders}
      on={p.on}
      cheer={p.cheer}
      say={(t) => aloud(t)} />}
  </>;
}

const TRIED = 'peekaboo.tries';
const readTries = (): Record<string, boolean[]> => {
  try {
    const v = JSON.parse(localStorage.getItem(TRIED) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch { return {}; }
};

function Training({ me, orders, spike, data, live, usual, match: { team, map }, on, cheer }: Props & { on: boolean; cheer: () => void }) {
  const has = (s: 'attack' | 'defend') => (live.moves[`${team}|${map}|${s}`]?.length ?? 0)
      > 0, [side, setSide] = useState<'attack' | 'defend'>(has('defend') ? 'defend' : 'attack'),
    key = `${team}|${map}|${side}`;
  const [all, setAll] = useState(readTries),
    tries = Array.isArray(all[key]) ? all[key].slice(0, TRIES) : [],
    n = tries.length
      + 1, [t, setT] = useState<number | null>(null), [shown, setShown] = useState(false), [ran, setRan] = useState(
      false);
  const s = useMemo(
    () => script(data, live, usual[`${team}|${map}`]?.sites ?? [], team, map, side, n,
      { calls: orders?.calls.map((c) => c.habit ?? '') ?? [], people: usual[`${team}|${map}`]?.people ?? [] }),
    [data, live, usual, team, map, side, n, orders]
  );
  const write = (list: boolean[]) => {
    const next = { ...readTries(), [key]: list };
    setAll(next);
    try { localStorage.setItem(TRIED, JSON.stringify(next)); } catch { /* only this visit */ }
    setT(null);
    setRan(false);
  };
  const end = Math.max(20, (s.lines.at(-1)?.t ?? 0) + 5), stop = () => {
    setT(null);
    hush();
  };
  useEffect(() => { if (!on) stop(); }, [on]);
  useEffect(() => {
    if (t === null) return;
    if (t === -5) aloud(`Try ${n}. ${side === 'attack'
      ? `You attack${s.site ? ` and go to ${s.site}` : ''}.`
      : 'You defend.'} Get ready.`);
    if (t === 0) {
      const first = s.lines.filter((l) => l.t <= 0);
      aloud(`Go. ${first.map((l) => l.text).join('. ')}`, false);
    } else if (t > 0) for (const l of s.lines) if (l.t === t) aloud(l.text, false);
    if (t >= end) {
      setT(null);
      setRan(true);
      cheer();
      return;
    }
    const id = setTimeout(() => setT((x) => (x === null ? null : x + 1)), 1000);
    return () => clearTimeout(id);
  }, [t]);
  // Where their players usually are, so the copying side has places and not only abilities. Small counts are left out.
  const foe = orders?.team === team && orders.map === map ? orders.foeWays : null, placeOf = (i: number) => data.maps[map].places[i]?.name,
    startPlaces = side === 'defend' ? foe?.early && foe.early.rounds >= 10 ? `${foe.early.places.filter(([, n]) => n >= 5).slice(0, 5).map(([p, n]) => `${placeOf(p)} (${n})`).join(', ')}. The number is in how many of ${foe.early.rounds} rounds one of them stood there early. Spread over the first places.` : ''
      : foe ? Object.entries(foe.come).flatMap(([site, c]) => { const w = c.ways.filter(([, n]) => n >= 5)[0]; return w ? [`${site} from ${placeOf(w[0])} (${w[1]} of ${c.players} players)`] : []; }).join(', ') : '';
  // Who holds the Operator, and what comes later: both are habits that a script of abilities at the start leaves out.
  const habits = usual[`${team}|${map}`]?.people ?? [], gun = habits.filter((x) => x.kind === 'op' && x.side === side && x.n >= 5).map((x) => `${data.players[x.player] ?? x.player} in ${x.n} of ${x.rounds} rounds`).join(', '),
    late = laterText(data, live, team, map, side, null);
  const good = tries.filter(Boolean).length, done = tries.length >= TRIES;
  const [heard, setHeard] = useState(''), [told, setTold] = useState('');
  const said = (text: string) => {
    if (isEcho(text, s.lines.map((l) => l.text).join(' '))) return; // Boo heard itself
    const w = text.toLowerCase(), r = heardResult(text);
    setHeard(text);
    setTold('');
    if (t !== null) {
      if (/\b(stop|end)\b/.test(w)) {
        stop();
        setRan(true);
      }
    } else if (tries.length && /\b(undo|take (?:it|that) back)\b/.test(w)) { write(tries.slice(0, -1)); setTold('Taken back.'); aloud('Taken back.'); }
    else if (!done && ran && r) write([...tries, r === 'good']);
    else if (!done && r && /work/.test(w)) setTold('Start a try first, then tell me how it went.');
    else if (!done && /\b(start|go|again|next|ready)\b/.test(w)) {
      setRan(false);
      setT(-5);
    } else {
      const a = orders ? hearPlayer(data, live, orders, text, me, spike) : null,
        s = a?.kind === 'answer' ? a.say : 'I did not understand that. Say "start", "it worked" or "it did not work", or ask where they use an ability.';
      setTold(s);
      aloud(s);
    }
  };
  if (!has('attack') && !has('defend')) return <p>We have too few of their rounds on this map to copy them. Choose
    another map or opponent.</p>;
  return <>
    <p>Run their round in a custom game. Two or three teammates copy {data.teams[team]} and wear the headphones. Boo
      reads them the script. The others do not know what comes.</p>
    <div className="filters"><label>{data.teams[team]}<select value={side}
      disabled={t !== null}
      onChange={(e) => {
        setSide(e.target.value as typeof side);
        setRan(false);
      }}>{(['defend', 'attack'] as const).filter(has).map((x) => <option key={x} value={x}>{x === 'attack'
      ? 'They attack'
      : 'They defend'}</option>)}</select></label></div>
    <ol className="tries" aria-label="Tries">{Array.from(
      { length: TRIES },
      (_, i) => <li key={i}
        className={tries[i] === undefined ? (i === tries.length ? 'now' : '') : tries[i] ? 'good' : 'bad'}><span
        className="sr">{tries[i] === undefined ? 'not played' : tries[i] ? 'worked' : 'did not work'}</span>{i + 1}</li>
    )}</ol>
    {done ? <div className="bubble sure"><p>{good >= ENOUGH_GOOD
        ? `Our answer worked in ${good} of ${TRIES}. Take it into a scrim.`
        : `Our answer worked in ${good} of ${TRIES}. Change the answer and run it again.`}</p></div>
      : <div className="bubble"><p>{t === null ? (ran ? 'Did our answer work?' : `Try ${n} of ${TRIES}`) : t < 0
        ? `Starts in ${-t}`
        : `${t} seconds in`}</p></div>}
    <div className="actions">
      {done ? <button type="button" className="main" onClick={() => write([])}>Start ten new tries</button> : t !== null
        ? <button type="button" className="main" onClick={() => {
          stop();
          setRan(true);
        }}>Stop this try</button>
        : ran ? <>
            <button type="button" className="main" onClick={() => write([...tries, true])}>It worked</button>
            <button type="button" onClick={() => write([...tries, false])}>It did not work</button>
            <button type="button" onClick={() => {
              setRan(false);
              setT(-5);
            }}>Play it again
            </button>
          </>
          : <button type="button" className="main" onClick={() => setT(-5)}>Start try {n}</button>}
      {!done && <button type="button" aria-expanded={shown} onClick={() => setShown(!shown)}>{shown
        ? 'Hide the script'
        : 'Show the script'}</button>}
      {tries.length > 0 && t === null && <button type="button" onClick={() => write(tries.slice(0, -1))}>Undo
        the last one</button>}
    </div>
    <Mic on={on} hint="Start, stop, it worked, it did not work" onSaid={said} />
    {heard && <p className="heard"><span>You: "{heard}"</span></p>}
    {told && <p className="small" role="status">Boo: {told}</p>}
    {shown && !done && <><p className="small">Only for the teammates who copy them.</p>
      {startPlaces && <p className="small"><b>{side === 'defend' ? 'Where to stand at the start' : 'Which way to go in'}:</b> {startPlaces}</p>}
      {gun && <p className="small"><b>The Operator:</b> {gun}</p>}
      {late && <p className="small"><b>Later in the round:</b> {late}</p>}
      <ul className="facts">{s.site && <li><b>Go to {s.site}</b></li>}{s.lines.map((l, i) => <li key={i}
        className={t !== null && t >= l.t ? 'past' : ''}><b>{l.t ? `${l.t} s in` : 'At the start'}</b> {l.text}
      </li>)}{!s.lines.length && <li>Nothing special this time. Play a normal round.</li>}</ul>
    </>}
    <p className="small">These are made-up rounds from real counts, not copies of one round. Each ability comes up about
      as often, and at about the same time, as in their past rounds, so some tries come without the habit. Two abilities
      in one try may never have been used together. Players choose their own paths and fights. {!canSpeak()
        && 'This browser cannot speak, so show the script instead.'}</p>
  </>;
}
