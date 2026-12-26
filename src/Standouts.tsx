import { useState } from 'react';
import type { MapData } from './data.ts';
import { comesBack, forPlayer, standouts, type PlayerFile } from './player-logic.ts';
import { Toy } from './Toy.tsx';

/** Who is the top player, the ace, the clutch player and the unpredictable one. For the coach, or for one player. */
export function Standouts({ data, file, team, ours }: { data: MapData; file: PlayerFile; team: string; ours: boolean }) {
  const [forWho, setForWho] = useState<'coach' | 'player'>('coach'), [chosen, setChosen] = useState('');
  const five = (data.lineup[team] ?? []).filter((p) => file.players[p]).map((id) => ({ id, name: data.players[id] ?? id, row: file.players[id] }));
  if (!five.length) return null;
  const c = file.check, me = five.find((p) => p.id === chosen) ?? five[0], mine = ours && forWho === 'player', say = forPlayer(me.row), typeOf = (name: string | null) => five.find((p) => p.name === name)?.row.type;
  return <div className="standouts">
    <h3 className="part">Who stands out</h3>
    {ours && <div className="modes" role="group" aria-label="Who reads this">
      <button type="button" aria-pressed={!mine} onClick={() => setForWho('coach')}>For the coach</button>
      <button type="button" aria-pressed={mine} onClick={() => setForWho('player')}>For a player</button>
    </div>}
    {mine ? <>
      <div className="tokens" role="group" aria-label="Player">{five.map((p) => <button key={p.id} type="button" className="wide" aria-pressed={p.id === me.id} onClick={() => setChosen(p.id)}>{p.name}</button>)}</div>
      <div className="one-player">{me.row.type && <Toy key={me.id} kind={me.row.type} />}<div><h4>{me.name}</h4>
        {say ? <><p><b className="tag">Keep it</b> {say.good}</p><p><b className="tag">Look at this</b> {say.next}</p></> : <p>Not enough rounds yet: {me.row.rounds}.</p>}
        <p className="small">From {me.row.rounds} rounds in {me.row.matches} matches. This is about rounds, not about how good you are.</p></div></div>
    </> : <>
      <ul className="picks">{standouts(five).map((x) => { const type = typeOf(x.who); return <li key={x.key}>{type && <Toy kind={type} />}<p className="kind">{x.title}</p><h4>{x.who ?? 'Nobody clearly'}</h4><p>{x.text}</p>{x.who && <p><b>{ours ? 'Talk about it:' : 'Your plan:'}</b> {ours ? x.talk : x.plan}</p>}</li>; })}</ul>
      <details><summary>All five players</summary><div className="wide-table"><table><thead><tr><th scope="col">Player</th><th scope="col">Rounds</th><th scope="col">Kills minus deaths, in 100 rounds (others)</th><th scope="col">3 or more kills</th><th scope="col">Aces</th><th scope="col">Won as last one alive (others)</th><th scope="col">Same ability, different place (others)</th></tr></thead>
        <tbody>{five.map((p) => <tr key={p.id}><th scope="row">{p.name}</th><td>{p.row.rounds}</td><td>{p.row.net ? `${Math.round(100 * p.row.net.own)} (${Math.round(100 * p.row.net.others)})` : '–'}</td><td>{p.row.big.count}</td><td>{p.row.aces}</td><td>{p.row.last.won} of {p.row.last.tries} ({Math.round(p.row.last.usual)})</td><td>{p.row.varied ? `${Math.round(100 * p.row.varied.own)}% (${Math.round(100 * p.row.varied.others)}%)` : '–'}</td></tr>)}</tbody></table></div></details>
    </>}
    <p className="small">This is what happened on all four maps, not a promise. We compared {c.players} players before and after one date. Kills minus deaths {comesBack(c.net)}. Having big rounds {comesBack(c.big)}. Who gets the aces {comesBack(c.aces)}, and winning as the last one alive {comesBack(c.last)}. Changing ability places {comesBack(c.varied)}.</p>
  </div>;
}
