// Screen: the practice round with bots.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Ask } from './Ask';
import { day, type MatchUp } from './Boo';
import { BLIND, FLASH_REACH, Floor, HIDE, LENGTH, SCOPE, SMOKE_REACH, TICK, TYPICAL, type Bot, type BotTeam, type League, type Typical } from './bots.ts';
import { nice, type Card } from './cards.ts';
import { counterOf } from './counters.ts';
import { CLOUD9_GC, type MapData, type UsualPerson, type WatchData } from './data.ts';
import { abilityKind, KIND_WORDS } from './ability-kinds.ts';
import { typeOf, TYPES } from './agent-types.ts';
import { CREW } from './toys.ts';
import { Map3D, ViewSwitch, type View } from './Map3D';
import { placeLabels } from './MapView';
import { merge } from './own-rounds.ts';
import type { Orders } from './player-side.ts';
import {
  aboutOf,
  unplayed,
  forTypical,
  operatorOf,
  typicalTeam,
  actCall,
  botsFor,
  cueOf,
  ENOUGH,
  fileNames,
  FULL,
  nearSite,
  holds,
  MANY,
  playRound,
  resultOf,
  roundFor,
  runOfCall,
  type CallRun,
  rarePlays,
  sideName,
  siteCell,
  sites as sitesOf,
  spawn,
  STYLES,
  tidy,
  tryCallMany,
  tryMany,
  walkPlan,
  type Files,
  type Line,
  type Picks,
  type Setup,
  type Side,
  type Spec,
  type Style
} from './round.ts';
import { lastNote } from './usual.ts';
import { operatorSeen } from './way-in.ts';
import { SoWhat } from './SoWhat.tsx';
import { alsoThere, ownTool, weAttack } from './match-plan.ts';
import { mostMet, nextStep, resultOfHold, runOfHold, tryHoldMany } from './next-step.ts';
import { botsAnswer } from './so-what.ts';
import { callouts } from './callouts.ts';
import { canSpeak, hush, speak } from './voice.ts';

const FEW = 15, FRESH = 10;
const files = new Map<string, Promise<unknown>>();

/** Each file is asked for once. A team that never played this map and side has none. */
function load<T>(name: string): Promise<T | null> {
  let f = files.get(name);
  if (!f) files.set(
    name,
    (f =
      fetch(`${import.meta.env.BASE_URL}results/bots/${name}.json`).then((r) => (r.headers.get('content-type')?.includes(
        'json') ? r.json() : null)).catch((e) => {
        files.delete(name);
        throw e;
      }))
  );
  return f as Promise<T | null>;
}

type Loaded = Files & { key: string };

