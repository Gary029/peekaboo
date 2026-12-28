// Screen: Know it, what an opponent usually does and what we give away.
import { useMemo, useState, type ReactNode } from 'react';
import { advice } from './advice.ts';
import type { MatchUp } from './Boo';
import { draft, findHabits, nice, proof, type Card, type Habit } from './cards.ts';
import { CLOUD9_GC, type MapData, type UsualCheck, type UsualData, type UsualPerson, type WatchData } from './data.ts';
import { Agree } from './Agree.tsx';
import { Bars } from './Bars.tsx';
import { SoWhat } from './SoWhat.tsx';
import { peAnswer, spendingAnswer } from './so-what.ts';
import { typeOf } from './agent-types.ts';
import { Playstyle } from './Playstyle.tsx';
import type { PlayerFile } from './player-logic.ts';
import { Standouts } from './Standouts.tsx';
import { Toy } from './Toy.tsx';
import type { StyleCheck, StyleFile } from './style-labels.ts';
import { Spending } from './Spending.tsx';
import { LookBack } from './LookBack.tsx';
import { lastLine } from './last-match.ts';
import type { LookBackFile } from './look-back-logic.ts';
import type { Check } from './Plan';
import type { LiveData } from '../pipeline/live.ts';
import { FirstLook } from './FirstLook.tsx';
import { OurLoss, ourLoss } from './OurLoss.tsx';
import { firstAnswer, OneHabit } from './OneHabit.tsx';
import type { Orders } from './player-side.ts';
import { worth } from './usual.ts';
import type { SpendingData } from '../pipeline/spending.ts';
import { agentName, usualCard, usualId, usualProof, usualTitle } from './usual.ts';

const pct = (v: number) => Math.round(100 * v);
/** The clearest few stay open. The rest is one tap away. */
const FIRST = 2;
const Few = ({ items, one, many }: { items: ReactNode[]; one: string; many: string }) => <>
  <ol className="habits">{items.slice(0, FIRST)}</ol>
  {items.length > FIRST && <details className="more">
    <summary>{items.length - FIRST} more {items.length - FIRST === 1 ? one : many}</summary>
    <ol className="habits">{items.slice(FIRST)}</ol>
  </details>}
</>;

