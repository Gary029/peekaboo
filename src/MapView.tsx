// Screen: the map of abilities and the Operator, with its filters.
import { TYPES, typeOf, type AgentType } from './agent-types.ts';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { day, type MatchUp, type Spot } from './Boo';
import { holders } from './operator.ts';
import { loadEvidence, type Evidence } from './Rounds.tsx';
import { SoWhat } from './SoWhat.tsx';
import { Map3D, ViewSwitch, type View } from './Map3D';
import { findHabits, nice } from './cards.ts';
import { CLOUD9_GC, type MapData, type MapInfo, type Row, type Tally } from './data.ts';
import { filterSlices, sliceChoices } from './slice-data.ts';
import type { SliceFile } from '../pipeline/slices.ts';

type Pick = { kind: 'cell' | 'place'; id: number } | null;
type Mode = 'abilities' | 'operator';
const ALL = '*', SIDES = ['attack', 'defend'] as const;
const games = (n: number) => `${n} ${n === 1 ? 'match' : 'matches'}`;
const pct = (n: number, d: number) => `${Math.round((100 * n) / d)}%`;

/** Sequential scale on a dark map: purple for few rounds, bright yellow for the most. */
const STOPS = [[172, 108, 240], [236, 70, 132], [255, 138, 76], [255, 232, 130]];

