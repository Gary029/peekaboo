// Part of Pe: who stands out.
import type { MapData } from './data.ts';
import { comesBack, standouts, type PlayerFile } from './player-logic.ts';
import { Toy } from './Toy.tsx';

/** Who is the top player, the ace, the clutch player and the unpredictable one. For the coach, or for one player. */
export function Standouts({ data, file, team, ours, onMe }: {
  data: MapData;
  file: PlayerFile;
  team: string;
  ours: boolean;
  onMe: () => void
}) {
  const five = (data.lineup[team] ?? []).filter((p) => file.players[p]).map((id) => ({
    id,
    name: data.players[id] ?? id,
    row: file.players[id]
  }));
  if (!five.length) return null;
  const all = standouts(five), clear = all.filter((x) => x.who), c = file.check, typeOf = (name: string | null) => five.find((p) => p.name === name)?.row.type;
  return <div className="standouts">
    <h3 className="part">Who stands out</h3>
    {!clear.length && <p>Nobody stands out clearly.</p>}
    <ul className="picks">{clear.map((x) => {
      const type = typeOf(x.who), luck = x.key === 'ace' ? c.aces < 0.2 : x.key === 'last' && c.last < 0.2;
      return <li key={x.key}>{type && <Toy kind={type} />}<p className="kind">{x.title}</p><h4>{x.who
        ?? 'Nobody clearly'}</h4><p>{x.text}</p>{x.who && <p>{luck && !ours
        ? 'Good to know, but close to chance. Do not plan around it.'
        : <><b>{ours ? 'Talk about it:' : 'Your plan:'}</b> {ours ? x.talk : x.plan}</>}</p>}</li>;
    })}</ul>
    {clear.length > 0 && clear.length < all.length && <p className="small">Nobody clearly: {all.filter((x) => !x.who).map((x) => x.title.toLowerCase()).join(', ')}.</p>}
    <details>
      <summary>All five players, and how sure this is</summary>
      <div className="wide-table">
        <table>
          <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Rounds</th>
            <th scope="col">Kills minus deaths, in 100 rounds (others)</th>
            <th scope="col">3 or more kills</th>
            <th scope="col">Aces</th>
            <th scope="col">Won as last one alive (others)</th>
            <th scope="col">Same ability, different place (others)</th>
          </tr>
          </thead>
          <tbody>{five.map((p) => <tr key={p.id}>
            <th scope="row">{p.name}</th>
            <td>{p.row.rounds}</td>
            <td>{p.row.net ? `${Math.round(100 * p.row.net.own)} (${Math.round(100 * p.row.net.others)})` : '–'}</td>
            <td>{p.row.big.count}</td>
            <td>{p.row.aces}</td>
            <td>{p.row.last.won} of {p.row.last.tries} ({Math.round(p.row.last.usual)})</td>
            <td>{p.row.varied
              ? `${Math.round(100 * p.row.varied.own)}% (${Math.round(100 * p.row.varied.others)}%)`
              : '–'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="small">This is what happened on all four maps, not a promise. We compared {c.players} players before
        and after one date. Kills minus deaths {comesBack(c.net)}. Having big rounds {comesBack(c.big)}. Who gets the
        aces {comesBack(c.aces)}, and winning as the last one alive {comesBack(c.last)}. Changing ability
        places {comesBack(c.varied)}.</p></details>
    <p className="small">Who gets the aces {comesBack(c.aces)}, and winning as the last one alive {comesBack(c.last)}.
      Do not plan too much around them.</p>
    {ours && <p>Are you one of the players? <button type="button" className="link" onClick={onMe}>Open My page</button>
    </p>}
  </div>;
}
