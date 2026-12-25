import { answerText, answerToTry, eligibleAnswers, findAnswers, type AnswersData } from './answers.ts';
import type { Habit } from './cards.ts';
import type { MapData } from './data.ts';

export function Answers({ data, results, habit, detail, onAdd }: { data: MapData; results: AnswersData; habit: Habit; detail: string; onAdd: (detail: string) => void }) {
  const entry = findAnswers(results, habit), answers = eligibleAnswers(entry).filter((a) => a.kind !== 'ability' || data.maps[habit.map]?.places[a.place]);
  return <div className="answers">
    <h4>What other teams did against it</h4>
    {entry?.pooled && <p>Too few rounds against this player, so this also counts other teams with the same habit.</p>}
    {answers.length ? <ul>{answers.map((a, i) => {
      const text = answerToTry(data.maps, habit.map, a), current = detail.trimEnd(), next = `${current}${current ? ' ' : ''}${text}`;
      return <li key={i}><p>{answerText(data.maps, habit.map, a)}</p><button type="button" className="link" disabled={next.length > 300 || detail.includes(text)} title={next.length > 300 ? 'Make room in What to try first.' : detail.includes(text) ? 'Already added.' : undefined} onClick={() => onAdd(next)}>Add to card</button></li>;
    })}</ul> : <p>Not enough data. An answer needs 10 rounds with it and 10 without.</p>}
  </div>;
}