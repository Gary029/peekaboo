// Start of the app: loads the results, the choice of opponent and map, and the screens.
import { useModel } from './understand.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BooView, type GearCheck, type MatchUp, type Spot } from './Boo';
import { findHabits, firstMatchUp, type Card } from './cards.ts';
import { BotsView } from './Practice';
import { CLOUD9_GC, type MapData, type UsualCheck, type UsualData, type WatchData } from './data.ts';
import { has3D, type View } from './Map3D';
import { LiveView, type LiveCheck, type LiveMode, type ModelCheck, type Role } from './Live';
import type { Orders } from './player-side.ts';
import type { SiteModel } from './site-model.ts';
import { MyPageView } from './MyPage';
import { MapView } from './MapView';
import { Mascot, type Kind } from './Mascot';
import { PeView } from './Pe';
import { firstOf, spendingAnswer } from './so-what.ts';
import { PlanView, type Check } from './Plan';
import type { SpendingData } from '../pipeline/spending.ts';
import { SpikeView } from './Spike';
import { PistolView } from './Pistol';
import type { PistolCheck } from './pistol-logic.ts';
import type { PistolData } from '../pipeline/pistol.ts';
import type { LiveData } from '../pipeline/live.ts';
import type { PlayerFile } from './player-logic.ts';
import type { StyleCheck, StyleFile } from './style-labels.ts';
import { withOwn } from './own-counts.ts';
import { ownLast } from './own-last.ts';
import { readRounds, type Note } from './own-rounds.ts';
import { AddMatches } from './AddMatches';
import type { SpikeData } from '../pipeline/spike-types.ts';
import type { WaysFile } from '../pipeline/ways-types.ts';
import type { SurprisesData } from '../pipeline/surprise-types.ts';
import type { AnswersCheck, AnswersData } from './answers.ts';
import type { LookBackFile } from './look-back-logic.ts';
import './style.css';

const get = (name: string) => fetch(`${import.meta.env.BASE_URL}results/${name}.json`).then((r) => (r.ok
  ? r.json()
  : Promise.reject(new Error(`${r.status}`))));
const STORE = 'peekaboo.rounds';
const SCREENS = ['pe', 'plan', 'boo', 'live', 'pistol', 'spike', 'bots', 'map', 'me', 'add'] as const;
/** Useful, but not part of the way from a habit to a practised answer. */
const MORE: string[] = ['pistol', 'spike', 'bots', 'add'];
/** Maps in the data that were out of the pool on 25 December 2026 (patch 13.08 and later). Change this with each new act. */
const OUT = new Set(['split', 'pearl']);
type Screen = (typeof SCREENS)[number];
const SCOUTS: { kind: Kind; name: string; verb: string; text: string; to: Screen }[] = [
  { kind: 'pe', name: 'Pe', verb: 'Know it', text: 'What they usually do', to: 'pe' },
  { kind: 'eka', name: 'Eka', verb: 'Practise it', text: 'Match and practice plan', to: 'plan' },
  { kind: 'boo', name: 'Boo', verb: 'Spot it', text: 'Plays nobody expected', to: 'boo' },
];
const asked = (): Screen => {
  const h = location.hash.slice(1) as Screen;
  return SCREENS.includes(h) ? h : new URLSearchParams(location.search).has('plan') ? 'plan' : 'pe';
};

