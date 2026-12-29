// Parts of the practice round: which matches the bots learn from, and the agent and play style of each bot.
import { useMemo, useState } from 'react';
import { day } from './Boo';
import { type Bot, type BotTeam, type League, type Typical } from './bots.ts';
import { nice } from './cards.ts';
import { type MapData } from './data.ts';
import { ENOUGH, STYLES, type Picks, type Style } from './round.ts';

/** Which matches the bots learn from: a date range, then single matches. */
export function useMatches(t: BotTeam) {
  const dates = t.matches.map((m) => m.date).sort(), [from, setFrom] = useState(''), [to, setTo] = useState(''), [off, setOff] = useState<Set<string>>(
    new Set());
  const inside = t.matches.filter((m) => (!from || m.date >= from) && (!to || m.date <= to)),
    on = useMemo(() => inside.filter((m) => !off.has(m.id)), [t, from, to, off]);
  return {
    all: t.matches,
    inside,
    on,
    from,
    to,
    off,
    first: dates[0],
    last: dates.at(-1),
    setFrom,
    setTo,
    toggle: (id: string) => setOff((o) => {
      const n = new Set(o);
      if (!n.delete(id)) n.add(id);
      return n;
    }),
    only: (id: string) => {
      setFrom('');
      setTo('');
      setOff(new Set(t.matches.map((m) => m.id).filter((x) => x !== id)));
    },
    every: () => setOff(new Set())
  };
}

export function Matches({ name, m }: { name: string; m: ReturnType<typeof useMatches> }) {
  const rounds = m.on.reduce((n, x) => n + x.rounds, 0);
  return <details className="matches">
    <summary>{name}: {m.on.length} of {m.all.length} {m.all.length === 1
      ? 'match'
      : 'matches'}, {rounds} rounds
    </summary>
    <div className="filters">
      <label>From<input type="date"
        value={m.from}
        min={m.first}
        max={m.last}
        onChange={(e) => m.setFrom(e.target.value)} /></label>
      <label>To<input type="date"
        value={m.to}
        min={m.first}
        max={m.last}
        onChange={(e) => m.setTo(e.target.value)} /></label>
    </div>
    <ul>{m.inside.map((x) => <li key={x.id}><label><input type="checkbox"
      checked={!m.off.has(x.id)}
      onChange={() => m.toggle(x.id)} /> {day(x.date)}, vs {x.foe} ({x.rounds} rounds{x.id.startsWith('own|')
      ? ', yours'
      : ''})</label>{m.all.length > 1 && <button type="button"
        className="link"
        aria-label={`Only the match on ${day(x.date)} vs ${x.foe}`}
        onClick={() => m.only(x.id)}>Only this one</button>}</li>)}</ul>
    {m.off.size > 0 && <button type="button" className="link" onClick={m.every}>Use all matches again</button>}
    {!m.inside.length && <p className="small">No matches between these dates.</p>}
  </details>;
}

/** Agent and play style for each bot. */
export function Players({ name, data, team, bots, picks, typical, league, onChange, onReset }: {
  name: string;
  data: MapData;
  team: BotTeam;
  bots: Bot[];
  picks: Picks;
  typical: Typical;
  league: League;
  onChange: (p: string, to: Picks[string]) => void;
  onReset: () => void
}) {
  const own = (p: string) => {
    const m = new Map<string, number>();
    for (const x of team.matches) {
      const l = x.players[p];
      if (l) m.set(l.agent, (m.get(l.agent) ?? 0) + l.rounds);
    }
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const free = Object.keys(typical.uses).filter((a) => league[a]?.rounds >= ENOUGH).sort();
  return <details className="players">
    <summary>Change agents and play styles: {name}</summary>
    {bots.map((b) => {
      const mine = own(b.player), who = data.players[b.player] ?? b.player;
      return <div key={b.player} className="filters" role="group" aria-label={who}>
        <label>{who}<select value={b.agent} onChange={(e) => onChange(b.player, { agent: e.target.value })}>
          <optgroup label="Their own rounds">{mine.map(([a, n]) => <option key={a}
            value={a}>{nice(a)} ({n} rounds)</option>)}</optgroup>
          <optgroup label="Like any player of the agent">{free.filter((a) => !mine.some(([x]) => x === a)).map((a) =>
            <option key={a} value={a}>{nice(a)}</option>)}</optgroup>
        </select></label>
        <label>Play style<select value={picks[b.player]?.style ?? 'normal'}
          onChange={(e) => onChange(
            b.player,
            { style: e.target.value as Style }
          )}>{Object.entries(STYLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>;
    })}
    <p className="small">Play styles are Peekaboo's own settings for "what if", not something from the match data. They
      change where a bot walks, not which abilities it uses.</p>
    {bots.some((b) => picks[b.player]) && <button type="button" className="link" onClick={onReset}>Back to the real
      players</button>}
  </details>;
}