export function heat(v: number): string {
  const x = Math.min(1, Math.max(0, v)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i;
  const [a, b] = [STOPS[i], STOPS[i + 1]];
  return `rgb(${a.map((c, k) => Math.round(c + (b[k] - c) * f)).join(',')})`;
}

/** Adds up the lists of matching rows. Safe across players: an ability belongs to one agent, and a team has each agent once. */
function sum(rows: Row[], list: 6 | 7): Map<number, Tally> {
  const out = new Map<number, Tally>();
  for (const r of rows) for (let i = 0; i < r[list].length; i += 3) {
    const [n, m] = out.get(r[list][i]) ?? [0, 0];
    out.set(r[list][i], [n + r[list][i + 1], m + r[list][i + 2]]);
  }
  return out;
}

/** Sites first, then each name moves down until it is clear of the ones already drawn. */
export function placeLabels(g: MapInfo) {
  const out: { name: string; kind: string; text: string; x: number; y: number; half: number }[] = [];
  for (const p of [...g.places].sort((a, b) => Number(b.kind === 'site') - Number(a.kind === 'site'))) {
    const site = p.kind === 'site', text = site ? p.name[0] : p.name, half = site ? 0.6 : text.length * 0.165;
    const x = Math.min(g.cols - half, Math.max(half, p.col));
    let y = p.row;
    for (let i = 0; i < 6 && out.some((o) => Math.abs(o.x - x) < o.half + half && Math.abs(o.y - y) < (o.kind === 'site'
      ? 1.05
      : 0.7)); i++) y += 0.35;
    out.push({ name: p.name, kind: p.kind, text, x, y, half });
  }
  return out;
}

/** `focus` opens the map on one habit, from a scout's page. Without one it opens on the clearest habit of the match-up. */
type Look = { active: boolean; view: View; onView: (v: View) => void };

export function MapView({ published, data, match, focus, ...look }: {
  published: MapData;
  data: MapData;
  match: MatchUp;
  focus: { habit: Spot | null; count: number }
} & Look) {
  const [evidence, setEvidence] = useState<Evidence | null>(null);
  useEffect(() => {
    loadEvidence().then(setEvidence);
  }, []);
  const clearest = useMemo(() => findHabits(data, match.team, match.map)[0] ?? null, [data, match]);
  return <MapScreen key={`${focus.count}|${data.teams[match.team]}|${data === published}`}
    published={published}
    data={data}
    evidence={evidence}
    habit={focus.habit ?? clearest}
    start={match} {...look} />;
}

function MapScreen({ published, data, evidence, habit, start: first, active, view, onView }: Look & {
  published: MapData;
  data: MapData;
  evidence: Evidence | null;
  habit: Spot | null;
  start: { team: string; map: string }
}) {
  const seen = (s: string) => data.rounds[`${first.team}|${first.map}|${s}`]?.[0] ?? 0;
  const start = habit ?? { ...first, side: seen('attack') > seen('defend') ? 'attack' : 'defend' };
  const [more, setMore] = useState(false);
  const [team, setTeam] = useState(start.team), [map, setMap] = useState(start.map), [side, setSide] = useState<string>(
    start.side);
  const [player, setPlayer] = useState(habit?.player ?? ''), [agent, setAgent] = useState(habit?.agent
    ?? ''), [mode, setMode] = useState<Mode>('abilities'), [type, setTypeOnly] = useState<AgentType | ''>('');
  const [ability, setAbility] = useState(habit?.ability
    ?? ''), [band, setBand] = useState(0), [pick, setPick] = useState<Pick>(habit && {
    kind: 'place',
    id: habit.place
  }), opened = useRef(false);
  const [patch, setPatch] = useState(''), [lineup, setLineup] = useState(''), [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{ key: string; file: SliceFile | null; error: boolean } | null>(null);
  const placed = useMemo(() => new Set(data.placed), [data]);
  const base = `${team}|${map}|${side}`, g = data.maps[map];
  const key = `${team}|${map}`,
    current = loaded?.key === key ? loaded : null,
    filtered = !!(patch || lineup),
    wanted = active || filtered; // the choices load when the map opens, so the first click already shows them
  useEffect(() => {
    if (!wanted) return;
    if (!SIDES.some((s) => published.rounds[`${team}|${map}|${s}`]?.[0])) {
      setLoaded({
        key,
        file: null,
        error: false
      });
      return;
    } // only the coach's own rounds
    const controller = new AbortController();
    fetch(
      `${import.meta.env.BASE_URL}results/slices/${encodeURIComponent(team)}-${encodeURIComponent(map)}.json`,
      { signal: controller.signal }
    )
      .then((r) => {
        if (r.status === 404 && !SIDES.some((s) => data.rounds[`${team}|${map}|${s}`]?.[0])) return null;
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<SliceFile>;
      }).then(
      (file) => setLoaded({ key, file, error: false }),
      () => { if (!controller.signal.aborted) setLoaded({ key, file: null, error: true }); }
    );
    return () => controller.abort();
  }, [wanted, team, map, key, attempt, data]);
  const choices = useMemo(
    () => current?.file ? sliceChoices(current.file, side) : { patches: [], lineups: [] },
    [current, side]
  );
  const sliced = useMemo(
    () => current?.file && filtered ? filterSlices(current.file, patch, lineup) : null,
    [current, filtered, patch, lineup]
  );
  const ready = !filtered || !!current;
  const counts = filtered
    ? sliced ?? { rounds: {}, playerRounds: {}, agentRounds: {}, abilities: [], operator: [] }
    : data;

  useEffect(() => {
    if (!current || current.error) return;
    if (patch && !choices.patches.includes(patch)) setPatch('');
    if (lineup && !choices.lineups.some((l) => l.key === lineup)) setLineup('');
  }, [current, choices, patch, lineup]);

  const players = useMemo(() => Object.keys(data.playerRounds).filter((k) => k.split('|').length === 4
    && k.startsWith(`${base}|`)).map((k) => k.split('|')[3])
    .sort((a, b) => data.playerRounds[`${base}|${b}`][0] - data.playerRounds[`${base}|${a}`][0]), [data, base]);
  const agents = useMemo(() => {
    const pre = player ? `${base}|${player}|` : `${base}|`, src = player ? data.playerRounds : data.agentRounds;
    return Object.keys(src).filter((k) => k.startsWith(pre) && k.split('|').length === (player
      ? 5
      : 4)).map((k) => k.split('|').at(-1)!)
      .sort((a, b) => src[`${pre}${b}`][0] - src[`${pre}${a}`][0]);
  }, [data, base, player]);
  // A type narrows the agents. One agent stays chosen, because two agents of a type can play in the same round.
  const types = TYPES.filter((t) => agents.some((a) => typeOf(a) === t)),
    inType = type ? agents.filter((a) => typeOf(a) === type) : agents;
  const setType = (t: AgentType | '') => {
    setTypeOnly(t);
    if (t && typeOf(agent) !== t) setAgent(agents.find((a) => typeOf(a) === t) ?? '');
  };
  useEffect(() => { if (type && typeOf(agent) !== type) setTypeOnly(''); }, [type, agent]);
  const match = (r: Row) => r[0] === team && r[1] === map && r[2] === side && (!player || r[3] === player) && (!agent
    || r[4] === agent);
  const abilityList = useMemo(() => {
    const used = new Map<string, number>();
    for (const r of data.abilities) if (match(r)) used.set(r[5], (used.get(r[5]) ?? 0) + r[8][0]);
    return [...used].sort((a, b) => Number(placed.has(b[0])) - Number(placed.has(a[0])) || b[1] - a[1]).map(([a]) => a);
  }, [data, team, map, side, player, agent, placed]);

  // Keep every filter on a value that exists for the others.
  useEffect(() => {
    if (ready && (!filtered || !current?.error) && player && !players.includes(player)) setPlayer('');
  }, [ready, filtered, current, players, player]);
  useEffect(
    () => { if (ready && (!filtered || !current?.error) && agent && !agents.includes(agent)) setAgent(''); },
    [ready, filtered, current, agents, agent]
  );
  useEffect(() => {
    if (ready && (!filtered || !current?.error) && !abilityList.includes(ability)) setAbility(abilityList[0] ?? '');
  }, [ready, filtered, current, abilityList, ability]);
  useEffect(() => {
    if (opened.current) setPick(null);
    opened.current = true;
  }, [team, map, side, player, agent, mode, ability, band, patch, lineup]);

  // Spreadsheet notes have no guns, so Operator shares use the match files only.
  const seenIn = mode === 'abilities' || filtered ? counts : published;
  const total = player && agent ? seenIn.playerRounds[`${base}|${player}|${agent}`] : player
    ? seenIn.playerRounds[`${base}|${player}`]
    : agent ? seenIn.agentRounds[`${base}|${agent}`] : seenIn.rounds[base];
  const [rounds, matches] = total ?? [0, 0], enough = rounds >= data.minRounds;
  const rows = useMemo(
    () => mode === 'abilities'
      ? counts.abilities.filter((r) => match(r) && r[5] === ability)
      : counts.operator.filter((r) => r[5] === String(band) && r[0] === team && r[1] === map && r[2] === side
        && (!player && !agent ? r[3] === ALL : r[3] !== ALL && match(r))),
    [counts, mode, team, map, side, player, agent, ability, band]
  );
  const cells = useMemo(() => sum(rows, 6), [rows]), places = useMemo(() => sum(rows, 7), [rows]);
  const max = Math.max(0, ...[...cells.values()].map((c) => c[0])),
    used = rows.reduce((s, r) => s + r[8][0], 0),
    usedGames = rows.reduce((s, r) => s + r[8][1], 0);
  const top = [...places].sort((a, b) => b[1][0] - a[1][0] || a[0] - b[0]);
  const cell = pick?.kind === 'cell' ? pick.id : null, setCell = (id: number) => setPick({ kind: 'cell', id });
  const shape = useMemo(() => new Set(g.outline), [g]);
  const who = player ? data.players[player] ?? player : agent ? nice(agent) : data.teams[team];
  const what = mode === 'abilities' ? nice(ability) || 'no ability' : `an Operator, ${data.bands[band]}`;

  // The player of the clearest ability habit often never holds the Operator. Then it starts with the whole team.
  const show = (m: Mode) => {
    if (m === 'operator' && !published.operator.some((r) => r[3] !== ALL && match(r))) {
      setPlayer('');
      setAgent('');
      setTypeOnly('');
    }
    setMode(m);
  };
  const held = useMemo(
    () => mode === 'operator' ? holders(filtered ? counts : published, base, data.bands.length, data.minRounds) : [],
    [mode, filtered, counts, published, base, data]
  );

  // The coach's line names the player with the Operator, when one player clearly holds it.
  const [lead] = held, early = lead?.bands[0];
  const leader = lead && !player && early.n / lead.rounds >= 0.2
    ? `${data.players[lead.player] ?? lead.player} is the one to plan for: ${early.n} of ${lead.rounds} rounds on ${nice(
      lead.agent)} with an Operator in the first 20 seconds${early.at >= 3
      ? `, most at ${g.places[early.place].name}`
      : ''}.`
    : '';

  const move = (e: KeyboardEvent<SVGSVGElement>) => {
    const step: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1]
    };
    if (e.key === 'Escape') {
      setPick(null);
      return;
    }
    if (!step[e.key]) return;
    e.preventDefault();
    const now = cell ?? [...cells].sort((a, b) => b[1][0] - a[1][0])[0]?.[0] ?? g.outline[Math.floor(g.outline.length
      / 2)] ?? 0;
    if (cell === null) {
      setCell(now);
      return;
    }
    const col = Math.min(g.cols - 1, Math.max(0, (now % g.cols) + step[e.key][0])),
      row = Math.min(g.rows - 1, Math.max(0, Math.floor(now / g.cols) + step[e.key][1]));
    setCell(row * g.cols + col);
  };
  const placeOf = (c: number) => (g.next[c] >= 0
    ? `Between ${g.places[g.near[c]].name} and ${g.places[g.next[c]].name}`
    : g.places[g.near[c]].name);
  const pickText = (p: NonNullable<Pick>) => {
    const [n, m] = (p.kind === 'cell' ? cells : places).get(p.id) ?? [0, 0],
      place = p.kind === 'cell' ? `${placeOf(p.id)}, one square` : g.places[p.id].name;
    if (!enough) return `${place}: not enough data (${rounds} rounds, fewer than ${data.minRounds}).`;
    return `${place}: ${who} ${mode === 'abilities'
      ? `used ${what}`
      : `was first seen in this time with ${what},`} here in ${n} of ${rounds} rounds (${pct(n, rounds)})${n
      ? `, in ${m} of ${games(matches)}`
      : ''}.`;
  };
  // Rounds behind the picked square or place, once each, newest match first.
  const proof = useMemo(() => {
    if (!pick || !evidence || filtered) return [];
    const first = new Map<number, number>();
    for (const r of rows) for (const [c, refs] of Object.entries(evidence[mode][r.slice(0, 6).join('|')] ?? {})) {
      if (pick.kind === 'cell' ? Number(c) !== pick.id : g.near[Number(c)] !== pick.id) continue;
      for (const [i, s] of refs) first.set(i, Math.min(s, first.get(i) ?? Infinity));
    }
    const list = [...first].map(([i, s]) => ({ ...evidence.rounds[i], s })).sort((a, b) => b.date.localeCompare(a.date)
      || a.game.localeCompare(b.game) || a.round - b.round);
    return [...Map.groupBy(list, (r) => r.game).values()];
  }, [pick, evidence, rows, mode, g, filtered]);
  const labels = useMemo(() => placeLabels(g), [g]);
  const solid = useMemo(() => ({
    picked: cell,
    bars: enough ? [...cells].map(([c, [n]]) => ({
      cell: c,
      v: max ? n / max : 0,
      color: heat(max ? n / max : 0),
      dim: pick?.kind === 'place' && g.near[c] !== pick.id,
      tip: `${g.places[g.near[c]].name}: ${n} of ${rounds} rounds`
    })) : []
  }), [cells, enough, max, pick, cell, g, rounds]);
  const span = data.spans[`${team}|${map}`], sideName = side === 'attack' ? 'attack' : 'defence';
  const patches = span && (span.patches.length > 1
    ? `patches ${span.patches[0]} to ${span.patches.at(-1)}`
    : `patch ${span.patches[0]}`);

  const inUse = [player, type, agent, patch, lineup].filter(Boolean).length;
  return (
    <section id="map" className="mapview" aria-labelledby="mapview-title">
      <h2 id="mapview-title">Where they play</h2>
      <p>Pick a place to see how often it happens. Abilities are marked where the player stood, not where the ability
        landed. Squares are about 4 m wide, and the borders between places are approximate.</p>

      <div className="modes" role="group" aria-label="What to show">
        {(['abilities', 'operator'] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} onClick={() => show(m)}>{m === 'abilities'
            ? 'Abilities'
            : 'Operator'}</button>
        ))}
      </div>

      {(team !== start.team || map !== start.map) && <p className="small">This map has its own team and map. Your match-up is {data.teams[start.team]} on {data.maps[start.map]?.name}. <button type="button" className="link"
        onClick={() => { setTeam(start.team); setMap(start.map); }}>Show it here</button></p>}

      <div className={more ? 'filters open' : 'filters'}>
        <label>Team<select value={team} onChange={(e) => setTeam(e.target.value)}>
          {Object.entries(data.teams).sort((a, b) => Number(b[0] === CLOUD9_GC) - Number(a[0] === CLOUD9_GC)
            || a[1].localeCompare(b[1]))
            .map(([id, v]) => <option key={id} value={id}>{v}</option>)}
        </select></label>
        <label>Map<select value={map} onChange={(e) => setMap(e.target.value)}>
          {Object.entries(data.maps).map(([m, v]) => <option key={m} value={m}>{v.label}</option>)}
        </select></label>
        <label>Side<select value={side} onChange={(e) => setSide(e.target.value)}>
          {SIDES.map((s) => <option key={s} value={s}>{s === 'attack'
            ? 'Attack'
            : 'Defence'} ({data.rounds[`${team}|${map}|${s}`]?.[0] ?? 0} rounds)</option>)}
        </select></label>
        <label className="rare">Player<select value={player} onChange={(e) => setPlayer(e.target.value)}>
          <option value="">All players</option>
          {players.map((p) => <option key={p} value={p}>{data.players[p]
            ?? p} ({counts.playerRounds[`${base}|${p}`]?.[0] ?? 0} rounds)</option>)}
        </select></label>
        <label className="rare">Agent type<select aria-label="Agent type"
          value={type}
          onChange={(e) => setType(e.target.value as AgentType | '')}>
          <option value="">All types</option>
          {types.map((t) => <option key={t} value={t}>{t} ({agents.filter((a) => typeOf(a)
            === t).map(nice).join(', ')})</option>)}
        </select></label>
        <label className="rare">Agent<select aria-label="Agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
          {!type && <option value="">All agents</option>}
          {inType.map((a) => <option key={a} value={a}>{nice(a)} ({(player
            ? counts.playerRounds[`${base}|${player}|${a}`]
            : counts.agentRounds[`${base}|${a}`])?.[0] ?? 0} rounds)</option>)}
        </select></label>
        {mode === 'abilities' ? (
          <label>Ability<select value={ability}
            onChange={(e) => setAbility(e.target.value)}
            disabled={!abilityList.length}>
            {!abilityList.length && <option value="">None</option>}
            {abilityList.some((a) => placed.has(a)) && <optgroup label="Placed and stay">
              {abilityList.filter((a) => placed.has(a)).map((a) => <option key={a} value={a}>{nice(a)}</option>)}
            </optgroup>}
            <optgroup label="Other abilities">
              {abilityList.filter((a) => !placed.has(a)).map((a) => <option key={a} value={a}>{nice(a)}</option>)}
            </optgroup>
          </select></label>
        ) : (
          <label>Time<select value={band} onChange={(e) => setBand(Number(e.target.value))}>
            {data.bands.map((b, i) => <option key={b} value={i}>{b}</option>)}
          </select></label>
        )}
        <label className="rare">Patches<select aria-label="Patches" value={patch} onChange={(e) => setPatch(e.target.value)}>
          <option value="">All patches</option>
          {!current && patch && <option value={patch}>{patch} and later</option>}
          {choices.patches.map((p) => <option key={p} value={p}>{p} and later</option>)}
        </select></label>
        <label className="rare">Line-up<select aria-label="Line-up" value={lineup} onChange={(e) => setLineup(e.target.value)}>
          <option value="">All line-ups</option>
          {!current && lineup && <option value={lineup}>{lineup.split('|').map(nice).join(', ')}</option>}
          {choices.lineups.map((l) => <option key={l.key}
            value={l.key}>{l.agents.map(nice).join(', ')} ({l.rounds} rounds, all patches)</option>)}
        </select></label>
        <button type="button" className="link more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Fewer filters' : `More filters${inUse ? ` (${inUse} in use)` : ''}`}</button>
      </div>

      {data !== published && <p className="small">{filtered
        ? 'Patch and line-up choices use the match files only, without your own rounds.'
        : mode === 'abilities'
          ? 'Your own notes name a place, not an exact spot, so they show in the middle of that place.'
          : 'Your own notes have no guns, so this uses the match files only.'}</p>}
      {filtered && !current && <p className="small">Loading…</p>}
      {current?.error && <p className="small">Could not load patch and line-up choices. <button type="button"
        onClick={() => {
          setLoaded(null);
          setAttempt((n) => n + 1);
        }}>Try again</button></p>}

      <p className="summary" aria-live="polite">
        {!ready || (filtered && current?.error) ? <>Filtered results are unavailable.</> : !enough ? <>Not enough
            data: {who} has {rounds} rounds here, fewer than {data.minRounds}.</>
          : <><b>{who}</b> {mode === 'abilities'
            ? <>used <b>{what}</b></>
            : <>had <b>{what}</b>,</>} in {used} of {rounds} rounds on {g.name} {sideName}, in {usedGames} of {games(
            matches)}.</>}
        {!filtered && span && <span className="dates"> {day(span.from)} to {day(span.to)}, {patches}.</span>}
      </p>

      {mode === 'operator' && ready && !(filtered && current?.error) && (held.length ? <div className="scroll">
        <table className="spending holders">
          <caption>Who holds the Operator on {sideName}, and where they were first seen</caption>
          <thead><tr><th scope="col">Player</th>{data.bands.map((b) => <th key={b} scope="col">{b}</th>)}</tr></thead>
          <tbody>{held.map((h) => <tr key={`${h.player}|${h.agent}`}>
            <th scope="row"><button type="button" className="link" onClick={() => {
              setPlayer(h.player);
              setAgent(h.agent);
            }}>{data.players[h.player] ?? h.player}</button> <span>{nice(h.agent)}, {h.rounds} rounds</span></th>
            {h.bands.map((b, i) => <td key={i}>{b.n
              ? <><b>{pct(b.n, h.rounds)}</b> <span>{b.n} rounds{b.at >= 3 && `, most at ${g.places[b.place].name} (${b.at})`}</span></>
              : <span>Never</span>}</td>)}
          </tr>)}</tbody>
        </table></div> : <p className="small">Nobody held an Operator in 3 or more rounds here.</p>)}

      {enough && ready && !(filtered && current?.error) && top.length > 0 && <SoWhat coach={`${leader || (() => {
        // Their own spawn is no place to plan for.
        const out = top.find(([p]) => g.places[p].kind !== 'spawn'), at = out && `${g.places[out[0]].name}`;
        return !out ? 'They used it only in their own spawn.' : out === top[0] && out[1][0] / rounds >= 0.3
          ? `${at} is the place to plan for: ${out[1][0]} of ${rounds} rounds.`
          : `${out === top[0] ? 'No single place stands out. The most common' : 'Outside their own spawn, the most common place'} is ${at}, in ${out === top[0] ? 'only ' : ''}${out[1][0]} of ${rounds} rounds.`;
      })()} ${team
      === CLOUD9_GC ? 'An opponent can see this too.' : 'Check it before you commit.'}`} />}

      <div className="mapwrap">
        <ViewSwitch view={view} onView={onView} />
        {view === '3d' ? active && <Map3D map={map}
          g={g}
          show={solid}
          onPick={setCell}
          label={`${g.name} in 3D. Taller bars mean more rounds. The places below give the same numbers.`} /> : <svg
          viewBox={`0 0 ${g.cols} ${g.rows}`}
          role="img"
          tabIndex={0}
          onKeyDown={move}
          aria-label={`${g.name} heatmap. Arrow keys move between squares, Escape clears.`}
          aria-describedby="mapview-cell">
          {g.outline.map((c) => <rect key={`o${c}`}
            x={c % g.cols}
            y={Math.floor(c / g.cols)}
            width={1}
            height={1}
            className="floor" />)}
          {enough && [...cells].map(([c, [n]]) => (
            <rect key={c}
              x={c % g.cols}
              y={Math.floor(c / g.cols)}
              width={1}
              height={1}
              fill={heat(max ? n / max : 0)}
              className={`hot${shape.has(c) ? '' : ' off'}${pick?.kind === 'place' && g.near[c] !== pick.id
                ? ' dim'
                : ''}`}
              onClick={() => setCell(c)} />
          ))}
          {g.outline.filter((c) => !cells.has(c) || !enough).map((c) => (
            <rect key={`z${c}`}
              x={c % g.cols}
              y={Math.floor(c / g.cols)}
              width={1}
              height={1}
              fill="transparent"
              onClick={() => setCell(c)} />
          ))}
          {cell !== null && <rect x={(cell % g.cols) + 0.05}
            y={Math.floor(cell / g.cols) + 0.05}
            width={0.9}
            height={0.9}
            className="picked" />}
          {labels.map((p) => <text key={p.name} x={p.x} y={p.y} className={`place ${p.kind}`}>{p.text}</text>)}
        </svg>}
        <div className="legend" aria-hidden={!enough}>
          {enough && max > 0 ? <>
            <span>1</span><span className="ramp"
            style={{
              background: `linear-gradient(90deg, ${[
                0,
                0.33,
                0.66,
                1
              ].map(heat).join(',')})`
            }} /><span>{max} of {rounds} rounds</span>
          </> : <span>{enough ? `Never seen here in ${rounds} rounds.` : 'not enough data'}</span>}
        </div>
      </div>

      {enough && top.length > 0 && <div className="busiest">
        <span>Places:</span>
        {top.map(([p, [n]]) => <button key={p}
          type="button"
          aria-pressed={pick?.kind === 'place' && pick.id === p}
          onClick={() => setPick({ kind: 'place', id: p })}>{g.places[p].name} <b>{n}</b></button>)}
      </div>}
      <p id="mapview-cell" className="cell" aria-live="polite">{pick
        ? pickText(pick)
        : 'Choose a place, click a square, or focus the map and use the arrow keys.'}</p>
      {pick && enough && (proof.length > 0
        ? <div className="proof">
          <h3>The rounds behind this number</h3>
          {proof.map((rs) => <div key={rs[0].game}>
            <h4>{rs[0].attack === data.teams[team] || rs[0].defend === data.teams[team]
              ? `${data.teams[team]} vs ${rs[0].attack === data.teams[team] ? rs[0].defend : rs[0].attack}`
              : `${rs[0].attack} vs ${rs[0].defend}`}{' '}<span>{day(rs[0].date)}, map {rs[0].number}, patch {rs[0].patch}</span>
            </h4>
            <ul>{rs.map((r) => <li key={r.round}><b>Round {r.round}</b> {r.s < 0
              ? `${-r.s} s before it started`
              : `at ${r.s} s`}{r.winner && <span> · {r.winner === data.teams[team] ? 'won' : 'lost'}</span>}</li>)}</ul>
          </div>)}
        </div>
        : (pick.kind === 'cell' ? cells : places).has(pick.id) && <p className="local">{filtered
        ? 'Round lists are not available with these filters.'
        : 'We do not publish the full list of rounds. It opens when you run Peekaboo beside your own copy of the data.'}</p>)}
    </section>
  );
}
