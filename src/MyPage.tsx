// Screen: My page, for one of our players.
import { typeOf } from './agent-types.ts';
import { AskBoo } from './AskBoo.tsx';
import { Bars } from './Bars.tsx';
import { nice, proof, type Habit } from './cards.ts';
import type { LiveData } from '../pipeline/live.ts';
import type { SpikeData } from '../pipeline/spike-types.ts';
import type { MapData, UsualData } from './data.ts';
import { myPage } from './my-page.ts';
import { forPlayer, type PlayerFile } from './player-logic.ts';
import { stays, waitsThere, wayWords, type Orders } from './player-side.ts';
import { MiniMap } from './MiniMap.tsx';
import { siteIn } from './sites.ts';
import { SpotList } from './Spots.tsx';
import { Toy } from './Toy.tsx';
import { usualProof, usualTitle } from './usual.ts';

/** For one of our players: four short answers, and nothing about who is better. */
/** On your own page your job is about you. */
const forMe = (x: string, name = ' ') => x.replaceAll(`${name} uses `, 'You use ').replaceAll(`before ${name} goes in`, 'before you go in');
export function MyPageView({ data, usual, orders, standing, live, spike, me, onMe, onShow, onTrain }: {
  data: MapData;
  usual: UsualData;
  orders: Orders | null;
  standing: PlayerFile | null;
  live: LiveData;
  spike: SpikeData | null;
  me: string;
  onMe: (player: string) => void;
  onShow: (h: Habit) => void;
  onTrain: () => void
}) {
  if (!orders) return null;
  const page = myPage(data, usual, orders, me, live),
    row = standing?.players[me],
    say = row ? forPlayer(row) : null,
    name = data.teams[orders.team],
    where = data.maps[orders.map].name;
  const kind = (agent: string | null) => (agent ? typeOf(agent) : null), mine = page && kind(page.job.agent);
  return <section id="me" className="me-view" aria-labelledby="me-title">
    <h2 id="me-title">My page</h2>
    {!page ? <><p>For the players of Cloud9's Game Changers team (2026 matches). Who are you?</p>
        <ul className="who-am-i">{orders.jobs.map((j) => {
          const t = kind(j.agent);
          return <li key={j.player}>
            <button type="button" onClick={() => onMe(j.player)}>{t && <Toy kind={t} />}<b>{j.name}</b>{j.agent &&
              <span>{nice(j.agent)}</span>}</button>
          </li>;
        })}</ul>
      </>
      : <>
        <div className="tokens" role="group" aria-label="Who are you?">{orders.jobs.map((j) => <button key={j.player}
          type="button"
          className="wide"
          aria-pressed={j.player === me}
          onClick={() => onMe(j.player)}>{j.name}</button>)}</div>
        <div className="my-job">{mine && <Toy key={me} kind={mine} />}
          <div><h3>My job</h3><p className="big-line">{page.job.text}</p>
            <p className="small">{page.job.name}{page.job.agent && `, ${nice(page.job.agent)}`},
              against {name} on {where}. Your coach can change it in the match plan.</p></div>
        </div>
        {orders.calls.some((_, i) => orders.spots?.some((s) => s.call === i && s.player === me)) && <div className="my-cards one"><article><h3>My spots</h3>
          {orders.calls.map((_, i) => ({ i, l: (orders.spots ?? []).filter((s) => s.call === i && s.player === me) })).filter((x) => x.l.length)
            .map((x) => <div key={x.i}><h4>Call {x.i + 1}</h4><SpotList g={data.maps[orders.map]} spots={x.l} /></div>)}</article></div>}
        {orders.ways?.some((w) => w.call >= 0) && <div className="my-cards one"><article><h3>Our way in</h3>
          {orders.ways.map((w) => <div key={w.call} className="my-way"><div className="mini"><MiniMap g={data.maps[orders.map]} to={w.site} way={w.line} /></div>
            <h4>Call {w.call + 1}: {w.site}</h4><p>{w.names.join(', then ')}.</p>
            <p>{stays(orders, me, w.call) ? `${orders.calls[w.call]?.detail.match(/first\. (\S+) there\?/)?.[1] ? `Is ${orders.calls[w.call].detail.match(/first\. (\S+) there\?/)![1]} at ${stays(orders, me, w.call)}? Then stay and watch, while the others go this way. If not, go with them.` : `Not you: you watch ${stays(orders, me, w.call)} while the others go this way.`} ${waitsThere(data, live, orders, stays(orders, me, w.call)!)}` : wayWords(orders, me, w.call)}</p>
            {orders.careful?.[w.call] ? <p className="danger"><b>Careful:</b> {forMe(orders.careful[w.call], orders.jobs.find((j) => j.player === me)?.name)}</p> : orders.onWays?.[w.call] && <p className="small">{orders.onWays[w.call]}</p>}</div>)}</article></div>}
        <AskBoo data={data} live={live} orders={orders} spike={spike} me={me} />
        <div className="my-cards one">
          <article><h3>Who I watch</h3>
            {page.watch ? <>{page.watch.habit && <div className="mini"><MiniMap g={data.maps[orders.map]} place={page.watch.habit.place} to={page.watch.habit.side === 'defend' ? siteIn(page.watch.we) : null}
                way={page.watch.habit.side === 'defend' ? orders.ways?.find((w) => w.call + 1 === page.watch!.call)?.line : undefined} /></div>}<h4>{page.watch.title}</h4><p>{page.watch.we.replace(`${page.job.name} (${nice(page.job.agent ?? '')}) leads.`, 'You lead.')}</p>{page.watch.ifNot && <p><b>If it does not
                come:</b> {page.watch.ifNot}</p>}
                {page.watch.proof && <details>
                  <summary>The numbers</summary>
                  <p className="small">{page.watch.proof}</p></details>}
                {page.watch.habit && <div className="actions">
                  <button type="button" onClick={() => onShow(page.watch!.habit!)}>See it on the map</button>
                </div>}</>
              : <p>There is no call against {name} here yet. Ask your coach.</p>}</article>
        </div>
        <details className="fold"><summary>What they can read about me</summary><div className="my-cards one"><article>
            {page.tells.map((h) => <div key={h.id} className="tell">
              <h4>{nice(h.ability)} from {data.maps[orders.map].places[h.place].name}, {h.side === 'attack'
                ? 'attack'
                : 'defence'}</h4><Bars us="You" share={h.n / h.rounds} usual={h.usual} />
              <details>
                <summary>The numbers</summary>
                <p className="small">{proof(data, h)}</p></details>
            </div>)}
            {!page.tells.length && page.person && <div className="tell"><h4>{usualTitle(data, page.person)}</h4>
              <Bars us="You" share={page.person.n / page.person.rounds} usual={page.person.usual} />
              <details>
                <summary>The numbers</summary>
                <p className="small">{usualProof(page.person)}</p></details>
            </div>}
            {!page.tells.length && !page.person && <p>Nothing clear on {where}. Good: keep it that way.</p>}
            {page.tells[0] && <div className="actions">
              <button type="button" onClick={() => onShow(page.tells[0])}>See it on the map</button>
            </div>}</article></div></details>
        <details className="fold"><summary>One thing to practise</summary><div className="my-cards one">
          <article><p>{page.practise.what}</p>
            <p className="small">{page.practise.done}</p>
            <div className="actions">
              <button type="button" className="main" onClick={onTrain}>Practise your job with Boo</button>
            </div>
          </article>
        </div></details>
        {say && row && <details className="fold"><summary>From your past rounds</summary><div className="my-job note">
          <div><p><b className="tag">Keep it</b> {say.good}</p><p><b className="tag">Look
            at this</b> {say.next}</p><p className="small">From {row.rounds} rounds in {row.matches} matches, on all
            four maps. This is about rounds, not about how good you are.</p></div>
        </div></details>}
        <p className="small">The counts are real. What to do about them is our suggestion, so talk to your coach
          first.</p>
      </>}
  </section>;
}
