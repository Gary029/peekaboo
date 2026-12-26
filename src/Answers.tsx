// Part of Eka: what other teams did against a habit.
import { answerText, answerToTry, didBetter, eligibleAnswers, findAnswers, type AnswersData } from './answers.ts';
import type { Habit } from './cards.ts';
import { WE } from './match-plan.ts';
import type { MapData } from './data.ts';

export function Answers({ data, results, habit, detail, onAdd }: {
  data: MapData;
  results: AnswersData;
  habit: Habit;
  detail: string;
  onAdd: (detail: string) => void
}) {
  const entry = findAnswers(results, habit),
    answers = eligibleAnswers(entry).filter((a) => a.kind !== 'ability' || data.maps[habit.map]?.places[a.place]);
  return <div className="answers">
    {entry?.pooled && <p>Too few rounds against this player, so this also counts other teams with the same habit.</p>}
    {answers.length > 0 && !answers.some(didBetter) && <p><b>Nothing clear here.</b> Teams did not win more often with
      these, so use your own idea.</p>}
    {answers.length ? <ul>{answers.map((a, i) => {
      const text = answerToTry(data.maps, habit.map, a),
        current = detail.trimEnd(),
        next = `${current}${current ? ' ' : ''}${text}`;
      return <li key={i}><p>{!didBetter(a) && <b className="tag">No better</b>} {answerText(data.maps, habit.map, a)}</p>
        {didBetter(a) && <button type="button"
          className="link"
          disabled={next.length > WE || detail.includes(text)}
          title={next.length > WE ? 'Make room in We do first.' : detail.includes(text) ? 'Already added.' : undefined}
          onClick={() => onAdd(next)}>Add to card
        </button>}
      </li>;
    })}</ul> : <p>Not enough data. An answer needs 10 rounds with it and 10 without.</p>}
  </div>;
}