/** Pe repeats what a team repeats: what the opponent usually does, and what an opponent would learn about us. */
export function PeView({
  standing,
  styles,
  stylesCheck,
  data,
  watch,
  usual,
  check,
  habitCheck,
  spending,
  lookBack,
  match,
  onShow,
  onCard,
  onMe,
  onPlan,
  onTrain,
  orders,
  live
}: {
  /** The match plan as it is now, so the first screen shows the same answer. */
  orders: Orders | null;
  onTrain: () => void;
  live: LiveData;
  onPlan: () => void;
  onMe: () => void;
  standing: PlayerFile | null;
  lookBack?: LookBackFile | null;
  styles: StyleFile | null;
  stylesCheck: StyleCheck | null;
  habitCheck: Check | null;
  data: MapData;
  watch: WatchData;
  usual: UsualData;
  check: UsualCheck | null;
  spending: SpendingData;
  match: MatchUp;
  onShow: (h: Habit) => void;
  onCard: (c: Card) => void
}) {
  const [ours, setOurs] = useState(false), { map } = match,
    team = ours ? CLOUD9_GC : match.team,
    name = data.teams[team],
    g = data.maps[map];
  const habits = useMemo(() => findHabits(data, team, map).sort((a, b) => worth(b, lookBack?.last[b.id]) - worth(a, lookBack?.last[a.id])), [data, team, map, lookBack]),
    u = usual[`${team}|${map}`],
    // What was missing in the last match goes below what was still there.
    people = [...u?.people ?? []].sort((a, b) => Number(b.last?.back ?? true) - Number(a.last?.back ?? true)),
    planted = u?.sites[0]?.rounds ?? 0;
  const known = (['attack', 'defend'] as const).some((s) => (data.rounds[`${team}|${map}|${s}`]?.[0] ?? 0) > 0);
  const label = ours ? 'Us' : 'They',
    say = peAnswer(data, ours, habits, people, lookBack?.last),
    entry = lookBack?.entries[`${team}|${map}`],
    loss = ours ? null : ourLoss(entry, live.meetings[team], map),
    answer = ours || orders?.team !== team || orders.map !== map ? null : firstAnswer(orders, habits),
    money = ours ? null : spendingAnswer(spending, team, map, name);
  const person = (p: UsualPerson) => (
    <li key={usualId(team, map, p)} className={p.kind === 'op' ? 'with-toy' : undefined}>
      {p.kind === 'op' && <Toy kind="sniper" />}
      <h4>{usualTitle(data, p)}</h4>
      <Bars us={label} share={p.n / p.rounds} usual={p.usual} />
      <p>{usualProof(p)}{p.last && <><br />{lastLine(p.last)}</>}</p>
      {!ours && <div className="actions">
        <button type="button" onClick={() => onCard(usualCard(data, team, map, p))}>Practise an answer</button>
      </div>}
    </li>);
  const ability = (h: Habit) => {
    const w = ours ? watch.wins[h.id] : undefined, a = w && advice(...w.with);
    return (
      <li key={h.id}>
        <h4>{data.players[h.player] ?? h.player}: {nice(h.ability)} from {g.places[h.place].name}</h4>
        <Bars us={label} share={h.n / h.rounds} usual={h.usual} />
        <p title={proof(data, h)}>{h.n} of {h.rounds} rounds, {h.games} of {h.played} matches.{lookBack?.last[h.id] && <><br />{lastLine(lookBack.last[h.id])}</>}</p>
        {w && a && <p><b className="tag">{a.word}</b> Won {w.with[0]} of {w.with[1]} rounds with it,
          and {w.without[0]} of {w.without[1]} without. {a.why}</p>}
        <div className="actions">
          <button type="button" onClick={() => onCard(draft(data, ours ? 'hide' : 'stop', h))}>{ours
            ? 'Put it on the Hide card'
            : 'Practise an answer'}</button>
          <button type="button" onClick={() => onShow(h)}>See it on the map</button>
        </div>
      </li>);
  };
  return (
    <section id="pe" className="pe-view" aria-labelledby="pe-title">
      {answer && <OneHabit data={data} name={name} answer={answer} last={lookBack?.last[answer.habit.id]} onTrain={onTrain} onPlan={onPlan} onShow={onShow} />}
      <h2 id="pe-title">Know it</h2>
      <div className="modes" role="group" aria-label="Whose habits">
        <button type="button" aria-pressed={!ours} onClick={() => setOurs(false)}>What they usually do</button>
        <button type="button" aria-pressed={ours} onClick={() => setOurs(true)}>What we give away</button>
      </div>
      <p>{ours
        ? `What an opponent would learn about Cloud9 GC on ${g.name}.`
        : `What ${name}${name.endsWith('s') ? "'" : "'s"} players repeat on ${g.name}, and other teams do less.`} The clearest come first in each
        group.</p>
      {loss && entry && <OurLoss file={lookBack!} entry={entry} game={loss} name={name} mapName={g.name} onPlan={onPlan} />}
      {say && !answer && <SoWhat {...say} />}
      {people.length + habits.length === 0 && <p className="none">{!known ? `We have no rounds of ${ours ? 'ours' : 'theirs'} on ${g.name} yet, so there is nothing to show. Add your own notes under Add matches.` : <>No clear habit found for {name} on {g.name}. That can
        mean too few rounds, new players, or that they play like everyone else.</>}</p>}
      {!ours && people.length + habits.length === 0 && <FirstLook data={data} live={live} team={team} map={map} onShow={onShow} />}
      {people.length > 0 && <><h3 className="part">Players</h3><Few items={people.map(person)}
        one="player habit"
        many="player habits" /></>}
      {habits.length > 0 && <><h3 className="part">Abilities</h3><Few items={habits.map(ability)}
        one="ability habit"
        many="ability habits" /></>}
      {!ours && <div className="actions next"><button type="button" className={loss || answer ? undefined : 'main'} onClick={onPlan}>Next: make the match plan</button></div>}
      <details className="more"><summary>{ours ? 'Our players, our playstyle' : 'Their players, their playstyle, and our test on the last match'}</summary>
      {standing && <Standouts data={data} file={standing} team={team} ours={ours} onMe={onMe} />}
      {styles && <Playstyle data={data}
        team={team}
        map={map}
        file={styles}
        check={stylesCheck}
        types={u?.types}
        ours={ours} />}
      {!ours && lookBack && <LookBack file={lookBack} team={team} map={map} name={name} mapName={g.name} />}
      </details>
      {ours && <p className="small">Keep, disguise or change is only a starting idea. There are too few rounds to prove
        that a habit wins or loses.</p>}
      <details className="more">
        <summary>More numbers: money, agents, spike plants and how we tested the habits</summary>
        <Spending data={spending} team={team} map={map} name={name} answer={money} />
        {u && u.matches > 0 && <><h3 className="part">Agents</h3>
          <ul className="sites">{u.agents.slice(0, 8).map(([a, n]) => <li key={a} className="agent">{typeOf(a) && <Toy
            kind={typeOf(a)!}
            small />}<b>{agentName(a)}</b> {typeOf(a)} <span>{n} of {u.matches} {u.matches === 1
            ? 'match'
            : 'matches'}</span></li>)}</ul>
          {check && <p className="small">On average {check.agents.same} of 5 agents come back the next time a team plays
            the same map. Two different teams share {check.agents.others}.</p>}</>}
        {planted > 0 && u && <><h3 className="part">Spike plants</h3>
          <ul className="sites">{[...u.sites].sort((a, b) => a.what.localeCompare(b.what)).map((s) => <li key={s.what}>
            <b>{s.what}</b> {s.n} of {s.rounds} <span>others {pct(s.usual)}%</span></li>)}
            {(['fast', 'middle', 'slow'] as const).map((k) => {
              const s = u.pace.find((x) => x.what === k);
              return s && <li key={k}><b>{{
                fast: 'Before 35 s',
                middle: '35 to 65 s',
                slow: 'After 65 s'
              }[k]}</b> {s.n} of {s.rounds} <span>others {pct(s.usual)}%</span></li>;
            })}</ul>
          <p className="small">For background only. Past sites and speed told us almost nothing about the next match, so
            do not stack a site because of this.</p></>}
        {habitCheck && <Agree check={habitCheck} />}
        {check && <p className="small">Do habits come back? We looked at {check.first.tests + check.stand.tests
          + check.op.tests} player habits picked this way and counted them in the next match. First
          fights: {pct(check.first.before)}% before, {pct(check.first.next)}% next time, {pct(check.first.others)}% for
          others. Starting places: {pct(check.stand.before)}%, {pct(check.stand.next)}% and {pct(check.stand.others)}%.
          Operator: {pct(check.op.before)}%, {pct(check.op.next)}% and {pct(check.op.others)}%.</p>}
      </details>
    </section>
  );
}
