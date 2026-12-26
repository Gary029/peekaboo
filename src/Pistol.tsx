// Screen: pistol rounds.
import { useState } from 'react';
import type { PistolData } from '../pipeline/pistol.ts';
import type { MatchUp } from './Boo';
import type { Card } from './cards.ts';
import type { MapData } from './data.ts';
import {
  pistolCard,
  pistolCsv,
  pistolSay,
  secondRound,
  useProof,
  useTitle,
  type PistolCheck,
  type Side
} from './pistol-logic.ts';
import { saveFile } from './save-file.ts';
import { SoWhat } from './SoWhat.tsx';
import { Toy } from './Toy.tsx';

const pct = (v: number) => `${Math.round(100 * v)}%`, many = (n: number) => n.toLocaleString('en-GB');

/** The pistol round and the two rounds after it: what they repeat, what comes next, and which rounds to watch. */
export function PistolView({ data, pistol, check, match, onCard }: {
  data: MapData;
  pistol: PistolData;
  check: PistolCheck | null;
  match: MatchUp;
  onCard: (c: Card) => void
}) {
  const [side, setSide] = useState<Side>('attack'), { team, map } = match,
    name = data.teams[team],
    where = data.maps[map].name;
  const s = pistol.sides[`${team}|${map}|${side}`],
    t = pistol.teams[team],
    own = secondRound(pistol, team), { all } = pistol;
  const sites = Object.entries(s?.sites ?? {}).sort((a, b) => a[0].localeCompare(b[0])),
    lost = all.saved.halves + all.bought.halves;
  return <section id="pistol" className="pistol-view" aria-labelledby="pistol-title">
    <Toy kind="pistol" />
    <h2 id="pistol-title">Pistol rounds</h2>
    <p>Rounds 1 and 13, and the two rounds after them. Everyone starts with little money, so one plan can decide several
      rounds.</p>
    <div className="modes" role="group" aria-label="Their side">
      <button type="button" aria-pressed={side === 'attack'} onClick={() => setSide('attack')}>They attack</button>
      <button type="button" aria-pressed={side === 'defend'} onClick={() => setSide('defend')}>They defend</button>
    </div>
    <SoWhat {...pistolSay(data, pistol, check, team, map, side)} />

    <h3 className="part">What {name} repeat</h3>
    {s?.uses.length ? <ol className="habits">{s.uses.slice(0, 6).map((u) =>
      <li key={`${u.player}${u.agent}${u.ability}${u.place}`}>
        <h4>{useTitle(data, map, u)}</h4>
        <div className="bars" aria-hidden="true">
          <div><span style={{ width: pct(u.n / u.pistols) }} /><i>They {u.n} of {u.pistols}</i></div>
          <div className="them"><span style={{ width: pct(u.otherN / u.others) }} /><i>Others {pct(u.otherN
            / u.others)}</i></div>
        </div>
        <p>{useProof(u)}</p>
        <div className="actions">
          <button type="button" onClick={() => onCard(pistolCard(data, map, side, u))}>Practise against it</button>
        </div>
      </li>)}</ol> : <p className="none">{s && s.pistols >= 3
      ? `No clear habit in ${s.pistols} pistol rounds here.`
      : `Not enough data: ${s?.pistols ?? 0} pistol rounds here.`}</p>}
    {check && check.uses.tests > 0 && <p className="small">There are only two pistol rounds on each map, so most habits
      here rest on very few rounds. Treat them as hints. We tested {many(check.uses.tests)} habits like these on later
      matches: seen in {pct(check.uses.before)} of pistol rounds before, {pct(check.uses.next)} in the next one,
      and {pct(check.uses.others)} for other teams.</p>}

    <h3 className="part">What happens next</h3>
    <div className="next">
      <div><h4>If we win the pistol</h4>
        <p><b className="stat">{pct(all.win2 / all.pistols)}</b> of pistol winners also won round two,
          from {many(all.pistols)} halves.</p>
        <p>{own
          ? `${name} saved in ${own.halves
          - own.bought} of ${own.halves} halves after a lost pistol, and bought in ${own.bought}.`
          : `Not enough data for ${name}: ${t?.afterLoss.halves ?? 0} lost pistols.`} All teams saved
          in {pct(all.saved.halves / lost)} of {many(lost)} halves.</p></div>
      <div><h4>If we lose the pistol</h4>
        <table>
          <thead>
          <tr>
            <th scope="col">Round two</th>
            <th scope="col">Won round two</th>
            <th scope="col">Won round three</th>
          </tr>
          </thead>
          <tbody>
          {([['Save', all.saved], ['Buy', all.bought]] as const).map(([l, v]) => <tr key={l}>
            <th scope="row">{l}<small>{many(v.halves)} halves</small></th>
            <td>{pct(v.win2 / v.halves)}</td>
            <td>{pct(v.win3 / v.halves)}</td>
          </tr>)}
          </tbody>
        </table>
        <p>Teams that bought won round two more often. Teams that saved won round three more often.</p></div>
    </div>
    <p className="small">Counted from all teams on all maps. This does not prove which choice is better: a team that
      planted or got kills has more money to buy with. We only see gear, not the choice: "Buy" means the five players
      together had more than 8,000 credits of gear in round two, and "Save" means less.</p>

    <h3 className="part">Their results</h3>
    {t && <p>{name} won {t.won} of {t.pistols} pistol rounds on all maps{s
      ? `, and ${s.won} of ${s.pistols} here when they ${side}`
      : ''}.{sites.length > 0 && ` Plants here: ${sites.map(([k, n]) => `${k} ${n}`).join(', ')}.`}</p>}
    {check && check.sites.tests > 0 && side === 'attack' && sites.length > 0 && <p className="small">Do not stack a site
      because of this. Teams planted at the same site as in their last pistol plant {pct(check.sites.same)} of the time,
      and other teams chose that site just as often ({pct(check.sites.others)}).</p>}
    {s && s.watch.length > 0 && <details>
      <summary>Latest rounds to watch ({s.watch.length})</summary>
      <ul className="rounds">{s.watch.map((r) =>
        <li key={`${r.date}${r.foe}${r.number}${r.round}`}>{r.date} against {r.foe}, map {r.number},
          round {r.round}: {r.won ? 'won' : 'lost'}</li>)}</ul>
      <button type="button"
        className="link"
        onClick={() => saveFile(`peekaboo-pistols-${name}-${where}-${side}.csv`.replaceAll(' ', '-').replaceAll(
          ':',
          ''
        ).toLowerCase(), pistolCsv(data, s, team, map, side), 'text/csv')}>Save these rounds as a list
      </button>
    </details>}
  </section>;
}
