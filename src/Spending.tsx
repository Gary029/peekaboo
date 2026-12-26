// Part of Pe: how much gear a team has.
import { SoWhat } from './SoWhat.tsx';
import { BANDS, MIN_SPENDING_ROUNDS, type SpendingData } from '../pipeline/spending.ts';

const labels = {
  low: ['Low', 'under 10,000'],
  part: ['Part', '10,000 to 18,999'],
  full: ['Full', '19,000 or more']
} as const;
const Cell = ({ n, of, others, all }: { n: number; of: number; others: number; all: number }) => of
< MIN_SPENDING_ROUNDS
  ? <td>not enough data <span>{of} {of === 1 ? 'round' : 'rounds'}</span></td>
  : <td><b>{Math.round(100 * n / of)}%</b> <span>{n} of {of}, others {all < MIN_SPENDING_ROUNDS
    ? 'unknown'
    : `${Math.round(100 * others / all)}%`}</span></td>;

/** How much gear a team has when the buy phase ends. Keyed by `team|map`, the IDs used in map.json. */
export function Spending({ data, team, map, name, answer }: {
  answer?: string | null;
  data: SpendingData;
  team: string;
  map: string;
  name: string
}) {
  const entry = data[`${team}|${map}`];
  if (!entry || !entry.team.rounds) return null;
  const { team: us, others } = entry;
  return <><h3 className="part">Team spending</h3>
    <p>What {name}'s gear was worth when the buy phase ended. Pistol rounds are left out.</p>
    {answer && <SoWhat coach={answer} />}
    <table className="spending">
      <thead>
      <tr>
        <th scope="col">Gear</th>
        <th scope="col">How often</th>
        <th scope="col">Rounds won</th>
        <th scope="col">After a lost round</th>
      </tr>
      </thead>
      <tbody>{BANDS.map((k) => {
        const a = us.bands[k], b = others.bands[k];
        return <tr key={k}>
          <th scope="row">{labels[k][0]} <span>{labels[k][1]}</span></th>
          <Cell n={a.rounds} of={us.rounds} others={b.rounds} all={others.rounds} />
          <Cell n={a.wins} of={a.rounds} others={b.wins} all={b.rounds} />
          <Cell n={a.afterLoss} of={us.afterLoss} others={b.afterLoss} all={others.afterLoss} />
        </tr>;
      })}</tbody>
    </table>
  </>;
}
