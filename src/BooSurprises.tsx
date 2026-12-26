// Part of Boo: unusual times and unusual guns.
import { kindOf } from './gun-kinds.ts';
import { Toy } from './Toy.tsx';
import type { OperatorCase, Sample, Surprise, SurprisesData } from '../pipeline/surprise-types.ts';
import { day, type MatchUp, type Spot } from './Boo.tsx';
import { nice, type Card } from './cards.ts';
import type { MapData } from './data.ts';
import { surpriseChoice, surprisePercent } from './surprise-text.ts';

const bandName = (t: number) => t < 15 ? '0-15 s' : t < 30 ? '15-30 s' : t < 60 ? '30-60 s' : 'later';
const share = (s: Sample, unit = 'uses') => s.total < 15
  ? `not enough data (${s.total} ${unit})`
  : `${s.n} of ${s.total} ${unit} (${surprisePercent(s.n / s.total)})`;

function practise(d: MapData, r: Surprise): Card {
  const who = d.players[r.player] ?? r.player;
  return {
    kind: 'rehearse',
    habit: r.id,
    title: `If ${who} surprises us with ${nice(r.kind === 'time' ? r.ability! : r.gun!)}`.slice(0, 80),
    detail: 'Watch the round once together. Agree who calls it and what we do next, then practise the answer three times.'
  };
}

export function Operator({ cases, data }: { cases: OperatorCase[]; data: MapData }) {
  if (!cases.length) return <p className="small">Too few rounds with an Operator to say whether it changes a player's
    timing.</p>;
  return <section><h3>Timing with the Operator</h3><p>First ability uses while carrying an Operator compared with uses
    without one; this is not evidence that the gun caused the difference.</p>
    <ul className="habits">{cases.map((c) => <li key={`${c.side}|${c.player}|${c.agent}|${c.ability}`}>
      <b>{data.players[c.player] ?? c.player}: {nice(c.ability)} ({c.side === 'attack'
        ? 'attack'
        : 'defence'}, {c.band})</b>
      <div>With Operator: {share(c.with, 'first uses')}. Without: {share(c.without, 'first uses')}.</div>
    </li>)}</ul>
  </section>;
}

export function BooSurprises({ data, surprises, match, kind, onShow, onPractise }: {
  data: MapData;
  surprises: SurprisesData;
  match: MatchUp;
  kind: 'time' | 'gun';
  onShow: (s: Spot) => void;
  onPractise: (c: Card) => void
}) {
  const { team, map } = match,
    list = (surprises.lists[`${team}|${map}`] ?? []).filter((r) => r.kind === kind),
    name = data.teams[team];
  return <>
    <p>{kind === 'time'
      ? 'A player used an ability for the first time in the round much earlier or later than usual.'
      : 'A player had a gun they rarely buy when the team had full gear. We know they had it, not that they used it.'}</p>
    {!list.length ? <p className="none">Not enough data to call a {kind} surprise
      for {name} on {data.maps[map].name}.</p> : <ul className="habits">{list.map((r) => {
      const gun = kind === 'gun' ? kindOf(r.gun!) : null;
      return <li key={r.id} className={gun ? 'with-toy' : undefined}>
        {gun && <Toy kind={gun} />}
        <h3>{data.players[r.player] ?? r.player}: {kind === 'time'
          ? `${nice(r.ability!)} at ${Math.round(r.t!)} s`
          : `had ${/^[aeiou]/.test(r.gun!) ? 'an' : 'a'} ${nice(r.gun!)}`}</h3>
        <p>{name} vs {r.foe}, {day(r.date)}, map {r.number}, round {r.round}, {r.side === 'attack'
          ? 'attack'
          : 'defence'}{r.won === null ? '.' : r.won ? ', won.' : ', lost.'}</p>
        <p><b>{r.own.n} of {r.own.total} times</b> in {r.games} other {r.games === 1 ? 'match' : 'matches'}{kind
          === 'time' && ` at ${surpriseChoice(bandName(r.t!))}`.replace('at after', 'after')}. Usually {kind === 'time'
          ? surpriseChoice(r.usual.what)
          : nice(r.usual.what)} ({surprisePercent(r.usual.n / r.usual.total)}). Other teams: {r.others.total < 15
          ? 'not enough data'
          : surprisePercent(r.others.n / r.others.total)}.</p>
        {kind === 'time' && !!r.carried?.length && <p>Had with them: {r.carried.map(nice).join(', ')}.</p>}
        <div className="actions">
          <button type="button" className="main" onClick={() => onPractise(practise(data, r))}>Practise an answer
          </button>
          {kind === 'time' && r.place !== null && <button type="button"
            onClick={() => onShow({
              team,
              map,
              side: r.side,
              player: r.player,
              agent: r.agent,
              ability: r.ability!,
              place: r.place!
            })}>See it on the map</button>}</div>
      </li>;
    })}</ul>}
  </>;
}