/** Eka's practice round: the opponent's bots on the map, against a plan you draw or against Cloud9 GC's own bots. */
export function BotsView({ start = null, onStarted, me, orders, people, published, own, onAdd, data, watch, match, active, view, onView, onPractise, onBoo }: {
  /** A call to play at once, sent from the match plan. */ start?: number | null; onStarted?: () => void;
  /** The name of the player who uses this app, when they told us. */ me?: string;
  orders: Orders | null;
  /** What their players do more than others. */ people?: UsualPerson[];
  published: MapData;
  own: BotTeam[];
  onAdd: () => void;
  data: MapData;
  watch: WatchData;
  match: MatchUp;
  active: boolean;
  view: View;
  onView: (v: View) => void;
  onPractise: (c: Card) => void;
  onBoo: () => void
}) {
  const [side, setSide] = useState<Side>('defend'), [want, setWant] = useState<number | null>(null);
  const [got, setGot] = useState<Loaded | null>(null), [failed, setFailed] = useState(false), [seen, setSeen] = useState(
    false), ourSide: Side = side === 'attack' ? 'defend' : 'attack', key = `${match.team}-${match.map}-${side}`;
  useEffect(() => { if (active) setSeen(true); }, [active]);
  useEffect(() => { if (start === null || !orders?.calls[start]) return;
    setSide(weAttack(orders.calls[start].title) ? 'defend' : 'attack'); setWant(start); onStarted?.(); }, [start]);
  useEffect(() => {
    if (!seen) return; // nothing is downloaded until the screen is opened
    let live = true;
    setFailed(false);
    const empty = (team: string, s: Side): BotTeam => ({ team, map: match.map, side: s, abilities: [], matches: [] });
    const team = (id: string, s: Side) => (published.rounds[`${id}|${match.map}|${s}`] ? load<BotTeam>(fileNames(
      id,
      match.map,
      s
    ).theirs) : null), nobody: Typical = { abilities: [], uses: {} };
    Promise.all([
      team(match.team, side),
      team(CLOUD9_GC, ourSide),
      load<League>(`everyone-${match.map}-attack`),
      load<League>(`everyone-${match.map}-defend`),
      load<Typical>(`agents-${match.map}-attack`),
      load<Typical>(`agents-${match.map}-defend`)
    ])
      .then(([theirs, ours, attack, defend, a, b]) => {
        if (live) setGot({
          key,
          theirs: theirs ?? empty(match.team, side),
          ours: ours ?? empty(CLOUD9_GC, ourSide),
          leagues: { attack: attack ?? {}, defend: defend ?? {} },
          typical: { attack: a ?? nobody, defend: b ?? nobody }
        });
      }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [seen, key]);
  return (
    <section id="bots" className="bots" aria-labelledby="bots-title">
      <h2 id="bots-title">Practice round</h2>
      <p>Five bots play {data.teams[match.team]}. What each real player did most with abilities is kept; the
        rest, and how they walk, is what players of that agent usually do. Bots never shoot and nobody wins: use it to find a plan worth playing for real.</p>
      <div className="modes" role="group" aria-label="The opponent's side">
        {(['defend', 'attack'] as const).map((s) => <button key={s}
          type="button"
          aria-pressed={side === s}
          onClick={() => { setWant(null); setSide(s); }}>They {s === 'attack' ? 'attack' : 'defend'}</button>)}
      </div>
      {got?.key === key ? <Arena key={`${key}|${own.map((t) => t.matches.map((m) => `${m.id}:${m.rounds}`).join()).join(
          ';')}`}
          me={me}
          want={want}
          onWant={(call, to) => { setWant(call); if (to) setSide(to); }}
          orders={orders}
          people={people}
          data={data}
          watch={watch}
          match={match}
          got={got}
          own={own}
          active={active}
          view={view}
          onView={onView}
          onPractise={onPractise}
          onBoo={onBoo} />
        : <p className="wait">{failed
          ? 'The bots could not be loaded. Check the connection and choose a side again.'
          : 'Loading the bots…'}</p>}
      <div className="actions">
        <button type="button" onClick={onAdd}>Add your matches</button>
      </div>
    </section>
  );
}

/** Which matches the bots learn from: a date range, then single matches. */
function useMatches(t: BotTeam) {
  const dates = t.matches.map((m) => m.date).sort(), [from, setFrom] = useState(''), [to, setTo] = useState(''), [off, setOff] = useState<Set<string>>(
    new Set());
  const inside = t.matches.filter((m) => (!from || m.date >= from) && (!to || m.date <= to)),
    on = useMemo(() => inside.filter((m) => !off.has(m.id)), [t, from, to, off]);
  return {
    all: t.matches,
    inside,
    on,
    from,
    to,
    off,
    first: dates[0],
    last: dates.at(-1),
    setFrom,
    setTo,
    toggle: (id: string) => setOff((o) => {
      const n = new Set(o);
      if (!n.delete(id)) n.add(id);
      return n;
    }),
    only: (id: string) => {
      setFrom('');
      setTo('');
      setOff(new Set(t.matches.map((m) => m.id).filter((x) => x !== id)));
    },
    every: () => setOff(new Set())
  };
}

function Matches({ name, m }: { name: string; m: ReturnType<typeof useMatches> }) {
  const rounds = m.on.reduce((n, x) => n + x.rounds, 0);
  return <details className="matches">
    <summary>{name}: {m.on.length} of {m.all.length} {m.all.length === 1
      ? 'match'
      : 'matches'}, {rounds} rounds
    </summary>
    <div className="filters">
      <label>From<input type="date"
        value={m.from}
        min={m.first}
        max={m.last}
        onChange={(e) => m.setFrom(e.target.value)} /></label>
      <label>To<input type="date"
        value={m.to}
        min={m.first}
        max={m.last}
        onChange={(e) => m.setTo(e.target.value)} /></label>
    </div>
    <ul>{m.inside.map((x) => <li key={x.id}><label><input type="checkbox"
      checked={!m.off.has(x.id)}
      onChange={() => m.toggle(x.id)} /> {day(x.date)}, vs {x.foe} ({x.rounds} rounds{x.id.startsWith('own|')
      ? ', yours'
      : ''})</label>{m.all.length > 1 && <button type="button"
        className="link"
        aria-label={`Only the match on ${day(x.date)} vs ${x.foe}`}
        onClick={() => m.only(x.id)}>Only this one</button>}</li>)}</ul>
    {m.off.size > 0 && <button type="button" className="link" onClick={m.every}>Use all matches again</button>}
    {!m.inside.length && <p className="small">No matches between these dates.</p>}
  </details>;
}

/** Agent and play style for each bot. */
function Players({ name, data, team, bots, picks, typical, league, onChange, onReset }: {
  name: string;
  data: MapData;
  team: BotTeam;
  bots: Bot[];
  picks: Picks;
  typical: Typical;
  league: League;
  onChange: (p: string, to: Picks[string]) => void;
  onReset: () => void
}) {
  const own = (p: string) => {
    const m = new Map<string, number>();
    for (const x of team.matches) {
      const l = x.players[p];
      if (l) m.set(l.agent, (m.get(l.agent) ?? 0) + l.rounds);
    }
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const free = Object.keys(typical.uses).filter((a) => league[a]?.rounds >= ENOUGH).sort();
  return <details className="players">
    <summary>Change agents and play styles: {name}</summary>
    {bots.map((b) => {
      const mine = own(b.player), who = data.players[b.player] ?? b.player;
      return <div key={b.player} className="filters" role="group" aria-label={who}>
        <label>{who}<select value={b.agent} onChange={(e) => onChange(b.player, { agent: e.target.value })}>
          <optgroup label="Their own rounds">{mine.map(([a, n]) => <option key={a}
            value={a}>{nice(a)} ({n} rounds)</option>)}</optgroup>
          <optgroup label="Like any player of the agent">{free.filter((a) => !mine.some(([x]) => x === a)).map((a) =>
            <option key={a} value={a}>{nice(a)}</option>)}</optgroup>
        </select></label>
        <label>Play style<select value={picks[b.player]?.style ?? 'normal'}
          onChange={(e) => onChange(
            b.player,
            { style: e.target.value as Style }
          )}>{Object.entries(STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>;
    })}
    <p className="small">Play styles are Peekaboo's own settings for "what if", not something from the match data. They
      change where a bot walks, not which abilities it uses.</p>
    {bots.some((b) => picks[b.player]) && <button type="button" className="link" onClick={onReset}>Back to the real
      players</button>}
  </details>;
}

/** What one mark on the map was: the ability, who used it, when, and what it does. */
const castSays = (l: Line) => {
  const [word, what] = KIND_WORDS[abilityKind(l.ability ?? '')];
  return `${nice(l.ability ?? '')} by ${l.who}, ${Math.floor(l.t)} s. ${word}: ${what}.`;
};

function Arena({ me, want, onWant, orders: planned0, people, data, watch, match, got, own, active, view, onView, onPractise, onBoo }: {
  me?: string;
  /** A call that was chosen on the other side: it starts as soon as these bots are there. */ want: number | null;
  onWant: (call: number | null, side?: Side) => void;
  orders: Orders | null;
  people?: UsualPerson[];
  view: View;
  onView: (v: View) => void;
  data: MapData;
  watch: WatchData;
  match: MatchUp;
  got: Loaded;
  own: BotTeam[];
  active: boolean;
  onPractise: (c: Card) => void;
  onBoo: () => void
}) {
  const g = data.maps[match.map], floor = useMemo(() => new Floor(g), [g]), labels = useMemo(() => placeLabels(g), [g]);
  // No rounds of this team here: then the calls can still be played, against typical agents. The page says so.
  const about0 = useMemo(() => (planned0?.team === match.team && planned0.map === match.map ? planned0.calls.flatMap((c) => aboutOf(c.habit)?.agent ?? []) : []), [planned0, match]);
  const theirData = useMemo(() => { const t = merge(got.theirs, own); return t.matches.length ? t : typicalTeam(match.map, got.theirs.side, got.typical[got.theirs.side], got.leagues[got.theirs.side], about0); }, [got, own, about0]),
    standIn = theirData.team === TYPICAL, orders = useMemo(() => (standIn && planned0 ? forTypical(planned0) : planned0), [standIn, planned0]),
    ourData = useMemo(() => merge(got.ours, own), [got, own]),
    side = got.theirs.side,
    ourSide = got.ours.side;
  const theirM = useMatches(theirData), ourM = useMatches(ourData);
  const [mine, setPicks] = useState<Picks>({}),
    change = (p: string, to: Picks[string]) => setPicks((o) => ({ ...o, [p]: { ...o[p], ...to } }));
  // A call about invert's Razorvine needs invert on Vyse. So for that call they play it, and the page says so. An agent the coach chose stays.
  const [run, setRun] = useState<CallRun | null>(null), need = useMemo(() => (run ? aboutOf(orders?.calls[run.call]?.habit) ?? operatorOf(orders?.calls[run.call]?.habit) : null), [run, orders]),
    base = useMemo(() => botsFor(data, theirData, theirM.on, got.leagues[side], got.typical[side], mine), [theirData, theirM.on, mine]),
    usualAgent = need && base.find((b) => b.player === need.player)?.agent, swap = !!need && !!usualAgent && usualAgent !== need.agent && !mine[need.player]?.agent,
    picks = useMemo((): Picks => (swap ? { ...mine, [need!.player]: { ...mine[need!.player], agent: need!.agent } } : mine), [mine, swap, need]);
  const theirs = useMemo(() => (swap ? botsFor(data, theirData, theirM.on, got.leagues[side], got.typical[side], picks) : base), [base, swap, picks]),
    ourBots = useMemo(
      () => botsFor(data, ourData, ourM.on, got.leagues[ourSide], got.typical[ourSide], picks),
      [ourData, ourM.on, picks]
    );
  const sites = useMemo(() => sitesOf(g), [g]),
    cellAt = (i: number) => siteCell(g, floor, i),
    home = useMemo(() => spawn(g, floor, ourSide), [g, floor]);
  const all = (i: number) => Array.from({ length: 5 }, () => [cellAt(sites[i])]),
    spread = () => Array.from({ length: 5 }, (_, i) => [cellAt(sites[i % sites.length])]);
  const [who, setWho] = useState<'plan' | 'bots'>('plan'), [plan, setPlan] = useState<number[][]>(() => (ourSide
  === 'attack' ? all(0) : spread())), [token, setToken] = useState(0);
  const [focus, setFocus] = useState<number | undefined>(),
    team = theirs.every((b) => (picks[b.player]?.style ?? 'normal') === (picks[theirs[0]?.player]?.style ?? 'normal'))
      ? picks[theirs[0]?.player]?.style ?? 'normal'
      : 'mixed';
  const [seed, setSeed] = useState(1), [surprise, setSurprise] = useState(true), [t, setT] = useState(0), [playing, setPlaying] = useState(
    false), [fast, setFast] = useState(3), [many, setMany] = useState<ReturnType<typeof tryMany> | null>(null), [calls100, setCalls100] = useState<ReturnType<typeof tryCallMany> | null>(null), [holds100, setHolds100] = useState<ReturnType<typeof tryHoldMany> | null>(null), [voice, setVoice] = useState(
    false);
  const name = (p: string) => data.players[p] ?? (p.startsWith('any-') ? `any ${nice(p.slice(4))}` : p), placeName = (i: number) => g.places[i].name;

  // On a phone the buttons are far below the map: bring it back before something plays.
  const wrap = useRef<HTMLDivElement>(null), toMap = () => { const top = wrap.current?.getBoundingClientRect().top ?? 0;
    if (top < -40 || top > 120) wrap.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  // One of our own calls on the map: the real five, one of them to follow, and a result at the end.
  const [ours, setOurs] = useState(true), [find, setFind] = useState(false), [eye, setEye] = useState<string>(''),
    here = orders?.team === match.team && orders.map === match.map ? orders : null,
    runs = useMemo(() => (!here ? [] : side === 'defend' ? (here.ways ?? []).flatMap((w) => runOfCall(g, floor, here, w) ?? []) : here.calls.flatMap((_, i) => runOfHold(g, floor, here, i) ?? [])), [here, side, g, floor]),
    choices = useMemo(() => (here ? here.calls.flatMap((c, i) => { const way = here.ways?.find((w) => w.call === i); return way ? [{ i, text: way.site, side: 'defend' as Side }] : weAttack(c.title) || !runOfHold(g, floor, here, i) ? [] : [{ i, text: 'defence', side: 'attack' as Side }]; }) : []), [here, g, floor]),
    // Our attack calls without a way in have no route to walk.
    noWay = here ? here.calls.flatMap((c, i) => (c.title.trim() && weAttack(c.title) && !here.ways?.some((w) => w.call === i) ? [i + 1] : [])) : [],
    speedSet = useRef(false),
    drawn = (to: number[][] | ((p: number[][]) => number[][])) => { setRun(null); setEye(''); setPlan(to); },
    tryCall = (c: CallRun) => { setWho('plan'); setRun(c); setPlan(c.stops); setEye(me && c.names.includes(me) ? me : c.names[c.first]); setOurs(true); setFind(true); setSurprise(false); if (!speedSet.current) setFast(1); setSniper(operatorOf(orders?.calls[c.call]?.habit)?.player ?? ''); setT(clock.current = 0); setPlaying(true); toMap(); };
  useEffect(() => { setRun(null); setEye(''); }, [runs]);
  // Their player who holds the Operator more than others do, with our toy sniper at the place where we saw it most.
  const armed = useMemo(() => (people ?? []).flatMap((x) => (x.kind === 'op' && x.side === side && theirs.some((b) => b.player === x.player && b.agent === x.agent)
      ? [{ x, seen: operatorSeen(data, match.team, match.map, x) }] : [])), [people, side, theirs, data, match]),
    [sniper, setSniper] = useState(''), held = armed.find((a) => a.x.player === sniper),
    op = useMemo(() => (held ? { player: held.x.player, place: held.seen?.place ?? null } : undefined), [held]);
  // A call that waits for a wall depends on when they use it in this round.
  const waitFor = run?.peek?.wait ? seed : 0, foes = useMemo((): Setup => ({ d: data, g, floor, side, theirs, ours: [], plan: null, picks, rare: [], focus, op: holds(g, floor, op) }), [data, g, floor, side, theirs, picks, focus, op]);
  const acted = useMemo(() => (run ? actCall(foes, run, home, waitFor) : null), [run, home, foes, waitFor]),
    planned = useMemo(() => acted?.paths ?? walkPlan(plan, home, floor), [acted, plan, home, floor]);
  // One rare play from Boo's list, by a player who is on the map as a bot.
  const rare = useMemo(() => rarePlays(watch, match.team, match.map, side, theirs), [watch, match, side, theirs]);
  const setup = useMemo((): Setup => ({ ...foes, ours: ourBots, plan: who === 'plan' ? planned : null, rare, names: run?.names, casts: ours ? acted?.casts : undefined }),
    [foes, ourBots, who, planned, rare, run, acted, ours]);
  // A call that says "when C is full" or "look for the Alarmbot at B" is only worth practising in such a round, so we look for the next one.
  useEffect(() => { if (find && run && acted) { setFind(false); setSeed((s) => roundFor(setup, run, acted, s)); } }, [find, run, acted, setup]);
  const bare = useMemo(() => (run && ours && acted?.casts.length ? playRound({ ...setup, casts: undefined }, seed, surprise).meets : undefined), [run, ours, acted, setup, seed, surprise]);
  const spec: Spec = {
    team: match.team,
    map: match.map,
    side,
    seed,
    surprise,
    focus,
    op,
    matches: theirM.on.map((m) => m.id),
    picks, ...(who === 'plan' ? { plan } : { ourMatches: ourM.on.map((m) => m.id) })
  };
  const now = useMemo(() => playRound(setup, seed, surprise), [setup, seed, surprise]), { ourPaths } = now;
  // The bots do not fight. The coach says who goes out and when, and that player does nothing after it.
  const [outs, setOuts] = useState<Record<string, number>>({}),
    log = useMemo(
      () => now.log.filter((l) => (l.about ?? []).every((p) => outs[p] === undefined || l.t <= outs[p])),
      [now, outs]
    );
  useEffect(() => setOuts({}), [now]);
  // Who is out walks no further and meets nobody, so the result must know it too.
  const left = useMemo(() => ({ ...now, ourPaths: now.ourPaths.map((p, i) => (outs[`us${i}`] === undefined ? p : p.slice(0, Math.floor(outs[`us${i}`] / TICK) + 1))),
      meets: now.meets.filter((m) => m.t <= Math.min(outs[`us${m.ours}`] ?? LENGTH, outs[`foe${m.theirs}`] ?? LENGTH)) }), [now, outs]), someOut = Object.keys(outs).length > 0,
    outNames = run ? run.names.filter((_, i) => outs[`us${i}`] !== undefined) : [], cue = run ? cueOf(run, now.theirs, g.near, name) : null;
  // Who is out throws nothing any more.
  const madeCasts = (acted?.casts ?? []).filter((x) => (outs[`us${x.who}`] ?? Infinity) > x.t);
  const gone = (id: string) => outs[id] !== undefined && outs[id] <= t,
    wiped = (['foe', 'us'] as const).flatMap((team) => {
      const n = team === 'foe' ? now.theirs.length : ourPaths.length,
        times = Array.from({ length: n }, (_, i) => outs[`${team}${i}`]);
      return n > 1 && times.every((x) => x !== undefined && x <= t) ? [{ out: team, at: Math.max(...times) }] : [];
    })[0];
  const [last, setLast] = useState(''), toggle = (id: string) => {
    const next = { ...outs };
    if (gone(id)) delete next[id]; else next[id] = t;
    setLast(gone(id) ? '' : id);
    setAfter(0);
    setOuts(next);
  };
  // While the clock stands still, the newest player to go out still falls, and a team wipe still plays.
  const [after, setAfter] = useState(0), lastAt = outs[last];
  useEffect(() => {
    if (after) setAfter(0); // only when needed: setting it on every tick makes React count an endless loop
    if (lastAt === undefined || playing || t !== lastAt) return;
    const from = performance.now();
    let f = requestAnimationFrame(function tick(at) {
      const s = Math.max(0, at - from) / 1000;
      setAfter(s);
      if (s < 3) f = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(f);
  }, [last, lastAt, playing, t]);
  const past = log.filter((l) => l.t <= t), lines = tidy(past), list = useRef<HTMLOListElement>(null);
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [past.length]); // keep the newest line in view

  useEffect(() => {
    setMany(null);
    if (find) return; // a call that starts now may change one of their agents
    setT(0);
    setPlaying(false);
  }, [theirs, ourBots, who]);
  useEffect(() => { setMany(null); }, [plan]);
  // The answer stands below the settings: bring it to the eye.
  const manyBox = useRef<HTMLDivElement>(null);
  useEffect(() => { if (many) manyBox.current?.scrollIntoView({ block: 'nearest' }); }, [many]);
  useEffect(() => { setCalls100(null); setHolds100(null); }, [foes, run]);
  useEffect(() => {
    setMany(null);
    setT(0);
    setPlaying(false);
  }, [focus]);
  useEffect(() => {
    if (!active) {
      setPlaying(false);
      hush();
    }
  }, [active]);
  useEffect(() => hush, []);

  // The clock. Boo's mascot jumps when the surprise comes.
  const clock = useRef(0), heard = useRef(-1), told = useRef(false), rare1 = log.find((l) => l.boo);
  useEffect(() => {
    clock.current = t;
    if (t < (rare1?.t ?? 0)) told.current = false; else if (playing && rare1 && !told.current) {
      told.current = true;
      onBoo();
    }
  }, [t]);
  // The voice reads what is new since the last picture. Moving the slider is silent.
  useEffect(() => {
    if (t < heard.current || !playing) heard.current = t === 0 ? -1 : t;
    if (playing) {
      if (voice && t > heard.current) speak(callouts(log, heard.current, t));
      heard.current = t;
    }
  }, [t, playing]);
  useEffect(() => { if (!playing) hush(); }, [playing]);
  const talk = () => {
    if (voice) hush(); else {
      setFast(1);
      speak([{ text: 'Voice on.', loud: true, who: 'meet' }]);
    }
    setVoice(!voice);
  };
  useEffect(() => {
    if (!playing) return;
    let frame = 0, last = performance.now();
    const tick = (at: number) => {
      const next = Math.min(
        LENGTH,
        clock.current + (Math.max(0, at - last) / 1000) * fast
      );
      last = at;
      clock.current = next;
      setT(next);
      if (next >= LENGTH) setPlaying(false); else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, fast]);
  const start = () => {
    if (t >= LENGTH) setT(clock.current = 0);
    setPlaying(!playing);
  };
  const again = () => {
    setSeed((s) => s + 1);
    if (run) setFind(true);
    setT(clock.current = 0);
    told.current = false;
    setPlaying(true);
    toMap();
  };

  // The last effect of a new side: the call that was asked for starts by itself.
  useEffect(() => { const c = want === null ? undefined : runs.find((x) => x.call === want); if (c) { onWant(null); tryCall(c); } }, [want, runs]);
  // Who of us can hide or blind a place: a free smoke first, then a flash. The first one in keeps their hands free.
  const helper = (_: string, busy: string[]) => { if (!run || !here) return null;
    const l = here.jobs.filter((j, i) => i !== run.first && i !== run.watcher?.i && !busy.includes(j.name)).map((j) => ({ player: j.player, name: j.name, agent: j.agent, type: j.agent ? typeOf(j.agent) : null, here: true }));
    for (const smoke of [true, false]) for (const p of l) { const ability = ownTool(data, match.map, p, smoke); if (ability) return { name: p.name, ability }; }
    return null; };
  // A site smoke that stands in a job, while the plan's own smoke or flash is the one that is played.
  const leftOut = run && here && !run.hold ? here.jobs.flatMap((j) => { const line = j.text.split('\n').find((l) => l.startsWith('On attack')) ?? '', tool = line.match(/smoke .*?with ([A-Z][a-z ]+)\./)?.[1];
    return tool && /[A-C] Site/.test(line) && !run.casts.some((c) => c.name === j.name && c.place === run.site) ? [`${j.name}'s ${tool} at ${run.site}`] : []; }) : [];
  const most = calls100?.rounds ? mostMet(g, calls100.firsts) : null, mostHelp = most && helper(most.place, acted?.casts.filter((c) => c.place === most.place).map((c) => c.name) ?? []);

  const [cursor, setCursor] = useState<number | null>(null);
  const goTo = (cell: number) => {
    if (who !== 'plan' || run) return; // a tap must not end a call without a word
    const c = floor.snap(cell);
    setPlaying(false);
    setT(0);
    drawn((p) => p.map((s, i) => (i !== token ? s : s.length >= 4 ? [c] : [...s, c])));
  };
  const click = (e: MouseEvent<SVGSVGElement>) => {
    if (who !== 'plan') return;
    const b = e.currentTarget.getBoundingClientRect();
    goTo(Math.min(g.rows - 1, Math.max(0, Math.floor(((e.clientY - b.top) / b.height) * g.rows))) * g.cols
      + Math.min(g.cols - 1, Math.max(0, Math.floor(((e.clientX - b.left) / b.width) * g.cols))));
  };
  const keys = (e: KeyboardEvent<SVGSVGElement>) => {
    const d = ({
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    } as Record<string, [number, number]>)[e.key], c = cursor ?? home;
    if (who !== 'plan') return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      goTo(c);
      return;
    }
    if (!d) return;
    e.preventDefault();
    setCursor(Math.min(g.rows - 1, Math.max(0, Math.floor(c / g.cols) + d[1])) * g.cols + Math.min(
      g.cols - 1,
      Math.max(0, (c % g.cols) + d[0])
    ));
  };
  const xy = (c: number) => [(c % g.cols) + 0.5, Math.floor(c / g.cols) + 0.5];
  const spot = (path: number[], time: number) => {
    const k = Math.min(path.length - 1, Math.floor(time / TICK)),
      f = time / TICK - k,
      a = xy(path[k]),
      b = xy(path[Math.min(path.length - 1, k + 1)]);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  const ground = useMemo(() => g.outline.map((c) => <rect key={c}
    x={c % g.cols}
    y={Math.floor(c / g.cols)}
    width={1}
    height={1}
    className="floor" />), [g]);
  // Players standing in one square are placed around it, so every one stays readable.
  const until = (id: string) => Math.min(t, outs[id] ?? Infinity);
  const crowd = (paths: number[][], team: string) => paths.map((p, i) => {
    const [px, py] = spot(p, until(`${team}${i}`)),
      before = paths.slice(0, i).filter((q, j) => {
        const o = spot(q, until(`${team}${j}`));
        return Math.hypot(o[0] - px, o[1] - py) < 0.8;
      }).length, [ox, oy] = [[0, 0], [1.25, 0], [0.6, 1.1], [-0.65, 1.1], [-1.25, 0]][before];
    return [Math.min(g.cols - 0.7, Math.max(0.7, px + ox)), Math.min(g.rows - 0.7, py + oy)];
  });
  // While you follow one player, only the ability that the call is about keeps its name.
  const called = (l: Line) => !!run && !!l.foe && !!orders?.calls[run.call]?.title.includes(nice(l.ability ?? ''));
  const lasts = (l: Line) => { const c = counterOf(l.ability ?? ''); return run && c?.how === 'wait' ? c.seconds : undefined; },
    up = run && log.find((l) => called(l) && lasts(l) && (l.text.endsWith(`, ${run.watcher?.at}`))),
    fell = up ? `${up.who}'s ${nice(up.ability!)} fell after about ${Math.round(up.t + lasts(up)!)} seconds.` : undefined;
  const solid = useMemo(() => {
    if (view !== '3d') return {};
    const pawns = (
      paths: number[][],
      team: 'us' | 'foe',
      full: (i: number) => string,
      agent: (i: number) => string | undefined
    ) => crowd(paths, team).map(([x, y], i) => {
      const id = `${team}${i}`,
        a = spot(paths[i], t),
        b = spot(paths[i], Math.min(LENGTH, t + TICK)),
        type = agent(i);
      return {
        x,
        y, ...(gone(id) && { out: t - outs[id] + (t !== outs[id] ? 0 : id === last ? after : 9) }),
        team,
        sniper: team === 'foe' && now.theirs[i].player === op?.player,
        name: team === 'foe' && now.theirs[i].player === op?.player ? `${full(i)} · Operator` : eye && full(i) !== eye && !(team === 'us' && i === run?.watcher?.i) ? '' : type ? `${full(i)} · ${nice(type)}` : full(i),
        type: type ? typeOf(type) : null,
        to: [b[0] - a[0], b[1] - a[1]] as [number, number]
      };
    });
    return {
      pawns: [
        ...pawns(
          ourPaths,
          'us',
          (i) => (who === 'plan' ? run?.names[i] ?? String(i + 1) : name(now.ours[i].player)),
          (i) => (who === 'plan' ? run?.agents[i] : ourBots[i]?.agent)
        ), ...pawns(now.theirs.map((r) => r.path), 'foe', (i) => name(now.theirs[i].player), (i) => theirs[i]?.agent)
      ],
      casts: past.filter((l) => l.foe !== null).map((l) => {
        const kind = abilityKind(l.ability ?? ''), [word] = KIND_WORDS[kind], its = nice(l.ability ?? '');
        return {
          cell: l.cell,
          team: l.foe ? 'foe' as const : 'us' as const,
          age: t - l.t,
          lasts: lasts(l),
          kind,
          name: eye && l.who !== eye && !called(l) ? undefined : kind === 'other' ? its : `${word}: ${its}`,
          short: kind === 'other' ? its : word,
          tip: castSays(l)
        };
      }), rings: past.filter((l) => l.foe === null && t - l.t < 2.5).map((l) => l.cell),
      routes: who === 'plan' && t === 0
        ? plan.map((_, i) => ({ cells: [...new Set(planned[i])], on: i === token }))
        : [], shout: rare1 && t >= rare1.t && t - rare1.t < 5 ? { cell: rare1.cell, text: 'Boo!' } : null,
      wipe: wiped ? { out: wiped.out, age: t - wiped.at + after } : null, speed: playing ? fast : 1,
    };
  }, [view, t, now, ourPaths, plan, token, who, g, outs, last, after, fast, playing, run, eye, op]);
  const dots = (paths: number[][], cls: 'us' | 'foe', tag: (i: number) => string) => paths.map((p, i) => {
    const [x, y] = crowd(paths, cls)[i], id = `${cls}${i}`;
    const trail = [6, 5, 4, 3, 2, 1, 0].map((n) => spot(p, Math.max(0, until(id) - n * TICK)).join(',')).join(' ');
    return <g key={i} className={`dot ${cls}${gone(id) ? ' out' : ''}`}>
      <polyline points={trail} />
      <circle cx={x} cy={y} r={0.62} />
      <text x={x} y={y}>{tag(i)}</text>
    </g>;
  });
  const thin = theirs.filter((b) => b.rounds < FEW), count = (n: number) => n.toFixed(1);
  const card = (): Card => {
    // As many calls as fit, always with the rare one, in the order they happen.
    const calls = now.theirs.flatMap((r) => r.calls.map((c) => ({
      ...c,
      bit: `${c.t} s ${name(r.player)} ${nice(c.ability)}, ${placeName(c.place)}. `
    }))).sort((a, b) => Number(!!b.boo) - Number(!!a.boo) || a.t - b.t);
    let room = 300 - 60;
    const detail = 'One of us copies these calls while the others run the plan. ' + calls.filter((c) => (room -=
      c.bit.length) >= 0).sort((a, b) => a.t - b.t).map((c) => c.bit).join('');
    return {
      kind: 'rehearse',
      habit: '',
      title: `Bot round ${seed}: ${data.teams[match.team]} ${sideName(side)}`.slice(0, 80),
      detail: detail.trim()
    };
  };

  if (!theirs.length) return <>
    <p>{theirData.matches.length
      ? 'Choose at least one match for the bots to learn from.'
      : `${data.teams[match.team]} has no ${sideName(side)} rounds on ${g.name} in the data. Choose another opponent, map or side, or add your own rounds.`}</p>
    {theirData.matches.length > 0 && <Matches name={data.teams[match.team]} m={theirM} />}
  </>;
  return (
    <div className="arena">
      {choices.length > 0 && <div className="ourcalls top" role="group" aria-label="Practise one of our calls">
        <h3>Practise our call</h3>
        <div className="actions">{choices.map((c) => <button key={c.i} type="button" className={run?.call === c.i ? 'main' : ''} aria-pressed={run?.call === c.i}
          onClick={() => { const x = runs.find((r) => r.call === c.i); if (x) tryCall(x); else onWant(c.i, c.side); }}>Call {c.i + 1}: {c.text}</button>)}</div>
        {noWay.length > 0 && <p className="small">Call {noWay.join(' and ')} {noWay.length > 1 ? 'have' : 'has'} no way in yet, so {noWay.length > 1 ? 'they are' : 'it is'} not here. Choose one under the call in the match plan.</p>}
        {run && <label>Follow<select value={eye} onChange={(e) => setEye(e.target.value)}>
          <option value="">Everyone</option>{run.names.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>}
        {run && <button type="button" className="link" onClick={() => { setPlaying(false); setT(clock.current = 0); drawn(side === 'defend' ? all(0) : spread()); }}>End the call and draw a plan</button>}
        {standIn && <p className="small"><b>These are not {data.teams[match.team]}.</b> We have none of their rounds here, so five typical agents play. Good to learn our own call, but it says nothing about them.</p>}
      </div>}
      <div className="mapwrap" ref={wrap}>
        <ViewSwitch view={view} onView={onView} />
        {view === '3d' ? active && <Map3D map={match.map}
          g={g}
          show={solid}
          onPick={who === 'plan' ? goTo : undefined}
          label={`${g.name} in 3D.${who === 'plan' && !run
            ? ` Click the ground to send player ${token + 1} there.`
            : ''} The list below the map tells what happens.`} /> : <svg viewBox={`0 0 ${g.cols} ${g.rows}`}
          className={who === 'plan' ? 'draw' : ''}
          role={who === 'plan' ? 'application' : 'img'}
          tabIndex={who === 'plan' ? 0 : -1}
          onClick={click}
          onKeyDown={keys}
          onBlur={() => setCursor(null)}
          aria-label={`${g.name} from above.${who === 'plan' ? ` Click to send player ${token
          + 1} there. Or move with the arrow keys and press Enter.` : ''} The list below the map tells what happens.`}>
          {ground}
          {labels.map((p) => <text key={p.name} x={p.x} y={p.y} className={`place ${p.kind}`}>{p.text}</text>)}
          {who === 'plan' && t === 0 && plan.map((s, i) => <polyline key={i}
            className={`route${i === token ? ' on' : ''}`}
            points={[...new Set(planned[i])].map((c) => xy(c).join(',')).join(' ')} />)}
          {cursor !== null && who === 'plan' && <rect x={(cursor % g.cols) + 0.05}
            y={Math.floor(cursor / g.cols) + 0.05}
            width={0.9}
            height={0.9}
            className="picked" />}
          {past.filter((l) => l.foe !== null).map((l, i) => {
            const [x, y] = xy(l.cell);
            return <g key={i} className={`cast ${l.foe ? 'foe' : 'us'}${t - l.t < 2 ? ' new' : ''}`}>
              <rect x={x - 0.36} y={y - 0.36} width={0.72} height={0.72} transform={`rotate(45 ${x} ${y})`} />
              <title>{castSays(l)}</title></g>;
          })}
          {dots(ourPaths, 'us', (i) => (who === 'plan' ? run?.names[i].slice(0, 2) ?? String(i + 1) : name(now.ours[i].player).slice(0, 2)))}
          {dots(now.theirs.map((r) => r.path), 'foe', (i) => (now.theirs[i].player === op?.player ? 'OP' : name(now.theirs[i].player).slice(0, 2)))}
          {past.filter((l) => l.foe === null && t - l.t < 2.5).map((l, i) => {
            const [x, y] = xy(l.cell);
            return <circle key={i} cx={x} cy={y} r={1.5} className="meet" />;
          })}
          {rare1 && t >= rare1.t && t - rare1.t < 5 && <text x={Math.min(g.cols - 3, Math.max(3, xy(rare1.cell)[0]))}
            y={Math.max(2, xy(rare1.cell)[1] - 1.6)}
            className="boo-word">Boo!</text>}
        </svg>}
        <div className="clock">
          <button type="button" className="go" onClick={start}>{playing ? 'Pause' : t > 0 && t < LENGTH
            ? 'Go on'
            : 'Play'}</button>
          <input type="range"
            min={0}
            max={LENGTH}
            step={0.5}
            value={t}
            aria-label="Seconds into the round"
            onChange={(e) => {
              setPlaying(false);
              setT(Number(e.target.value));
            }} />
          <output>{Math.floor(t)} s</output>
        </div>
        {wiped && <p className="wiped" role="status">{wiped.out === 'foe' ? data.teams[match.team] : 'Cloud9 GC'}: all
          out!</p>}
        {run && t >= LENGTH && <div className="result" role="status"><h3>Result of call {run.call + 1}</h3>
          <ul>{outNames.length > 0 && <li>You marked {outNames.length === 5 ? 'all five of us' : outNames.join(', ')} as out.</li>}{(outNames.length === 5 ? [] : run.hold ? resultOfHold(g, floor, run, left, name) : resultOf(g, run, left, name, { ...acted, cue, casts: ours ? madeCasts : undefined, plain: someOut ? undefined : bare, fell })).map((x) => <li key={x}>{x}</li>)}</ul>
          <p><b>Next time:</b> {outNames.length === 5 ? 'Nobody of us is left, so there is nothing to compare. Press New round.' : nextStep(g, floor, run, left, { casts: ours ? madeCasts : [], switchAt: acted?.switchAt, goAt: acted?.goAt }, name, helper)}</p></div>}
        <h3 className="part">What happened</h3>
        <ol className="log" ref={list} tabIndex={0} aria-label="Calls and meetings so far">{lines.map((l, i) =>
          <li key={i} className={l.boo ? 'boo' : l.foe === null ? 'met' : l.foe ? 'foe' : 'us'}>
            <b>{Math.floor(l.t)} s</b> {l.text}{l.boo && ' (rare play)'}</li>)}</ol>
        <p className="small">Pink: {data.teams[match.team]}. Blue: Cloud9 GC. {view === '3d'
          ? 'Effects and small marks show where a player stood when using an ability. They do not show where it landed or how far it reached. Point at a mark, or tap it, to see what it was.'
          : 'Diamonds show where a player stood when using an ability.'}{run && ' Ours show the place they cover.'} Walls are approximate, so real routes can take
          longer. {t >= FRESH && <b>After about {FRESH} seconds, a bot walks more like any player of its agent.</b>}</p>
        {view === '3d' && <p className="small">Players: {TYPES.map((x) => `${CREW[x]} is ${x === 'Initiator'
          ? 'an'
          : 'a'} ${x}`).join(', ')}.{who === 'plan' && !run
          && ' Your five have no agent yet, so they are plain blue friends.'} Abilities: smoke puffs block the view, a
          star burst blinds, blocks rise for a wall, a dome drops for a trap, rings look for people, flames do damage,
          and beads are anything else. The name shows for a moment beside each effect.</p>}
      </div>

      <div className="side">
        {run && <div className="ourcalls">
          <h3>About this round</h3>
          {run.hold && <p className="small">Each of us walks to the site in their job and stays there. {!!run.hold.unsure?.length && <><b>Check the job of {run.hold.unsure.join(' and ')}:</b> it names no site on defence, so they stand at {run.hold.sites[run.names.indexOf(run.hold.unsure[0])]} here. </>}{run.hold.foe && !run.hold.ability && (cue === null ? <b>In this round {run.hold.foe} is not there. Press New round for one that fits. </b> : `The round is one in which ${run.hold.foe} is at ${placeName(run.hold.place)}. `)}{run.hold.ability && `The round is one in which ${name(run.hold.foe)}'s ${nice(run.hold.ability)} comes. `}We look for a round in which three of them come to one site, so you can practise the move. Three of them within about 24 m of a site is the sign to move.</p>}
          {run && !!acted?.casts.length && <div className="actions"><button type="button" aria-pressed={ours} className={ours ? 'main' : ''}
            onClick={() => { setOurs(!ours); setT(clock.current = 0); setPlaying(true); toMap(); }}>{ours ? 'Our abilities: on' : 'Our abilities: off'}</button></div>}
          {run && need && (theirs.find((b) => b.player === need.player)?.agent !== need.agent
            ? <p className="small"><b>This round does not fit the call:</b> it is about {name(need.player)}'s {need.ability === 'operator' ? 'Operator' : nice(need.ability)}, and {name(need.player)} is not on {nice(need.agent)} here.</p>
            : swap && <p className="small"><b>{name(need.player)} plays {nice(need.agent)} here</b>, because the call is about {need.ability === 'operator' ? 'the Operator' : nice(need.ability)}. Without a call, this bot plays {nice(usualAgent!)}: check their agents before the match.</p>)}
          {run?.peek && <p className="small">{run.peek.who.map((i) => run.names[i]).join(' and ')} look at {run.peek.at} first and the others wait. {cue === null ? <b>In this round it is not there. Press New round for one that fits.</b> : `The round is one in which ${run.peek.ability ? `${name(run.peek.foe)}'s ${nice(run.peek.ability)}` : run.peek.foe} is there.`} It is shorter than a real one: in the match you have until the time in the call.</p>}
          {run && !run.hold && need && need.ability !== 'operator' && !run.peek && !run.look && <p className="small"><b>Not played here:</b> waiting for {name(need.player)}'s {nice(need.ability)}, or shooting it. All of ours go at once, so practise that part in a custom game.</p>}
          {run && !run.hold && <p className="small">{leftOut.length > 0 && <><b>In the jobs, but not played here:</b> {leftOut.join(', ')}. </>}All of ours walk together, so this does not show who goes first and who goes last.</p>}
          {run && !run.hold && unplayed(orders?.calls[run.call]?.detail ?? '', run).length > 0 && <p className="small"><b>In the call, but not played here:</b> {unplayed(orders?.calls[run.call]?.detail ?? '', run).join(', ')}. Practise that part in a custom game.</p>}
          {run?.look && acted?.switchAt != null && nearSite(g, now.theirs, run.look.site, acted.switchAt) < FULL ? <p className="small"><b>This round does not fit the call:</b> {run.look.site} is not full when we look. Press New round for one that fits.</p> : run?.look && <p className="small">We stand at {run.look.at} first and look. The round is one in which {run.look.site} is full: {FULL} or more of them near it.</p>}
          {run && !!acted?.casts.length && <p className="small">Our smoke and flash reach as far as we set them: about {SMOKE_REACH * 4} m and {FLASH_REACH * 4} m. A flash blinds for {BLIND} seconds.</p>}
        </div>}
        {armed.length > 0 && <div className="ourcalls" role="group" aria-label="Their Operator">
          <h3>What if they have the Operator?</h3>
          <div className="actions">{armed.map(({ x }) => <button key={x.player} type="button" aria-pressed={sniper === x.player} className={sniper === x.player ? 'main' : ''}
            onClick={() => { setSniper(sniper === x.player ? '' : x.player); setMany(null); if (run) setFind(true); setT(clock.current = 0); setPlaying(!!run); if (run) toMap(); }}>{name(x.player)}: {sniper === x.player ? 'on' : 'off'}</button>)}</div>
          {armed.map(({ x, seen }) => <p key={x.player} className="small">{name(x.player)} held it in {x.n} of {x.rounds} rounds here{lastNote(x)}. {seen
            ? `Seen most at ${placeName(seen.place)}: ${seen.at} of ${seen.n} rounds with it (${seen.when}).` : 'No place stands out, so they walk as usual.'}</p>)}
          {held && <p className="small"><b>A "what if" to be ready for, not a forecast.</b> Here {name(held.x.player)} {held.seen && `waits at ${placeName(held.seen.place)} all round and `}sees up to about {SCOPE * 4} m
            over open ground, but not through a smoke. Both are our settings, and walls are approximate.</p>}
        </div>}
        <div className="actions round-actions">
          <button type="button" className="main" onClick={again}>New round</button>
          <button type="button" onClick={() => (run?.hold ? setHolds100(tryHoldMany(foes, run, home)) : run ? setCalls100(tryCallMany(foes, run, home)) : setMany(tryMany(setup)))}>Try {MANY} rounds{run && ` of call ${run.call + 1}`}</button>
          <button type="button" onClick={() => onPractise(card())}>Put this round in the match plan</button>
        </div>
        {run && someOut && <p className="small">Try {MANY} rounds plays all five of us, also the ones you marked as out.</p>}
        {run && calls100 && <div className="many" role="status">
          <h3>Call {run.call + 1} in {calls100.rounds} rounds</h3>
          {run.look && calls100.rounds > 0 && calls100.rounds < MANY && <p><b>The moment for this call is rare against them:</b> {run.look.site} was full when we looked in only {calls100.rounds} of {calls100.tried} rounds. Expect to play the first call most of the time.</p>}
          {calls100.early > 0 && <p><b>In {calls100.early} rounds their Operator saw one of us before we could switch.</b> Look from another place first, or smoke that view.</p>}
          {!calls100.rounds ? <p>None of {calls100.tried} rounds fits this call{calls100.early > 0 ? '.' : '. Choose other matches or agents.'}</p> : <>
            <p className="headline"><b>We reached {run.site} without meeting anybody on the way in {calls100.rounds - calls100.met} of {calls100.rounds} rounds{calls100.casts > 0 && `, and in ${calls100.rounds - calls100.metBare} of ${calls100.rounds} without our abilities`}.</b></p>
            {held && <><p><b>{name(held.x.player)}'s Operator sees one of us from far:</b></p>
              <div className="bars">{([[calls100.casts ? 'With our abilities' : 'As the call is now', calls100.seen], ...(calls100.casts ? [['Without them', calls100.seenBare]] : [])] as [string, number][]).map(([l, n]) =>
                <div key={l}><span style={{ width: `${(100 * n) / calls100.rounds}%` }} /><i>{l}: {n} of {calls100.rounds} rounds</i></div>)}</div>
              {calls100.seen === calls100.seenBare && calls100.seen > 0 && <p>Nothing of ours blocks that view yet. The match plan offers a smoke when one of us has it.</p>}</>}
            {calls100.casts > 0 && <p>What our abilities did to the first enemy on the way: met later in {calls100.later}, blind in {calls100.blind}, no difference in {calls100.same}{calls100.quiet > 0 && ` (in ${calls100.quiet} of these we met nobody at all)`}.</p>}
            <p>We met somebody on the way in {calls100.met} of {calls100.rounds}.{most && ` Most first meetings: near ${most.place}, ${most.n} times, usually after about ${Math.round(most.t)} seconds.`}</p>
            {most && <p><b>Next time:</b> {[run.look?.site, run.look?.at, run.peek?.at].includes(most.place) ? `that is where we only look. Look from further away, and go as soon as you know.` : mostHelp ? `${mostHelp.name} uses ${mostHelp.ability} at ${most.place} just before ${Math.round(most.t)} seconds.` : `look at ${most.place} together before ${Math.round(most.t)} seconds.`} Then play the call again and compare.</p>}</>}
          <p className="small">{run.look ? `Only rounds in which ${run.look.site} is full when we look` : run.peek ? `Only rounds in which ${run.peek.ability ? nice(run.peek.ability) : run.peek.foe} is at ${run.peek.at}` : 'Rounds one after another'}: {calls100.rounds} of {calls100.tried} tried. Bots do not shoot, so this says who sees whom, not who wins.</p>
        </div>}
        {run?.hold && holds100 && <div className="many" role="status">
          <h3>Call {run.call + 1} in {holds100.rounds} rounds</h3>
          {!holds100.rounds ? <p>None of {holds100.tried} rounds fits this call. Choose other matches or agents.</p> : <>
            <p><b>Where three of them were first:</b></p>
            <div className="bars">{holds100.sites.map((x) => <div key={x.site}><span style={{ width: `${(100 * x.n) / holds100.rounds}%` }} /><i>{x.site}: {x.n} of {holds100.rounds} rounds, usually after {Math.round(x.t)} seconds</i></div>)}</div>
            {holds100.none > 0 && <p>Never three near one site within 40 seconds: {holds100.none}.</p>}
            {holds100.sites.map((x) => <p key={x.site}>{x.site}: {x.help}.</p>)}
            <p><b>Next time:</b> {holds100.none * 2 > holds100.rounds ? 'stay on your sites until you see three. In most of these rounds they did not come together within 40 seconds.' : ''} {holds100.sites[0] && `Practise the move to ${holds100.sites[0].site} first: say "three" as soon as you see it, and go together.`}</p></>}
          <p className="small">{run.hold.ability && `Only rounds in which ${name(run.hold.foe)}'s ${nice(run.hold.ability)} came: ${holds100.rounds} of ${holds100.tried} tried. `}Bots repeat past matches. This is not a forecast.</p>
        </div>}
        <fieldset className="outs">
          <legend>Who is out?</legend>
          <p className="small">The bots do not fight. Stop the round and tap a player who loses a fight. They stop
            there, and all five out ends it.</p>
          {([
            ['foe', data.teams[match.team], now.theirs.map((r) => name(r.player))],
            ['us', 'Cloud9 GC', ourPaths.map((_, i) => (who === 'plan' ? run?.names[i] ?? `Player ${i + 1}` : name(now.ours[i].player)))]
          ] as const).map(([team, title, names]) => <div key={team}
            className={`tokens ${team}`}
            role="group"
            aria-label={`${title}: who is out`}>{names.map((n, i) => <button key={i}
            type="button"
            className="wide"
            aria-pressed={gone(`${team}${i}`)}
            onClick={() => {
              setPlaying(false);
              toggle(`${team}${i}`);
            }}>{n}</button>)}</div>)}
          {Object.keys(outs).length > 0 && <button type="button" className="link" onClick={() => setOuts({})}>Everyone
            back in</button>}
        </fieldset>
        <div className="filters">
          <label>Speed<select value={fast} onChange={(e) => { speedSet.current = true; setFast(Number(e.target.value)); }}>
            <option value={1}>Real time</option>
            <option value={3}>3 times</option>
            <option value={6}>6 times</option>
          </select></label>
          <label>Boo's surprise<select value={surprise && rare.length ? 'yes' : 'no'}
            disabled={!rare.length}
            onChange={(e) => {
              setSurprise(e.target.value === 'yes');
              setT(0);
            }}>
            <option value="yes">One rare play</option>
            <option value="no">{rare.length ? 'Off' : 'None found here'}</option>
          </select></label>
          <label>They lean to<select value={focus ?? ''}
            onChange={(e) => setFocus(e.target.value === '' ? undefined : Number(e.target.value))}>
            <option value="">As in the data</option>
            {sites.map((s) => <option key={s} value={s}>{placeName(s)}</option>)}</select></label>
          <label>Whole team plays<select value={team} onChange={(e) => {
            const style = e.target.value as Style;
            setPicks((o) => ({
              ...o, ...Object.fromEntries(theirs.map((b) => [
                b.player,
                { ...o[b.player], style }
              ]))
            }));
          }}>{team === 'mixed' && <option value="mixed">Mixed</option>}{([
            'normal',
            'aggressive',
            'careful'
          ] as const).map((k) => <option key={k} value={k}>{STYLES[k]}</option>)}{(team === 'support' || team
            === 'lurker') && <option value={team}>{STYLES[team]}</option>}</select></label>
          <label>Round number<input type="number"
            inputMode="numeric"
            min={1}
            max={999999}
            value={seed}
            onChange={(e) => {
              const n = Math.round(Number(e.target.value));
              if (n >= 1 && n <= 999999) {
                setSeed(n);
                setT(0);
                setPlaying(false);
              }
            }} /></label>
        </div>
        <p className="small">The same round number with the same choices always gives the same round, so everyone can
          practise it again.{(focus !== undefined || team !== 'normal' || held) && <b> You changed how they play, so this is a
            "what if", not their data.</b>}</p>

        <div className="modes">
          <button type="button" aria-pressed={voice} disabled={!canSpeak()} onClick={talk}>{canSpeak() ? `Voice: ${voice
            ? 'on'
            : 'off'}` : 'No voice in this browser'}</button>
        </div>
        <Players name={data.teams[match.team]}
          data={data}
          team={theirData}
          bots={theirs}
          picks={picks}
          typical={got.typical[side]}
          league={got.leagues[side]}
          onChange={change}
          onReset={() => setPicks({})} />

        <h3>Cloud9 GC</h3>
        <div className="modes" role="group" aria-label="Who plays Cloud9 GC">
          <button type="button" aria-pressed={who === 'plan'} onClick={() => setWho('plan')}>Draw a plan</button>
          <button type="button"
            aria-pressed={who === 'bots'}
            disabled={!ourBots.length}
            onClick={() => { drawn((p) => p); setWho('bots'); }}>Our real players
          </button>
        </div>
        {who === 'plan' ? <>
          <p>Choose a player, then click the map to send them there, up to four stops.{view === '3d'
            && ' To draw with the keyboard, use the 2D map.'}</p>
          <div className="tokens" role="group" aria-label="Player to move">{plan.map((_, i) => <button key={i}
            type="button"
            aria-pressed={token === i}
            onClick={() => {
              setToken(i);
              setT(0);
              setPlaying(false);
            }}>{i + 1}</button>)}
            <button type="button" className="wide" onClick={() => {
              setT(0);
              drawn((p) => p.map((s, i) => (i === token ? [] : s)));
            }}>Clear {token + 1}</button>
          </div>
          <div className="tokens" role="group" aria-label="Ready plans">{sites.map((s, i) => <button key={s}
            type="button"
            className="wide"
            onClick={() => {
              setT(0);
              drawn(all(i));
            }}>All {placeName(s)[0]}</button>)}
            <button type="button" className="wide" onClick={() => {
              setT(0);
              drawn(spread());
            }}>Spread
            </button>
          </div>
        </> : <>
          <p>{ourBots.map((b) => `${name(b.player)} (${nice(b.agent)})`).join(', ')}{ourBots.some((b) => b.typical)
            ? '.'
            : `, from their own ${sideName(ourSide)} rounds.`}</p>
          <Players name="Cloud9 GC"
            data={data}
            team={ourData}
            bots={ourBots}
            picks={picks}
            typical={got.typical[ourSide]}
            league={got.leagues[ourSide]}
            onChange={change}
            onReset={() => setPicks({})} />
        </>}

        {!standIn && <Ask active={active}
          spec={spec}
          own={[...theirM.on, ...(who === 'bots' ? ourM.on : [])].some((m) => m.id.startsWith('own|'))} />}
        {many && <div className="many" role="status" ref={manyBox}>
          <h3>In {MANY} bot rounds</h3>
          <SoWhat {...botsAnswer(many, sites.map((s) => placeName(s)), placeName, side, theirs.length, (site) => {
            const t = alsoThere(data, null, match.team, match.map, site);
            return t && `From the match plan: ${t[0].toLowerCase()}${t.slice(1)}`;
          })} />
          <p>{many.rounds
            ? `Someone would meet a bot in ${many.rounds} rounds, usually about ${Math.round(many.first)} s in, most often near ${placeName(
              many.where[0])}.`
            : 'Nobody would meet a bot in the first 40 seconds.'}</p>
          <div className="bars">{many.at.map((v, i) => <div key={i}><span style={{
            width: `${(100 * v) / 5}%`
          }} /><i>{placeName(sites[i])[0]} side: {count(v)} of {theirs.length} bots at 20 s</i></div>)}</div>
          {many.met.length > 0 && <p>Met most: {many.met.slice(0, 3).map(([n, v]) => `${n} in ${v}`).join(', ')}.</p>}
          <p className="small">This repeats past matches. It is not a forecast of the next one.</p>
        </div>}

        <h3>What the bots learn from</h3>
        {!standIn && <Matches name={data.teams[match.team]} m={theirM} />}
        {who === 'bots' && <Matches name="Cloud9 GC" m={ourM} />}
        <p className="small">{theirs.map((b) => `${name(b.player)}, ${nice(b.agent)}: ${b.typical
          ? `not their own rounds, but ${b.rounds.toLocaleString('en')} by everyone`
          : `${b.rounds} rounds`}`).join('. ')}. {thin.length > 0 && <b>Fewer than {FEW} rounds means a bot is mostly like
          any player of that agent.</b>} To protect the match data, a match only shows what a player did in at least {HIDE}{' '}
          rounds, so one match alone says little. Bots do not react to your players or to each other.</p>
      </div>
    </div>
  );
}
