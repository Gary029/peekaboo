import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BooView, type MatchUp, type Spot } from './Boo';
import { draft, findHabits, firstMatchUp, type Card } from './cards.ts';
import { CLOUD9_GC, type MapData, type WatchData } from './data.ts';
import { MapView } from './MapView';
import { Mascot } from './Mascot';
import { PeView } from './Pe';
import { PlanView, type Check } from './Plan';
import './style.css';

const get = (name: string) => fetch(`${import.meta.env.BASE_URL}results/${name}.json`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))));
const goTo = (id: string) => document.getElementById(id)?.scrollIntoView();

function Screens({ data, watch, check, onScores }: { data: MapData; watch: WatchData; check: Check | null; onScores: (s: { boo?: number; pe?: number; eka?: number }) => void }) {
  const [match, setMatch] = useState<MatchUp>(() => { const { team, map } = firstMatchUp(data); return { team, map }; });
  const [focus, setFocus] = useState<{ habit: Spot; count: number } | null>(null), [add, setAdd] = useState<{ card: Card; count: number } | null>(null);
  const show = (habit: Spot) => setFocus((f) => ({ habit, count: (f?.count ?? 0) + 1 })), put = (card: Card) => setAdd((a) => ({ card, count: (a?.count ?? 0) + 1 }));
  const ours = useMemo(() => findHabits(data, CLOUD9_GC, match.map), [data, match.map]);
  useEffect(() => { if (focus) goTo('map'); }, [focus]);
  useEffect(() => { if (add) goTo('plan'); }, [add]);
  // Pe's bubble shows how often our most telling habit comes back.
  useEffect(() => { const h = [...ours].sort((a, b) => b.gap - a.gap)[0]; onScores({ pe: h ? Math.round((100 * h.n) / h.rounds) : 20 }); }, [ours]);
  return <>
    <BooView data={data} watch={watch} match={match} onMatch={setMatch} onShow={show} onPractise={put} onScore={(boo) => onScores({ boo })} />
    <MapView data={data} focus={focus} />
    <PeView data={data} watch={watch} map={match.map} onShow={show} onHide={(h) => put(draft(data, 'hide', h))} />
    <PlanView data={data} watch={watch} check={check} match={match} onMatch={setMatch} add={add} onPacked={(eka) => onScores({ eka })} onShow={show} />
  </>;
}

function App() {
  const [results, setResults] = useState<{ data: MapData; watch: WatchData } | null>(null), [check, setCheck] = useState<Check | null>(null), [error, setError] = useState('');
  const [scores, setScores] = useState({ boo: 0, pe: 20, eka: 0 });
  useEffect(() => {
    Promise.all([get('map'), get('watch')]).then(([data, watch]) => setResults({ data, watch }), (e) => setError(String(e.message ?? e)));
    get('habit-check').then(setCheck, () => {});
  }, []);
  const rounds = results ? Object.entries(results.data.rounds).filter(([k]) => k.startsWith(`${CLOUD9_GC}|`)).reduce((s, [, v]) => s + v[0], 0) : 0;
  const jobs = [
    { kind: 'boo', name: 'Boo', verb: 'Spot it', text: 'The opponent plays nobody expected.', to: 'boo' },
    { kind: 'pe', name: 'Pe', verb: 'Hide it', text: 'The habits we give away.', to: 'pe' },
    { kind: 'eka', name: 'Eka', verb: 'Practise it', text: 'Three cards for the next practice.', to: 'plan' },
  ] as const;
  return (
    <main>
      <h1>Peekaboo</h1>
      <p>Match scouting for Cloud9 GC{rounds > 0 && `: ${rounds} of their rounds on Lotus and Haven, and the teams they met in 2026`}.</p>
      <div className="jobs">
        {jobs.map((j) => (
          <section key={j.kind} className={j.kind}>
            <Mascot kind={j.kind} value={scores[j.kind]} label={`${j.name}, one of the three mascots`} />
            <h2><a href={`#${j.to}`}>{j.verb}</a></h2>
            <p>{j.text}</p>
          </section>
        ))}
      </div>
      {results ? <Screens {...results} check={check} onScores={(s) => setScores((old) => ({ ...old, ...s }))} />
        : <section className="mapview"><p>{error ? `The results could not be loaded (${error}). On your own computer, run npm run export:map and npm run export:watch first.` : 'Loading results…'}</p></section>}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
