import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BooView, type MatchUp, type Spot } from './Boo';
import { findHabits, firstMatchUp, type Card } from './cards.ts';
import { BotsView } from './Practice';
import { CLOUD9_GC, type MapData, type UsualCheck, type UsualData, type WatchData } from './data.ts';
import { has3D, type View } from './Map3D';
import { MapView } from './MapView';
import { Mascot, type Kind } from './Mascot';
import { PeView } from './Pe';
import { PlanView, type Check } from './Plan';
import './style.css';

const get = (name: string) => fetch(`${import.meta.env.BASE_URL}results/${name}.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))));
const SCREENS = ['pe', 'plan', 'boo', 'bots', 'map'] as const;
type Screen = (typeof SCREENS)[number];
const SCOUTS: { kind: Kind; name: string; verb: string; text: string; to: Screen }[] = [
  { kind: 'pe', name: 'Pe', verb: 'Know it', text: 'What they usually do', to: 'pe' },
  { kind: 'eka', name: 'Eka', verb: 'Practise it', text: 'Three cards for practice', to: 'plan' },
  { kind: 'boo', name: 'Boo', verb: 'Spot it', text: 'Plays nobody expected', to: 'boo' },
];
const asked = (): Screen => { const h = location.hash.slice(1) as Screen; return new URLSearchParams(location.search).has('plan') ? 'plan' : SCREENS.includes(h) ? h : 'pe'; };

/** Everything about one match-up. All screens stay loaded, so nothing typed is lost when you switch. */
function Game({ data, watch, usual, check, usualCheck }: { data: MapData; watch: WatchData; usual: UsualData; check: Check | null; usualCheck: UsualCheck | null }) {
  const [match, setMatch] = useState<MatchUp>(() => { const { team, map } = firstMatchUp(data); return { team, map }; });
  const [screen, setScreen] = useState<Screen>(asked), [cheer, setCheer] = useState({ boo: 0, pe: 0, eka: 0 }), [boo, setBoo] = useState(0), [eka, setEka] = useState(0);
  const [focus, setFocus] = useState<{ habit: Spot | null; count: number }>({ habit: null, count: 0 }), [add, setAdd] = useState<{ card: Card; count: number } | null>(null), stage = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(() => { try { return localStorage.getItem('peekaboo.view') === '3d' && has3D() ? '3d' : '2d'; } catch { return '2d'; } });
  const look = (v: View) => { setView(v); try { localStorage.setItem('peekaboo.view', v); } catch { /* only this visit */ } };
  const go = (to: Screen) => {
    setScreen(to); history.replaceState(null, '', `${location.pathname}${location.search}#${to}`);
    const kind = SCOUTS.find((s) => s.to === to)?.kind; if (kind) setCheer((c) => ({ ...c, [kind]: c[kind] + 1 }));
  };
  // A button inside a screen can lead to another one, so bring the top of that screen into view.
  const jump = (to: Screen) => { go(to); requestAnimationFrame(() => { if ((stage.current?.getBoundingClientRect().top ?? 0) < 0) stage.current?.scrollIntoView(); }); };
  const show = (habit: Spot) => { setFocus((f) => ({ habit, count: f.count + 1 })); jump('map'); };
  // A new match-up also moves the map, so both always show the same team.
  const choose = (m: MatchUp) => { setMatch(m); setFocus((f) => ({ habit: null, count: f.count + 1 })); };
  const openMap = () => { setFocus((f) => ({ habit: null, count: f.count + 1 })); go('map'); };
  const put = (card: Card) => { setAdd((a) => ({ card, count: (a?.count ?? 0) + 1 })); jump('plan'); };
  useEffect(() => { const on = () => setScreen(asked()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  // Pe calls out the opponent's clearest habit, more often when it comes back more often.
  const loud = useMemo(() => {
    const h = [...findHabits(data, match.team, match.map)].sort((a, b) => b.gap - a.gap)[0], p = usual[`${match.team}|${match.map}`]?.people[0];
    return h && (!p || h.gap >= p.gap) ? { share: h.n / h.rounds, says: data.maps[match.map].places[h.place].name } : p ? { share: p.n / p.rounds, says: p.kind === 'stand' ? p.what : data.players[p.player] ?? '' } : null;
  }, [data, usual, match]);
  const value = { boo, pe: loud ? Math.round(100 * loud.share) : 20, eka };
  const teams = Object.entries(data.teams).filter(([id]) => id !== CLOUD9_GC).sort((a, b) => a[1].localeCompare(b[1])), maps = Object.entries(data.maps).filter(([m]) => !m.includes('-before-'));
  return <>
    <div className="versus" role="group" aria-label="Match-up">
      <b>Cloud9 GC</b><i>vs</i>
      <label><span>Opponent</span><select value={match.team} onChange={(e) => choose({ ...match, team: e.target.value })}>{teams.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
      <label><span>Map</span><select value={match.map} onChange={(e) => choose({ ...match, map: e.target.value })}>{maps.map(([m, v]) => <option key={m} value={m}>{v.name}</option>)}</select></label>
    </div>
    <nav className="roster" aria-label="Choose a scout">
      {SCOUTS.map((s) => (
        <button key={s.kind} type="button" className={s.kind} aria-current={screen === s.to ? 'page' : undefined} onClick={() => go(s.to)}>
          <span className="big" aria-hidden="true">{s.name}</span>
          <Mascot kind={s.kind} value={value[s.kind]} cheer={cheer[s.kind]} says={s.kind === 'pe' && loud ? `${loud.says}!` : undefined} />
          <span className="who"><b><span>{s.name}: </span>{s.verb}</b><span>{s.text}</span></span>
        </button>
      ))}
    </nav>
    <div className="extra">
      <button type="button" className="tomap" aria-current={screen === 'bots' ? 'page' : undefined} onClick={() => go('bots')}>Play a practice round</button>
      <button type="button" className="tomap" aria-current={screen === 'map' ? 'page' : undefined} onClick={openMap}>Open the map</button>
    </div>
    <div className="stage" ref={stage}>
      <div hidden={screen !== 'boo'}><BooView data={data} watch={watch} match={match} onShow={show} onPractise={put} onScore={setBoo} /></div>
      <div hidden={screen !== 'pe'}><PeView data={data} watch={watch} usual={usual} check={usualCheck} match={match} onShow={show} onCard={put} /></div>
      <div hidden={screen !== 'plan'}><PlanView data={data} watch={watch} usual={usual} check={check} match={match} onMatch={choose} add={add} onPacked={setEka} onShow={show} /></div>
      <div hidden={screen !== 'bots'}><BotsView data={data} watch={watch} match={match} active={screen === 'bots'} view={view} onView={look} onPractise={put} onBoo={() => setCheer((c) => ({ ...c, boo: c.boo + 1 }))} /></div>
      <div hidden={screen !== 'map'}><MapView data={data} match={match} focus={focus} active={screen === 'map'} view={view} onView={look} /></div>
    </div>
  </>;
}

function App() {
  const [results, setResults] = useState<{ data: MapData; watch: WatchData; usual: UsualData } | null>(null), [check, setCheck] = useState<Check | null>(null), [usualCheck, setUsualCheck] = useState<UsualCheck | null>(null), [error, setError] = useState('');
  useEffect(() => {
    Promise.all([get('map'), get('watch'), get('usual')]).then(([data, watch, usual]) => setResults({ data, watch, usual }), (e) => setError(String(e.message ?? e)));
    get('habit-check').then(setCheck, () => {}); get('usual-check').then(setUsualCheck, () => {});
  }, []);
  return (
    <main>
      <h1>Peekaboo</h1>
      {results ? <Game {...results} check={check} usualCheck={usualCheck} />
        : <p className="wait">{error ? `The results could not be loaded (${error}). On your own computer, run npm run export:map, export:watch and export:usual first.` : 'Loading results…'}</p>}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
