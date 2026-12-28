// First thing on the first screen: one habit, its spot, our answer, and a button to practise it.
import { nice, type Habit } from './cards.ts';
import type { MapData } from './data.ts';
import { lastLine, type LastMatch } from './last-match.ts';
import { splitDo } from './match-plan.ts';
import { MiniKey, MiniMap } from './MiniMap.tsx';
import type { Orders } from './player-side.ts';
import { siteIn } from './sites.ts';

const pct = (v: number) => Math.round(100 * v);
/** The first call of the plan that answers one of these habits, with the coach's own words when they changed it. */
export const firstAnswer = (o: Orders | null, habits: Habit[]) => {
  for (const [i, c] of (o?.calls ?? []).entries()) {
    const habit = habits.find((h) => h.id === c.habit);
    if (habit) return { n: i + 1, habit, we: splitDo(c.detail)[0] };
  }
  return null;
};

export function OneHabit({ data, name, answer: { n, habit: h, we }, last, onTrain, onPlan, onShow }: {
  data: MapData; name: string; /** What their latest match says about it. */ last?: LastMatch; answer: NonNullable<ReturnType<typeof firstAnswer>>; onTrain: () => void; onPlan: () => void; onShow: (h: Habit) => void
}) {
  const g = data.maps[h.map], to = h.side === 'defend' ? siteIn(we) : null;
  return <section className="one-habit" aria-labelledby="one-habit">
    <div className="text">
      <h3 id="one-habit">{data.players[h.player] ?? h.player} uses {nice(h.ability)} at {g.places[h.place].name} in {h.n} of {h.rounds} rounds</h3>
      <p>{name}, when they {h.side === 'attack' ? 'attack' : 'defend'}: {pct(h.n / h.rounds)}%. Others on {nice(h.agent)}: {pct(h.usual)}%.{last && ` ${lastLine(last)}`}</p>
      <p className="ours"><b>Our answer, call {n}:</b> {we}</p>
      <div className="actions"><button type="button" className="main" onClick={onTrain}>Train it with Boo</button>
        <button type="button" onClick={onPlan}>See the match plan</button></div>
    </div>
    <button type="button" className="map" aria-label="Open this place on the map" onClick={() => onShow(h)}><MiniMap g={g} place={h.place} to={to} /><MiniKey to={to} /></button>
  </section>;
}
