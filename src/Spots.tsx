// The exact spots of a call: a map to read, and a map the coach taps.
import { useId, useState, type MouseEvent } from 'react';
import { ownAbilities } from './boo-words.ts';
import { nice, type Card } from './cards.ts';
import { abilityKind } from './ability-kinds.ts';
import { SMOKES, type Ours } from './match-plan.ts';
import type { MapData, MapInfo } from './data.ts';
import { cellAt, cellOfPlace, MAX_SPOTS, spotText, whenFor, type Spot } from './spots.ts';

export function SpotMap({ g, spots, onTap }: { g: MapInfo; spots: Spot[]; onTap?: (cell: number | null) => void }) {
  const size = Math.max(g.cols, g.rows), r = size * 0.045;
  const tap = (e: MouseEvent<SVGSVGElement>) => {
    const m = e.currentTarget.getScreenCTM();
    if (!m || !onTap) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    onTap(cellAt(g, p.x, p.y));
  };
  return <svg className={`minimap spotmap${onTap ? ' tap' : ''}`} viewBox={`0 0 ${g.cols} ${g.rows}`} role="img" onClick={onTap && tap}
    aria-label={`${g.name}: ${spots.map((s, i) => `${i + 1}, ${spotText(s, true)}`).join('; ') || 'no spots yet'}`}>
    {g.outline.map((c) => <rect key={c} x={c % g.cols} y={Math.floor(c / g.cols)} width={1.02} height={1.02} className="floor" />)}
    {g.places.filter((p) => p.kind === 'site').map((p) => <text key={p.name} x={p.col} y={p.row} fontSize={size * 0.08}>{p.name[0]}</text>)}
    {spots.map((s, i) => { const x = s.cell % g.cols + 0.5, y = Math.floor(s.cell / g.cols) + 0.5;
      return <g key={i} className="mark"><circle cx={x} cy={y} r={r} strokeWidth={size * 0.01} /><text x={x} y={y} fontSize={r * 1.5}>{i + 1}</text></g>; })}
  </svg>;
}

export const SpotList = ({ g, spots, who = false }: { g: MapInfo; spots: Spot[]; who?: boolean }) => <div className="spots">
  <SpotMap g={g} spots={spots} />
  <ol>{spots.map((s, i) => <li key={i}>{spotText(s, who)}</li>)}</ol>
</div>;

/** Choose who and what, then tap the map. The place menu does the same without a mouse. */
export function SpotPicker({ data, map, card, five, spots, site, onAdd, onRemove }: {
  data: MapData; map: string; card: Card; five: Ours[]; spots: Spot[]; /** Where the call goes. */ site: string | null;
  onAdd: (s: Pick<Spot, 'cell' | 'player' | 'ability' | 'when'>) => void; onRemove: (i: number) => void
}) {
  const g = data.maps[map], times = whenFor(card), id = useId(),
    rank = (a: string) => (SMOKES.has(a) ? 0 : abilityKind(a) === 'wall' ? 1 : 2),
    all = five.flatMap((p) => ownAbilities(data, p).map((a) => ({ id: `${p.player}|${a}`, p, a })))
      .sort((x, y) => rank(x.a) - rank(y.a) || x.p.name.localeCompare(y.p.name));
  const [chosen, setChosen] = useState(''), [time, setTime] = useState(''), [say, setSay] = useState('');
  const what = all.find((x) => x.id === chosen) ?? all[0], when = times.includes(time) ? time : times[0], full = spots.length >= MAX_SPOTS;
  if (!what) return null;
  const add = (cell: number | null) => {
    if (cell === null) return setSay('Tap on the map itself.');
    if (full) return setSay(`At most ${MAX_SPOTS} spots for one call. Remove one first.`);
    setSay('');
    onAdd({ cell, player: what.p.player, ability: what.a, when });
  };
  return <div className="spotpicker" role="group" aria-labelledby={id}>
    <h4 id={id}>Exact spots</h4>
    <p className="small">You choose these: our data cannot show where a smoke lands. Pick an ability, then tap where it should land.</p>
    <label>Who and what<select value={what.id} onChange={(e) => setChosen(e.target.value)}>
      {all.map((x) => <option key={x.id} value={x.id}>{x.p.name}: {nice(x.a)}</option>)}</select></label>
    <label>When<select value={when} onChange={(e) => setTime(e.target.value)}>{times.map((t) => <option key={t}>{t}</option>)}</select></label>
    <SpotMap g={g} spots={spots} onTap={add} />
    <label>Or choose a place<select value="" onChange={(e) => add(cellOfPlace(g, Number(e.target.value)))}>
      <option value="" disabled>Place</option>
      {g.places.map((p, i) => ({ p, i })).filter((x) => x.p.kind !== 'spawn').sort((x, y) => x.p.name.localeCompare(y.p.name))
        .map((x) => <option key={x.i} value={x.i}>{x.p.name}</option>)}</select></label>
    {spots.length > 0 && <ol>{spots.map((s, i) => <li key={i}>{spotText(s, true)} <button type="button" className="link"
      aria-label={`Remove spot ${i + 1}`} onClick={() => { setSay(''); onRemove(i); }}>Remove</button></li>)}</ol>}
    {site && spots.length > 0 && !spots.some((s) => s.place[0] === site[0]) && <p className="unsure">None of these spots is near {site}, where this call goes.</p>}
    <p className="small" role="status">{say}</p>
  </div>;
}
