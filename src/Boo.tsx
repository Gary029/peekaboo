// Screen: Spot it, the rounds where a player broke their own pattern.
import { useEffect, useRef, useState } from 'react';
import { nice, type Card } from './cards.ts';
import { type MapData, type WatchData, type WatchRound } from './data.ts';
import { BooSurprises, Operator } from './BooSurprises.tsx';
import { SoWhat } from './SoWhat.tsx';
import { booAnswer } from './so-what.ts';
import { watchCsv } from './exports.ts';
import { saveFile } from './save-file.ts';
import type { SurprisesData } from '../pipeline/surprise-types.ts';

export type MatchUp = { team: string; map: string };
export type Spot = MatchUp & { side: string; player: string; agent: string; ability: string; place: number };
const pct = (v: number) => `${Math.round(v * 100)}%`;
export const day = (iso: string) => new Date(`${iso}T00:00Z`).toLocaleDateString(
  'en-GB',
  { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }
);
const when = (t: number) => (t < 0 ? `${-t} s before the round started` : `${t} s into the round`);
const rarity = (v: number) => (v < 0.01 ? 'under 1%' : `about ${pct(v)}`);
const SORTS = { rare: 'Most unusual', turn: 'Biggest turn', new: 'Newest' };
export type GearCheck = {
  timeSurprises: { tests: number; back: number };
  gunSurprises: { tests: number; back: number }
};
const checked = (s: { tests: number; back: number }) => s.tests < 15 ? 'too few cases to say' : `${pct(s.back
  / s.tests)} of ${s.tests.toLocaleString('en-GB')} cases`;

export function watchText(d: MapData, map: string, r: WatchRound) {
  const place = (i: number) => d.maps[map].places[i].name;
  return {
    title: `${d.players[r.player] ?? r.player}: ${nice(r.ability)} from ${place(r.place)}`,
    before: `${r.own} of ${r.uses} times in ${r.games} other ${r.games === 1
      ? 'match'
      : 'matches'}. Usually from ${place(r.usual)} (${pct(r.usualShare)}).`,
  };
}

/** A first answer to practise. The numbers stay out of the text: the plan only remembers which round it is about. */
export function answer(d: MapData, map: string, r: WatchRound): Card {
  const who = d.players[r.player] ?? r.player, where = d.maps[map].places[r.place].name;
  return {
    kind: 'rehearse',
    habit: r.id,
    title: `If ${who} uses ${nice(r.ability)} from ${where}`.slice(0, 80),
    detail: `Watch the round once together. Agree who calls it and what we do next. Then play it three times from ${where}, and go back to our normal plan.`
  };
}

/** The Boo meter: one more bar each time the play is half as likely. */
const boos = (chance: number) => Math.max(1, Math.min(5, Math.floor(-Math.log2(chance)) - 2));
const Meter = ({ chance }: { chance: number }) => <span className="meter"
  role="img"
  aria-label={`Boo meter ${boos(chance)} of 5`}>{[1, 2, 3, 4, 5].map((i) => <i key={i}
  className={i <= boos(chance) ? 'on' : ''} />)}</span>;

