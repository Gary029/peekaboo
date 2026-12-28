// Screen: add your own matches, and see how often Peekaboo was right in them.
import { useMemo, useState } from 'react';
import { Bars } from './Bars';
import { nice } from './cards.ts';
import type { BotTeam } from './bots.ts';
import type { MapData } from './data.ts';
import type { LiveData } from '../pipeline/live.ts';
import type { ModelCheck } from './Live.tsx';
import { checkHabits, checkSites } from './own-check.ts';
import { COLUMNS, joinFiles, readRounds, type Note } from './own-rounds.ts';
import { sideName } from './round.ts';
import type { SiteModel } from './site-model.ts';

const pct = (v: number) => `${Math.round(100 * v)}%`,
  many = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`,
  FEW = 30;
const EXAMPLE = `${import.meta.env.BASE_URL}example-rounds.csv`;
const count = (teams: BotTeam[]) => teams.reduce((n, x) => n + x.matches.reduce((m, y) => m + y.rounds, 0), 0);
type Loaded = { own: BotTeam[]; notes: Note[] };

/** A coach adds new matches here, and Peekaboo shows how often it was right in them. */
export function AddMatches({ published, live, model, check, mine, saved, text: before, onOwn, onShow }: {
  published: MapData;
  live: LiveData;
  model: SiteModel | null;
  check: ModelCheck | null;
  mine: Loaded;
  saved: boolean;
  /** The files added before, as one text. */ text: string;
  onOwn: (text: string) => boolean;
  /** Opens the habits of this team on this map. */ onShow: (team: string, map: string) => void
}) {
  const [see, setSee] = useState<BotTeam | null>(null);
  const [say, setSay] = useState(''), [example, setExample] = useState<Loaded | null>(null),
    shown = example ?? (mine.notes.length ? mine : null);
  const add = async (file?: File) => {
    if (!file) return;
    try {
      const text = await file.text(), teams = readRounds(text, published), all = joinFiles(before, text);
      // Both files must also fit together. The line number would be of the two as one, so it is left out.
      try { readRounds(all, published); } catch (e) { throw new Error(`This file does not fit with the files before: ${(e instanceof Error ? e.message : '').replace(/^Line \d+: /, '')}`); }
      const kept = onOwn(all);
      setExample(null);
      setSee(teams[0] ?? null);
      setSay(`Added ${count(teams)} rounds for ${[
        ...new Set(teams.map((x) => `${x.name
        ?? published.teams[x.team]} on ${published.maps[x.map].name} ${sideName(x.side)}`))
      ].join(', ')}.${before ? ` With the files before, you now have ${count(readRounds(all, published))} rounds.` : ''} ${kept ? 'They stay in this browser.' : 'This browser could not keep them for next time.'}`);
    } catch (e) { setSay(e instanceof Error ? e.message : 'That file could not be read.'); }
  };
  const tryIt = async () => {
    try {
      const r = await fetch(EXAMPLE);
      if (!r.ok) throw new Error();
      const notes: Note[] = [], own = readRounds(await r.text(), published, notes);
      setExample({ own, notes });
      setSay('This is the example. It is not saved and not counted anywhere.');
    } catch { setSay('The example could not be loaded. Check the connection and try again.'); }
  };
  return <section id="add" aria-labelledby="add-title">
    <h2 id="add-title">Add your matches</h2>
    <p>Add a scrim or a new match. It counts in the habits, the calls, the map and the bots, and Peekaboo checks itself:
      was it right this time?</p>
    <div className="actions">
      <label className="file go">Choose a CSV file<input type="file"
        accept=".csv,text/csv,text/plain"
        onChange={(e) => {
          void add(e.target.files?.[0]);
          e.target.value = '';
        }} /></label>
      {example ? <button type="button" onClick={() => {
        setExample(null);
        setSay('');
      }}>Close the example</button> : <button type="button" onClick={() => void tryIt()}>Try the example</button>}
      {saved && <button type="button" onClick={() => {
        onOwn('');
        setSee(null);
        setSay('Your own rounds are removed.');
      }}>Remove all my rounds</button>}
      {see && saved && !example && <button type="button" onClick={() => onShow(see.team, see.map)}>See {see.name ?? published.teams[see.team]} on {published.maps[see.map].name}</button>}
    </div>
    <p className="say" role="status">{say}</p>
    {shown && <Result key={example ? 'example' : 'mine'}
      published={published}
      live={live}
      model={model}
      check={check}
      got={shown}
      made={!!example} />}
    <details className="more">
      <summary>How to write the file</summary>
      <p>Use a spreadsheet and save it as CSV, one line per note: where a player was at which second, and the ability if
        they used one. <a href={EXAMPLE} download>Download the example</a> with made-up rounds and change it.</p>
      <p>Columns: {COLUMNS.join(', ')}. For Lotus and Pearl also add patch, such as 13.08, because their layout
        changed.</p>
      <p><b>To check Boo</b>, also add planted: the site and the second, such as "A 38". One line per round is enough.
        Boo also uses where the attackers stood, if you noted it at most 5 seconds before. If you can, add died: write
        yes when the player died there, for both teams.</p>
      <p>A player counts only in rounds where you noted them, so also note rounds without an ability. Do not add
        official matches that Peekaboo already has, or they count twice and the check is not fair. For a second match on
        the same day, write the other team as "Name 2".</p>
      <p>You can add one file after another: the rounds are counted together, and the same line twice counts
        once. Made a mistake? Correct the file and add it again: a player's round that is already here is replaced.</p>
      <p>The file stays in this browser, but a card you save in a plan is saved with that plan. A team that is not in
        Peekaboo yet becomes a new opponent.</p>
    </details>
    <details className="more">
      <summary>For many matches: GRID files</summary>
      <p>With the GRID match files, somebody with the code can run <code>npm run add:data</code>. It reads the new
        files, counts everything again, trains Boo's model again and repeats every test. Your CSV file does not train
        the model, it only tests it.</p>
    </details>
  </section>;
}

function Result({ published: d, live, model, check, got, made }: {
  published: MapData;
  live: LiveData;
  model: SiteModel | null;
  check: ModelCheck | null;
  got: Loaded;
  made: boolean
}) {
  const sites = useMemo(() => checkSites(got.notes, d, model, live.signs, live.stand), [got, d, model, live]),
    habits = useMemo(() => checkHabits(d, got.own), [got, d]);
  const tested = habits.filter((h) => h.word !== 'Not tested'),
    came = tested.filter((h) => h.word === 'Came back').length,
    usual = model ? (check?.stand?.boo ?? check?.model)?.right : (check?.stand?.open ?? check?.counts)?.right;
  return <div className="own-check">
    <h3 className="part">Was Peekaboo right?</h3>
    {made && <p className="small"><b>Made-up rounds.</b> The score only shows how the check works.</p>}
    <div className="my-cards">
      <article><h3>Boo: which site?</h3>
        {!sites.rounds.length ? <p>Not checked yet. Boo needs rounds with a noted plant: add the "planted" column, such
          as "A 38".</p> : <>
          <h4>{sites.named ? `Right in ${sites.right} of ${many(sites.named, 'answer')}` : 'Boo named no site'}</h4>
          {sites.named > 0 && usual && <><Bars us="Here"
            them="Our test"
            share={sites.right / sites.named}
            usual={usual} /><p className="small">In our own test on {check!.matches} later matches, {pct(usual)} of the
            named sites were right.</p></>}
          <p>{many(sites.rounds.length, 'round')} with a plant. Boo was asked at 15, 25, 35 and 45 seconds, and saw only
            what you noted before that second.</p>
          <p className="small">Still open: {sites.open} times. No sign yet: {sites.blind} times.{sites.named > 0
            && sites.named < FEW && ` Under ${FEW} answers, so this can be luck.`}</p></>}
      </article>
      <article><h3>Pe: did the habits come back?</h3>
        {!habits.length ? <p>Nothing to check. Peekaboo had no habits for this team on this map before.</p> : <>
          <h4>{tested.length ? `${came} of ${tested.length} came back` : 'Not enough rounds yet'}</h4>
          <p>Peekaboo listed {many(habits.length, 'habit')} before these rounds.{habits.length > tested.length
            && ` ${habits.length
            - tested.length} not tested: under 5 noted rounds with that agent on that side.`}</p></>}
      </article>
    </div>
    {sites.rounds.length > 0 && <details className="more">
      <summary>Every round Boo was asked about</summary>
      <div className="scroll">
        <table>
          <thead>
          <tr>
            <th scope="col">Round</th>
            <th scope="col">Spike</th>
            <th scope="col">What Boo said</th>
          </tr>
          </thead>
          <tbody>{sites.rounds.map((r) => <tr key={r.id}>
            <th scope="row">{r.attackers}, round {r.round}<small>{d.maps[r.map].name}, {r.date}</small></th>
            <td>{r.plant[0]} at {r.plant[1]} s</td>
            <td>{r.said.length
              ? r.said.map((s) => <span key={s.t}
                className={`said ${s.site ? (s.right ? 'came' : 'missed') : 'untested'}`}>{s.t} s: {s.site
                ? `${s.site} ${pct(s.share)}, ${s.right ? 'right' : 'wrong'}`
                : s.seen ? 'still open' : 'no sign yet'}</span>)
              : 'Planted before 15 seconds, so Boo was not asked.'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>}
    {tested.length > 0 && <details className="more">
      <summary>Every habit</summary>
      <div className="scroll">
        <table>
          <thead>
          <tr>
            <th scope="col">Habit</th>
            <th scope="col">Before</th>
            <th scope="col">In your rounds</th>
            <th scope="col">Result</th>
          </tr>
          </thead>
          <tbody>{habits.map(({ habit: h, after, word }) => <tr key={h.id}>
            <th scope="row">{d.players[h.player]
              ?? h.player}: {nice(h.ability)} from {d.maps[h.map].places[h.place].name}<small>{d.maps[h.map].name}, {sideName(
              h.side as 'attack' | 'defend')}</small></th>
            <td>{h.n} of {h.rounds}</td>
            <td>{after ? `${after.uses} of ${after.rounds}` : 'not played'}</td>
            <td>{word}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>}
  </div>;
}
