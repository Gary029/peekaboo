import { useMemo } from 'react';
import { advice } from './advice.ts';
import { findHabits, nice, proof, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type WatchData } from './data.ts';

/** Pe: what an opponent would learn about us. */
export function PeView({ data, watch, map, onShow, onHide }: { data: MapData; watch: WatchData; map: string; onShow: (h: Habit) => void; onHide: (h: Habit) => void }) {
  const habits = useMemo(() => findHabits(data, CLOUD9_GC, map).sort((a, b) => b.gap - a.gap), [data, map]), g = data.maps[map];
  return (
    <section id="pe" className="pe-view" aria-labelledby="pe-title">
      <h2 id="pe-title">Hide it</h2>
      <p>What an opponent would learn about Cloud9 GC on {g.name}, most telling first. The map follows the match-up chosen above.</p>
      {habits.length === 0 ? <p className="none">No clear habit found on {g.name}.</p> : <ol className="habits">
        {habits.map((h) => { const w = watch.wins[h.id], a = w && advice(...w.with); return (
          <li key={h.id}>
            <h3>{data.players[h.player] ?? h.player}: {nice(h.ability)} from {g.places[h.place].name}</h3>
            <div className="bars" aria-hidden="true">
              <div><span style={{ width: `${(100 * h.n) / h.rounds}%` }} /><i>Us {Math.round((100 * h.n) / h.rounds)}%</i></div>
              <div className="them"><span style={{ width: `${100 * h.usual}%` }} /><i>Others {Math.round(100 * h.usual)}%</i></div>
            </div>
            <p>{proof(data, h)}</p>
            {w && a && <p><b className="tag">{a.word}</b> Won {w.with[0]} of {w.with[1]} rounds with it, and {w.without[0]} of {w.without[1]} without. {a.why}</p>}
            <div className="actions"><button type="button" onClick={() => onHide(h)}>Put it on the Hide card</button><button type="button" onClick={() => onShow(h)}>See it on the map</button></div>
          </li>); })}
      </ol>}
      <p className="small">Keep, disguise or change is only a starting idea. There are too few rounds to prove that a habit wins or loses.</p>
    </section>
  );
}