/** The side's chance of winning through the round. Boo pops up where the unusual play happened. */
function Heartbeat({ r, team }: { r: WatchRound; team: string }) {
  const W = 600,
    H = 200,
    L = 56,
    R = 12,
    T = 34,
    B = 28,
    from = Math.min(0, r.t),
    to = Math.max(r.line.at(-1)![0], r.t + 1);
  const x = (t: number) => L + ((t - from) / (to - from)) * (W - L - R), y = (v: number) => T + (1 - v) * (H - T - B);
  let path = `M${x(from)},${y(r.line[0][1])}`;
  r.line.forEach(([t, v]) => { path += `H${x(t)}V${y(v)}`; });
  const at = y(r.line.filter(([t]) => t <= Math.max(0, r.t)).at(-1)![1]),
    px = x(r.t),
    ticks = (to < 40 ? [0, 10, 20, 30] : [0, 30, 60, 90, 120]).filter((t) => t <= to);
  return (
    <svg className="heartbeat"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${team}'s chance of winning started at ${pct(r.line[0][1])}. The round was ${r.won
        ? 'won'
        : 'lost'}.`}>
      {[0, 0.5, 1].map((v) => <g key={v}>
        <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" />
        <text x={L - 8} y={y(v)} className="axis end">{pct(v)}</text>
      </g>)}
      {ticks.map((t) => <text key={t} x={x(t)} y={H - 8} className="axis mid">{t} s</text>)}
      <path d={path} className="beat" />
      <line x1={px} x2={px} y1={at} y2={T - 8} className="pop" />
      <circle cx={px} cy={at} r={6} className="dot" />
      <text x={Math.min(W - 40, Math.max(L + 18, px))} y={16} className="boo-word">Boo!</text>
    </svg>
  );
}

export function BooView({ data, watch, surprises, gearCheck, match, onShow, onPractise, onScore }: {
  data: MapData;
  watch: WatchData;
  surprises: SurprisesData;
  gearCheck: GearCheck | null;
  match: MatchUp;
  onShow: (s: Spot) => void;
  onPractise: (c: Card) => void;
  onScore: (n: number) => void;
}) {
  const [sort, setSort] = useState<keyof typeof SORTS>('rare'), [picked, setPicked] = useState('');
  const [group, setGroup] = useState<'place' | 'time' | 'gun'>('place');
  const { team, map } = match, name = data.teams[team], where = data.maps[map].name;
  const list = [...watch.lists[`${team}|${map}`] ?? []].sort((a, b) => (sort === 'new'
    ? b.date.localeCompare(a.date)
    : sort === 'turn' ? Math.abs(b.turn.by) - Math.abs(a.turn.by) : 0)); // the file is already in the first order
  const r = list.find((x) => x.id === picked) ?? list[0];
  const extra = surprises.lists[`${team}|${map}`] ?? [],
    groups = (['place', 'time', 'gun'] as const).filter((g) => g === 'place' ? list.length : extra.some((x) => x.kind
      === g));
  const active = groups.includes(group) ? group : groups[0],
    score = active === 'place' ? r?.chance : extra.find((x) => x.kind === active)?.chance;
  useEffect(() => onScore(score === undefined ? 0 : Math.min(5, -Math.log2(score))), [score, onScore]);
  const t = r && watchText(data, map, r), detail = useRef<HTMLDivElement>(null);
  // On a phone the details sit under the list, so bring them into view.
  const choose = (id: string) => {
    setPicked(id);
    if (matchMedia('(max-width: 760px)').matches) requestAnimationFrame(() => detail.current?.scrollIntoView());
  };
  return (
    <section id="boo" className="boo-view" aria-labelledby="boo-title">
      <h2 id="boo-title">Spot it</h2>
      <p>Pe knows the usual plan. These are the rounds where one player broke it. Unusual does not mean good: watch the
        round, then decide. Each player has at most three here, so you see more than one of them.</p>
      <div className="modes" role="group" aria-label="Surprise type">{groups.map((g) => <button key={g}
        type="button"
        className={active === g ? 'selected' : ''}
        aria-pressed={active === g}
        onClick={() => setGroup(g)}>{g === 'place' ? 'Unusual place' : g === 'time'
        ? 'Unusual time'
        : 'Unusual gun'}</button>)}</div>
      {active && active !== 'place' ? <BooSurprises data={data}
        surprises={surprises}
        match={match}
        kind={active}
        onShow={onShow}
        onPractise={onPractise} /> : <>
        <div className="filters">
          <label>Order<select value={sort}
            onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>{Object.entries(SORTS).map(([k, v]) =>
            <option key={k} value={k}>{v}</option>)}</select></label>
          {list.length > 0 && <button type="button"
            className="link"
            onClick={() => saveFile(
              `peekaboo-rounds-${name}-${where}.csv`.replaceAll(' ', '-').toLowerCase(),
              watchCsv(data, watch, team, map),
              'text/csv'
            )}>Save these {list.length} rounds as a list</button>}
        </div>
        {!r || !t ? <p className="none">Not enough data to call anything unusual for {name} on {where}. Boo needs at
            least 15 earlier uses of an ability by a player in the latest line-up.</p>
          : <div className="watch">
            <ol>{list.map((x) => {
              const w = watchText(data, map, x);
              return <li key={x.id}>
                <button type="button" aria-pressed={x.id === r.id} onClick={() => choose(x.id)}>
                  <b>{w.title}</b><span>vs {x.foe}, {day(x.date)}, round {x.round}</span><Meter chance={x.chance} />
                </button>
              </li>;
            })}</ol>
            <div className="round" ref={detail}>
              <h3>{t.title}</h3>
              <SoWhat {...booAnswer(data, map, r)} />
              <p>{name} vs {r.foe}, {day(r.date)}. Map {r.number} ({where}), round {r.round}, {when(r.t)}. {name} {r.won
                ? 'won'
                : 'lost'} the round on {r.side === 'attack' ? 'attack' : 'defence'}.</p>
              <dl>
                <div>
                  <dt>How unusual</dt>
                  <dd>{rarity(r.chance)} <Meter chance={r.chance} /></dd>
                  <p>Used here {t.before} Other teams: {r.others < 0.01 ? 'under 1%' : pct(r.others)}.</p></div>
                <div>
                  <dt>Biggest turn</dt>
                  <dd>{r.turn.by
                    ? `${r.turn.by > 0 ? '+' : '−'}${Math.round(Math.abs(r.turn.by) * 100)} points`
                    : 'None'}</dd>
                  <p>{r.turn.by
                    ? `${r.turn.t} s into the round, in ${name}'s chance of winning. We cannot say this play caused it.`
                    : 'No kill or plant before the end.'}</p></div>
              </dl>
              <Heartbeat r={r} team={name} />
              <p className="small">{name}'s chance of winning, from players alive and the spike, counted over every
                round in the data.{r.also.length > 0
                  && ` The same play came back in round ${r.also.join(', ')} of this match.`}</p>
              <div className="actions">
                <button type="button" className="main" onClick={() => onPractise(answer(data, map, r))}>Practise an
                  answer
                </button>
                <button type="button"
                  onClick={() => onShow({
                    team,
                    map,
                    side: r.side,
                    player: r.player,
                    agent: r.agent,
                    ability: r.ability,
                    place: r.place
                  })}>See it on the map
                </button>
              </div>
            </div>
          </div>}
      </>}
      {active === 'time' && <Operator cases={surprises.operator[`${team}|${map}`] ?? []} data={data} />}
      {gearCheck && active && active !== 'place' && <p className="small">Do they come back? An unusual {active} came
        back in the player's next match in {checked(active === 'time'
          ? gearCheck.timeSurprises
          : gearCheck.gunSurprises)}.</p>}
    </section>
  );
}
