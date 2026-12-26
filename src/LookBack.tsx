// Part of Pe: "Would this have helped?" on a past match.
import { nice } from './cards.ts';
import { few } from './last-match.ts';
import { type LookBackFile, type Verdict } from './look-back-logic.ts';

const rounds = (n: number) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'round' : 'rounds'}`;
const pct = (v: number) => `${Math.round(100 * v)}%`;
const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(
  'en-GB',
  { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }
);
const CLASS: Record<Verdict, string> = { 'Came back': 'came', 'Did not': 'missed', 'Not tested': 'untested' };
const count = (n: number, of: number, word: string) => `${n} of ${of} ${word}`;

/** Would this have helped? The opponent's latest match on this map, next to what Peekaboo would have listed the day before. */
export function LookBack({ file, team, map, name, mapName }: {
  file: LookBackFile;
  team: string;
  map: string;
  name: string;
  mapName: string
}) {
  const e = file.entries[`${team}|${map}`];
  if (!e) return null;
  const words = e.habits.map((h) => h.word),
    came = words.filter((w) => w === 'Came back').length,
    missed = words.filter((w) => w === 'Did not').length,
    untested = words.length - came - missed;
  return (
    <section className="lookback" aria-labelledby="lookback-title">
      <h3 className="part" id="lookback-title">Would this have helped?</h3>
      <p>{name}'s latest match on {mapName} was on {longDate(e.date)}. We listed the habits Peekaboo knew the day
        before, and looked at what the players then did.</p>
      {e.habits.length === 0
        ? <p className="lookback-empty">Peekaboo had nothing clear to say before this match.</p>
        : <>
          <p className="lookback-sum"><b>{count(came, e.habits.length, 'came back')}.</b> {missed} did not{untested > 0
            ? `, ${untested} not tested`
            : ''}. One match is a small test, so read the misses too.</p>
          <details className="more">
            <summary>Show {e.habits.length === 1 ? 'the habit' : `all ${e.habits.length} habits`}</summary>
            <ol className="lookback-rows">
              {e.habits.map((h, i) => {
                const word = words[i];
                return (
                  <li key={`${h.side}|${h.player}|${h.ability}|${h.place}`}>
                    <h4>{h.player}: {nice(h.ability)} from {h.place} <span>{nice(h.agent)}, {h.side === 'attack'
                      ? 'attack'
                      : 'defence'}</span></h4>
                    <div className="lookback-pair">
                      <p><span>Before:</span> {h.before.uses} of {rounds(h.before.rounds)} <small>{pct(h.before.uses
                        / h.before.rounds)}, in {h.before.seen} of {h.before.matches} {h.before.matches === 1
                        ? 'match'
                        : 'matches'}</small></p>
                      <p><span>In the match:</span> {h.after
                        ? <>{few(h.after.uses)} of {rounds(h.after.rounds)}{' '}<small>{h.after.rounds < file.minAfter
                          ? 'not enough data'
                          : h.after.uses !== null && pct(h.after.uses / h.after.rounds)}</small></>
                        : <small>did not play {nice(h.agent)} on {h.side === 'attack' ? 'attack' : 'defence'}</small>}
                      </p>
                    </div>
                    <p className="small">Other teams before: {pct(h.others)} of {rounds(h.othersRounds)}.</p>
                    <p className={`lookback-word ${CLASS[word]}`}>{word}</p>
                  </li>);
              })}
            </ol>
            <p className="small">Came back: the share in the match was closer to what the player did before than to what
              other teams did. Not tested: the player did not play that agent on that side, or played
              under {file.minAfter} rounds of it.</p></details>
        </>}
    </section>
  );
}
