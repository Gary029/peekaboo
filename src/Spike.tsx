// Screen: when the spike goes down.
import { useEffect, useMemo, useState } from 'react';
import type { MatchUp } from './Boo';
import { nice, type Card } from './cards.ts';
import { CLOUD9_GC, type MapData } from './data.ts';
import { heat, placeLabels } from './MapView';
import { STORY } from './map-effects.ts';
import { Map3D, ViewSwitch, type View } from './Map3D';
import { SoWhat } from './SoWhat.tsx';
import { afterPlant, decide, ENOUGH, share, spikeCard, steps, type Goal, type Step } from './spike-logic.ts';
import type { SpikeData, TeamSide } from '../pipeline/spike-types.ts';

const pct = (v: number) => `${Math.round(100 * v)}%`;
const rounds = (n: number) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'round' : 'rounds'}`;

/** Rounds won by the difference in players alive. The answer to "retake or save?". */
function Numbers({ list, goal, map }: { list: Step[]; goal: Goal; map: string }) {
  return <figure className="chart">
    <figcaption>{goal === 'retake' ? 'How often teams won the retake' : 'How often teams won after planting'}, by
      players alive when the spike went down. All teams on {map}.
    </figcaption>
    <ol className="columns">{list.map((s) => {
      const v = share(s);
      return <li key={s.diff} className={s.diff === 0 ? 'even' : ''}>
        <b>{v === null ? '–' : pct(v)}</b><span className="col" aria-hidden="true"><i style={{
        height: `${100 * (v ?? 0)}%`
      }} /></span><span>{s.label}</span><small>{rounds(s.rounds)}</small></li>;
    })}</ol>
  </figure>;
}

/** One dot for each plant, stacked where they happened in the same five seconds, one row per site. */
function Times({ side, name }: { side: TeamSide; name: string }) {
  const sites = Object.keys(side.times ?? {}).sort(),
    W = 640,
    L = 34,
    R = 26,
    T = 100,
    x = (t: number) => L + (t / T) * (W - L - R),
    rows = sites.map((s) => {
      const bins = Object.entries(side.times![s]).map(([t, v]) => ({ t: Number(t), ...v })),
        tall = Math.max(1, ...bins.map((b) => b.plants));
      return { site: s, bins, tall };
    });
  const gap = 13, sizes = rows.map((r) => Math.max(2, r.tall) * gap + 16), H = sizes.reduce((a, b) => a + b, 0) + 26;
  let y = 0;
  return <figure className="chart">
    <figcaption>When {name} planted. Each dot is one plant. Blue: they won the round. Hollow: they lost it.</figcaption>
    <svg viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={rows.map((r) => `${r.site}: ${r.bins.sort((a, b) => a.t
        - b.t).map((b) => `${b.plants} at ${b.t} to ${b.t + 5} s`).join(', ')}`).join('. ')}>
      {[0, 20, 40, 60, 80, 100].map((t) => <g key={t}>
        <line x1={x(t)} x2={x(t)} y1={0} y2={H - 22} className="grid" />
        <text x={x(t)} y={H - 6} className="axis">{t} s</text>
      </g>)}
      {rows.map((r, i) => {
        y += sizes[i];
        const foot = y - 8;
        return <g key={r.site}>
          <line x1={L} x2={W - R} y1={foot} y2={foot} className="grid" />
          <text x={12} y={foot - 8} className="site">{r.site[0]}</text>
          {r.bins.flatMap((b) => Array.from(
            { length: b.plants },
            (_, k) => <circle key={`${b.t}-${k}`}
              cx={x(Math.min(97.5, b.t + 2.5))}
              cy={foot - 8 - k * gap}
              r={5}
              className={k < b.wins ? 'won' : 'lost'} />
          ))}
        </g>;
      })}
    </svg>
  </figure>;
}

/** After the plant: decide, see where, see when, and practise against what they use. */
export function SpikeView({ data, spike, match, active, view, onView, onCard }: {
  data: MapData;
  spike: SpikeData;
  match: MatchUp;
  active: boolean;
  view: View;
  onView: (v: View) => void;
  onCard: (c: Card) => void
}) {
  const [goal, setGoal] = useState<Goal>('retake'), { team, map } = match, g = data.maps[map], name = data.teams[team];
  const side = goal === 'retake' ? 'attack' : 'defend',
    theirs = spike.teams[`${team}|${map}`],
    attack = spike.teams[`${goal === 'retake' ? team : CLOUD9_GC}|${map}`]?.attack,
    planter = goal === 'retake' ? name : 'Cloud9 GC';
  const list = useMemo(() => steps(spike.all[map]?.advantage, goal), [spike, map, goal]),
    uses = useMemo(() => afterPlant(spike, team, map, side), [spike, team, map, side]);
  const clear = uses[0]?.gap >= 0.1,
    most1 = clear ? uses[0] : [...uses].sort((a, b) => b.n / b.rounds - a.n / a.rounds)[0],
    say = decide(
      list,
      goal,
      g.name,
      most1 ? { name: data.players[most1.player] ?? most1.player, what: nice(most1.ability), clear } : null
    );
  const cells = useMemo(() => Object.entries(attack?.cells ?? {}).map(([c, n]) => ({ cell: Number(c), n })), [attack]),
    max = Math.max(1, ...cells.map((c) => c.n)),
    all = attack?.plants ?? 0,
    enough = all >= ENOUGH;
  const most = [...cells].sort((a, b) => b.n - a.n)[0],
    solid = useMemo(() => ({
      bars: enough ? cells.map(({ cell, n }) => ({
        cell,
        v: n / max,
        color: heat(n / max),
        dim: false,
        tip: `${g.places[g.near[cell]].name}: ${n} of ${all} plants`
      })) : [], spike: enough && most ? most.cell : null
    }), [cells, enough, max, all, g]);
  // Plays planting, the beating spike and the blast once. It is a picture of what a plant is, not one real round.
  const [story, setStory] = useState<number | null>(null), playing = story !== null;
  useEffect(() => { setStory(null); }, [match, goal, view, active]);
  useEffect(() => {
    if (!playing) return;
    const from = performance.now();
    let f = requestAnimationFrame(function tick(at) {
      const s = Math.max(0, at - from) / 1000;
      if (s >= STORY) {
        setStory(null);
        return;
      }
      setStory(s);
      f = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(f);
  }, [playing]);
  const scene = useMemo(() => (story === null ? solid : { spike: solid.spike, story }), [solid, story]);
  const labels = useMemo(() => placeLabels(g), [g]),
    sites = Object.entries(attack?.sites ?? {}).sort((a, b) => a[0].localeCompare(b[0])),
    league = spike.all[map]?.sites ?? {},
    t = theirs?.[side];
  return <section id="spike" className="spike-view" aria-labelledby="spike-title">
    <h2 id="spike-title">When the spike goes down</h2>
    <div className="modes" role="group" aria-label="Who planted">
      <button type="button" aria-pressed={goal === 'retake'} onClick={() => setGoal('retake')}>They plant, we retake
      </button>
      <button type="button" aria-pressed={goal === 'hold'} onClick={() => setGoal('hold')}>We plant, we hold</button>
    </div>
    <SoWhat {...say} />
    <Numbers list={list} goal={goal} map={g.name} />
    <p className="small">This shows what happened, not a rule. Guns, money and time left matter too. A full defuse takes
      7 seconds and the spike explodes after 45.</p>

    <h3 className="part">{goal === 'retake' ? `What ${name} use after they plant` : `What ${name} use to retake`}</h3>
    {uses.length ? <ol className="habits">{uses.map((a) => <li key={`${a.player}${a.agent}${a.ability}`}>
      <h4>{data.players[a.player] ?? a.player}: {nice(a.ability)}</h4>
      <div className="bars" aria-hidden="true">
        <div><span style={{ width: pct(a.n / a.rounds) }} /><i>They {pct(a.n / a.rounds)}</i></div>
        <div className="them"><span style={{ width: pct(a.usual) }} /><i>Others {pct(a.usual)}</i></div>
      </div>
      <p>In {a.n} of {a.rounds} planted rounds on {nice(a.agent)} when still alive{a.place
        ? `, most often from ${a.place}`
        : ''}. Other teams: {pct(a.usual)}, from {rounds(a.others)}.{a.gap < 0.1 && ' That is about the same.'}</p>
      <div className="actions">
        <button type="button" onClick={() => onCard(spikeCard(data, map, a, goal))}>Practise against it</button>
      </div>
    </li>)}</ol> : <p className="none">Not enough data: {name} played {rounds(t?.plants ?? 0)} here with the spike
      down.</p>}
    {uses.length > 0 && <p className="small">There are too few matches to test if these come back, so check them in the
      recordings first.</p>}

    <h3 className="part">Where and when {planter} plant</h3>
    {enough ? <div className="plants">
      <div className="mapwrap"><ViewSwitch view={view} onView={onView} />
        {view === '3d' ? active && <Map3D map={map}
          g={g}
          show={scene}
          label={`Where ${planter} planted on ${g.name}, in 3D. The list of sites gives the same numbers.`} />
          : <svg viewBox={`0 0 ${g.cols} ${g.rows}`} role="img" aria-label={`Where ${planter} planted on ${g.name}.`}>
            {g.outline.map((c) => <rect key={c}
              x={c % g.cols}
              y={Math.floor(c / g.cols)}
              width={1}
              height={1}
              className="floor" />)}
            {cells.map(({ cell, n }) => <circle key={cell}
              cx={(cell % g.cols) + 0.5}
              cy={Math.floor(cell / g.cols) + 0.5}
              r={0.34 + 0.75 * Math.sqrt(n / max)}
              fill={heat(n / max)}
              fillOpacity={0.82}
              stroke="#1c1029"
              strokeWidth={0.08}><title>{n} of {all} plants</title></circle>)}
            {labels.map((p) => <text key={p.name} x={p.x} y={p.y} className={`place ${p.kind}`}>{p.text}</text>)}
          </svg>}
        {view === '3d' && <>
          <div className="actions">
            <button type="button" onClick={() => setStory(playing ? null : 0)}>{playing
              ? 'Stop'
              : 'Plant the spike'}</button>
          </div>
          <p className="small">Plays a plant and the blast on the square they used most. It is faster than real: a real
            spike explodes after 45 seconds, and the blast is much bigger.</p></>}
      </div>
      <div>
        <ul className="sites">{sites.map(([s, v]) => <li key={s}>
          <b>{s}</b> {v.plants} of {all} plants <span>won {v.wins} of {v.plants}{league[s]?.plants >= ENOUGH
          && `, all teams ${pct(league[s].wins / league[s].plants)}`}</span></li>)}</ul>
        <Times side={attack!} name={planter} />
        <p className="small">Use it to choose where to practise, not to guess the next site. Past sites and times say
          little about the next match, and past retake results did not come back at all. Plants recorded after a round
          was over are left out, so a count here can be one or two lower than in the match plan.</p>
      </div>
    </div> : <p className="none">Not enough data: {planter} planted in {rounds(all)} on {g.name}, fewer
      than {ENOUGH}.</p>}
  </section>;
}