/** Everything about one match-up. All screens stay loaded, so nothing typed is lost when you switch. */
function Game({
  data: published,
  watch,
  usual,
  spending,
  surprises,
  gearCheck,
  check,
  usualCheck,
  answers,
  answersCheck,
  lookBack: publishedLook,
  ways,
  spike,
  standing,
  styles,
  stylesCheck,
  pistol,
  pistolCheck,
  live,
  liveCheck,
  model,
  modelCheck
}: {
  standing: PlayerFile | null;
  model: SiteModel | null;
  modelCheck: ModelCheck | null;
  live: LiveData;
  liveCheck: LiveCheck | null;
  pistol: PistolData | null;
  pistolCheck: PistolCheck | null;
  styles: StyleFile | null;
  stylesCheck: StyleCheck | null;
  spike: SpikeData | null;
  data: MapData;
  watch: WatchData;
  usual: UsualData;
  spending: SpendingData;
  surprises: SurprisesData;
  gearCheck: GearCheck | null;
  check: Check | null;
  usualCheck: UsualCheck | null;
  answers: AnswersData | null;
  answersCheck: AnswersCheck | null;
  lookBack: LookBackFile | null;
  ways: WaysFile | null
}) {
  const [text, setText] = useState(() => {
    try {
      return localStorage.getItem(STORE) ?? '';
    } catch { return ''; }
  }), [counted, setCounted] = useState(true);
  // A coach's own rounds stay in this browser and are added to the published counts here, for every screen at once.
  const mine = useMemo(() => {
    try {
      const notes: Note[] = [], own = text ? readRounds(text, published, notes) : [];
      return {
        own,
        notes,
        all: withOwn(published, own),
        rounds: own.reduce((n, t) => n + t.matches.reduce((m, x) => m + x.rounds, 0), 0),
        error: ''
      };
    } catch (e) {
      return {
        own: [],
        notes: [],
        all: published,
        rounds: 0,
        error: e instanceof Error ? e.message : 'They could not be read.'
      };
    }
  }, [text, published]);
  // Another tab of this app may add a file too. Both tabs then have both files.
  useEffect(() => {
    const other = (e: StorageEvent) => { if (e.key === STORE) setText(e.newValue ?? ''); };
    addEventListener('storage', other);
    return () => removeEventListener('storage', other);
  }, []);
  const keep = (t: string) => {
    setText(t);
    setCounted(true);
    try {
      if (t) localStorage.setItem(STORE, t); else localStorage.removeItem(STORE);
      return true;
    } catch { return false; }
  };
  const data = counted && mine.rounds ? mine.all : published, own = counted ? mine.own : [];
  // The coach's own match can be newer than the last one in the published file.
  const lookBack = useMemo(() => (publishedLook && own.length ? { ...publishedLook, last: ownLast(published, own, publishedLook.last) } : publishedLook), [publishedLook, published, counted, mine]);
  const [chosen, setChosen] = useState<MatchUp>(() => {
    const { team, map } = firstMatchUp(published);
    try {
      const [t, m] = (localStorage.getItem('peekaboo.match') ?? '').split('|');
      if (t && m) return { team: t, map: m };
    } catch { /* only this visit */ }
    return { team, map };
  }), setMatch = (m: MatchUp) => {
    setChosen(m);
    try { localStorage.setItem('peekaboo.match', `${m.team}|${m.map}`); } catch { /* only this visit */ }
  };
  const match = useMemo(() => {
    if (data.teams[chosen.team] && data.maps[chosen.map]) return chosen;
    const { team, map } = firstMatchUp(data);
    return { team, map };
  }, [chosen, data]);
  const [screen, setScreen] = useState<Screen>(asked), tabNames: Record<Screen, string> = { pe: 'Know it', plan: 'Match plan', boo: 'Surprises', live: 'Talk to Boo', pistol: 'Pistol rounds', spike: 'Where they plant', bots: 'Practice round', map: 'The map', me: 'My page', add: 'Add matches' };
  // The tab says which screen is open.
  useEffect(() => { document.title = `${tabNames[screen]} · Peekaboo`; }, [screen]);
  // A call that the plan sends to the practice round.
  const [practise, setPractise] = useState<number | null>(null);
  const [mode, setMode] = useState<LiveMode>('live'), [orders, setOrders] = useState<Orders | null>(
    null), [cheer, setCheer] = useState({
    boo: 0,
    pe: 0,
    eka: 0
  }), [boo, setBoo] = useState(0), [eka, setEka] = useState(0);
  const [focus, setFocus] = useState<{ habit: Spot | null; count: number }>({
    habit: null,
    count: 0
  }), [add, setAdd] = useState<{ card: Card; count: number } | null>(null), stage = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(() => {
    try {
      return localStorage.getItem('peekaboo.view') === '3d' && has3D()
        ? '3d'
        : '2d';
    } catch { return '2d'; }
  });
  const kept = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } },
    hold = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* only this visit */ } };
  const [me, setMeOnly] = useState(() => kept('peekaboo.me')), [role, setRoleOnly] = useState<Role>(() => (kept(
    'peekaboo.role') === 'player' ? 'player' : 'copy'));
  const setMe = (p: string) => {
    setMeOnly(p);
    hold('peekaboo.me', p);
  }, setRole = (r: Role) => {
    setRoleOnly(r);
    hold('peekaboo.role', r);
  };
  const look = (v: View) => {
    setView(v);
    try { localStorage.setItem('peekaboo.view', v); } catch { /* only this visit */ }
  };
  // The big mascots are the welcome. Once somebody has chosen a screen, they make room for it.
  const [chose, setChose] = useState(() => location.hash.length > 1);
  const go = (to: Screen) => {
    setScreen(to);
    setChose(true);
    // A new screen is a new step, so the browser's back button returns to the last one.
    if (to !== screen) history.pushState(null, '', `${location.pathname}${location.search}#${to}`);
    const kind = SCOUTS.find((s) => s.to === to)?.kind;
    if (kind) setCheer((c) => ({ ...c, [kind]: c[kind] + 1 }));
  };
  // A button inside a screen can lead to another one, so bring the top of that screen into view.
  const jump = (to: Screen) => {
    go(to);
    requestAnimationFrame(() => {
      if ((stage.current?.getBoundingClientRect().top ?? 0) < 0) stage.current?.scrollIntoView();
      // The button that was pressed is gone, so the keyboard and a screen reader go on at the new title.
      const title = [...stage.current?.querySelectorAll('h2') ?? []].find((x) => x.offsetParent);
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      }
    });
  };
  const show = (habit: Spot) => {
    setFocus((f) => ({ habit, count: f.count + 1 }));
    jump('map');
  };
  // A new match-up also moves the map, so both always show the same team.
  const choose = (m: MatchUp) => {
    setMatch(m);
    setFocus((f) => ({ habit: null, count: f.count + 1 }));
  };
  const openMap = () => {
    setFocus((f) => ({ habit: null, count: f.count + 1 }));
    go('map');
  };
  const put = (card: Card) => {
    setAdd((a) => ({ card, count: (a?.count ?? 0) + 1 }));
    jump('plan');
  };
  useEffect(() => {
    const on = () => setScreen(asked());
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  // Pe calls out the opponent's clearest habit, more often when it comes back more often.
  const loud = useMemo(() => {
    const { h, p } = firstOf(findHabits(data, match.team, match.map), usual[`${match.team}|${match.map}`]?.people ?? [], lookBack?.last);
    return h && (!p || h.gap >= p.gap) ? { share: h.n / h.rounds, says: data.maps[match.map].places[h.place].name } : p
      ? { share: p.n / p.rounds, says: p.kind === 'stand' ? p.what : data.players[p.player] ?? '' }
      : null;
  }, [data, usual, match, lookBack]);
  const value = { boo, pe: loud ? Math.round(100 * loud.share) : 20, eka };
  const played = (m: string) => data.rounds[`${match.team}|${m}|attack`]?.[0] || data.rounds[`${match.team}|${m}|defend`]?.[0];
  const teams = Object.entries(data.teams).filter(([id]) => id !== CLOUD9_GC).sort((a, b) => a[1].localeCompare(b[1])),
    maps = Object.entries(data.maps).filter(([m]) => !m.includes('-before-'));
  // Opponents with something clear on this map come first, so a first look does not start with an empty page.
  const clear = useMemo(() => new Set(teams.flatMap(([id]) => maps.filter(([m]) => findHabits(data, id, m).length
    + (usual[`${id}|${m}`]?.people.length ?? 0)).map(([m]) => `${id}|${m}`))), [data, usual]);
  const strong = teams.filter(([id]) => clear.has(`${id}|${match.map}`)), weak = teams.filter(([id]) => !clear.has(`${id}|${match.map}`)),
    names = (l: typeof teams) => l.map(([id, n]) => <option key={id} value={id}>{n}</option>);
  return <>
    <p className={`purpose${chose ? ' chosen' : ''}`}>Know what your next opponent usually does, practise the answer, and hear it when it matters.</p>
    <div className="versus" role="group" aria-label="Match-up">
      <b>Cloud9 GC</b><i>vs</i>
      <label><span>Opponent</span><select value={match.team}
        onChange={(e) => choose({ ...match, team: e.target.value })}>{strong.length > 0 && <optgroup label={`Clear habits on ${data.maps[match.map].name}`}>{names(strong)}</optgroup>}
        {weak.length > 0 && <optgroup label="No clear habit here yet">{names(weak)}</optgroup>}</select></label>
      <label><span>Map</span><select value={match.map}
        onChange={(e) => choose({ ...match, map: e.target.value })}>{maps.map(([m, v]) => <option key={m}
        value={m}>{v.name}{!played(m) ? ' (no rounds yet)' : clear.has(`${match.team}|${m}`) ? '' : ' (no clear habit)'}</option>)}</select></label>
    </div>
    {OUT.has(match.map) && <p className="small pool">{data.maps[match.map].name} was not in the competitive map pool in
      December 2026. Its habits are still useful if it comes back.</p>}
    {mine.rounds > 0 && <label className="mine"><input type="checkbox"
      checked={counted}
      onChange={(e) => setCounted(e.target.checked)} /> Count my own {mine.rounds} rounds in habits, calls, the map and
      the bots. The other screens use the match files only.</label>}
    {mine.error && <p className="small pool" role="alert">Your saved rounds are not counted. {mine.error} Load the file
      again under "Add your matches".</p>}
    <nav className={`roster${chose ? ' small' : ''}`} aria-label="Choose a scout">
      {SCOUTS.map((s) => (
        <button key={s.kind}
          type="button"
          className={s.kind}
          aria-current={screen === s.to ? 'page' : undefined}
          onClick={() => go(s.to)}>
          <span className="big" aria-hidden="true">{s.name}</span>
          <Mascot kind={s.kind}
            value={value[s.kind]}
            cheer={cheer[s.kind]}
            says={s.kind === 'pe' && loud ? `${loud.says}!` : undefined} />
          <span className="who"><b><span>{s.name}: </span>{s.verb}</b><span>{s.text}</span></span>
        </button>
      ))}
    </nav>
    <div className="extra">
      <button type="button"
        className="tomap"
        aria-current={screen === 'me' ? 'page' : undefined}
        onClick={() => go('me')}>My page
      </button>
      <button type="button"
        className="tomap"
        aria-current={screen === 'live' ? 'page' : undefined}
        onClick={() => go('live')}>Talk to Boo
      </button>
      <button type="button"
        className="tomap"
        aria-current={screen === 'map' ? 'page' : undefined}
        onClick={openMap}>Open the map
      </button>
      <details className="tools" open={MORE.includes(screen) || undefined}><summary className="tomap">More tools</summary>
        <div>
      {pistol && <button type="button"
        className="tomap"
        aria-current={screen === 'pistol' ? 'page' : undefined}
        onClick={() => go('pistol')}>Pistol rounds</button>}
      {spike && <button type="button"
        className="tomap"
        aria-current={screen === 'spike' ? 'page' : undefined}
        onClick={() => go('spike')}>When the spike goes down</button>}
      <button type="button"
        className="tomap"
        aria-current={screen === 'bots' ? 'page' : undefined}
        onClick={() => go('bots')}>Play a practice round
      </button>
      <button type="button"
        className="tomap"
        aria-current={screen === 'add' ? 'page' : undefined}
        onClick={() => go('add')}>Add your matches
      </button>
        </div></details>
    </div>
    <div className="stage" ref={stage}>
      <div hidden={screen !== 'me'}><MyPageView data={data}
        usual={usual}
        orders={orders}
        standing={standing}
        live={live}
        spike={spike}
        me={me}
        onMe={setMe}
        onShow={show}
        onTrain={() => {
          setRole('player');
          setMode('training');
          jump('live');
        }} /></div>
      <div hidden={screen !== 'boo'}><BooView data={data}
        watch={watch}
        surprises={surprises}
        gearCheck={gearCheck}
        match={match}
        onShow={show}
        onPractise={put}
        onScore={setBoo} /></div>
      <div hidden={screen !== 'pe'}><PeView onMe={() => jump('me')}
        orders={orders}
        onTrain={() => {
          setMode('training');
          jump('live');
        }}
        onPlan={() => jump('plan')}
        live={live}
        standing={standing}
        styles={styles}
        stylesCheck={stylesCheck}
        data={data}
        watch={watch}
        usual={usual}
        check={usualCheck}
        habitCheck={check}
        spending={spending}
        lookBack={lookBack}
        match={match}
        onShow={show}
        onCard={put} /></div>
      <div hidden={screen !== 'plan'}><PlanView onOrders={setOrders}
        onPractiseCall={(i) => { setPractise(i); jump('bots'); }}
        onPages={() => jump('me')}
        standing={standing}
        spike={spike}
        money={spendingAnswer(spending, match.team, match.map, data.teams[match.team])}
        live={live}
        out={OUT}
        onTrain={() => {
          setMode('training');
          jump('live');
        }}
        pistol={pistol}
        data={data}
        watch={watch}
        usual={usual}
        surprises={surprises}
        check={check}
        answers={answers}
        answersCheck={answersCheck}
        lookBack={lookBack}
        ways={ways}
        match={match}
        onMatch={choose}
        add={add}
        onPacked={setEka}
        onShow={show} /></div>
      <div hidden={screen !== 'live'}><LiveView me={me}
        onMe={setMe}
        role={role}
        onRole={setRole}
        orders={orders}
        data={data}
        live={live}
        usual={usual}
        spike={spike}
        check={liveCheck}
        model={model}
        modelCheck={modelCheck}
        match={match}
        active={screen === 'live'}
        mode={mode}
        onMode={setMode} /></div>
      {pistol && <div hidden={screen !== 'pistol'}><PistolView data={data}
        pistol={pistol}
        check={pistolCheck}
        match={match}
        onCard={put} /></div>}
      {spike && <div hidden={screen !== 'spike'}><SpikeView data={data}
        spike={spike}
        match={match}
        active={screen === 'spike'}
        view={view}
        onView={look}
        onCard={put} /></div>}
      <div hidden={screen !== 'bots'}><BotsView me={data.players[me]}
        start={practise}
        onStarted={() => setPractise(null)}
        orders={orders}
        people={usual[`${match.team}|${match.map}`]?.people}
        published={published}
        own={own}
        onAdd={() => jump('add')}
        data={data}
        watch={watch}
        match={match}
        active={screen === 'bots'}
        view={view}
        onView={look}
        onPractise={put}
        onBoo={() => setCheer((c) => ({ ...c, boo: c.boo + 1 }))} /></div>
      <div hidden={screen !== 'add'}><AddMatches published={published}
        live={live}
        model={model}
        check={modelCheck}
        mine={mine}
        saved={!!text}
        text={text}
        onOwn={keep}
        onShow={(team, map) => { setMatch({ team, map }); jump('pe'); }} /></div>
      <div hidden={screen !== 'map'}><MapView published={published}
        data={data}
        match={match}
        focus={focus}
        active={screen === 'map'}
        view={view}
        onView={look} /></div>
    </div>
  </>;
}

function App() {
  const [results, setResults] = useState<{
    data: MapData;
    watch: WatchData;
    usual: UsualData;
    spending: SpendingData;
    surprises: SurprisesData;
    live: LiveData;
    lookBack: LookBackFile | null;
    ways: WaysFile | null
  } | null>(null), [liveCheck, setLiveCheck] = useState<LiveCheck | null>(null), [check, setCheck] = useState<Check | null>(
    null), [usualCheck, setUsualCheck] = useState<UsualCheck | null>(null), [gearCheck, setGearCheck] = useState<GearCheck | null>(
    null), [error, setError] = useState('');
  const [answers, setAnswers] = useState<AnswersData | null>(null), [answersCheck, setAnswersCheck] = useState<AnswersCheck | null>(
    null);
  const [model, setModel] = useState<SiteModel | null>(null), [modelCheck, setModelCheck] = useState<ModelCheck | null>(
    null);
  const [styles, setStyles] = useState<StyleFile | null>(null), [stylesCheck, setStylesCheck] = useState<StyleCheck | null>(
    null);
  const [pistol, setPistol] = useState<PistolData | null>(null), [pistolCheck, setPistolCheck] = useState<PistolCheck | null>(
    null);
  const [spike, setSpike] = useState<SpikeData | null>(null), [standing, setStanding] = useState<PlayerFile | null>(null);
  useEffect(() => {
    // The trained model is not in the public repository, so it can be missing. Boo then uses the counts.
    if (import.meta.env.VITE_HAS_MODEL) fetch(`${import.meta.env.BASE_URL}model/site.json`).then((r) => (r.ok ? r.json() : null)).then(setModel, () => {});
    get('site-model-check').then(setModelCheck, () => {});
    get('live-check').then(setLiveCheck, () => {});
    get('pistol').then(setPistol, () => {});
    get('pistol-check').then(setPistolCheck, () => {});
    get('styles').then(setStyles, () => {});
    get('players').then(setStanding, () => {});
    get('styles-check').then(setStylesCheck, () => {});
    Promise.all([
      get('map'),
      get('watch'),
      get('usual'),
      get('spending'),
      get('surprises'),
      get('live'),
      get('look-back').catch(() => null),
      get('ways').catch(() => null),
      // The match plan needs it for its first version, so it is loaded before the page opens.
      get('spike').then(setSpike, () => {})
    ]).then(([data, watch, usual, spending, surprises, live, lookBack, ways]) => setResults({
      data,
      watch,
      usual,
      spending,
      surprises,
      live,
      lookBack,
      ways
    }), (e) => setError(String(e.message ?? e)));
    get('boo-model').then(useModel, () => {});
    get('habit-check').then(setCheck, () => {});
    get('usual-check').then(setUsualCheck, () => {});
    get('gear-check').then(setGearCheck, () => {});
    get('answers').then(setAnswers, () => {});
    get('answers-check').then(setAnswersCheck, () => {});
  }, []);
  return (
    <main>
      <h1>Peekaboo</h1>
      {results ? <Game {...results} liveCheck={liveCheck}
          model={model}
          modelCheck={modelCheck}
          pistol={pistol}
          pistolCheck={pistolCheck}
          spike={spike}
          standing={standing}
          styles={styles}
          stylesCheck={stylesCheck}
          gearCheck={gearCheck}
          check={check}
          usualCheck={usualCheck}
          answers={answers}
          answersCheck={answersCheck} />
        : <p className="wait">{error
          ? `The results could not be loaded. Check your connection and reload the page.${import.meta.env.DEV
            ? ` (${error}: run npm run export:map, export:watch and export:usual first.)`
            : ''}`
          : 'Loading results…'}</p>}
      <footer className="legal">
        <p>
          Peekaboo isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or
          anyone officially involved in producing or managing Riot Games properties. Riot Games, and all
          associated properties are trademarks or registered trademarks of Riot Games, Inc.
        </p>
        <p>All characters are our own designs. Match data by GRID.</p>
      </footer>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
