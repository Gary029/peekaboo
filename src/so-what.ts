// The plain answer on top of each screen. Always from the counts below it, never a promise.
import type { tryMany } from './round.ts';
import { nice, type Habit } from './cards.ts';
import type { MapData, UsualPerson, WatchRound } from './data.ts';
import type { LastMatch } from './last-match.ts';
import { howOften, worth } from './usual.ts';
import type { SpendingData } from '../pipeline/spending.ts';

export type Answer = { coach: string; player?: string };
const who = (d: MapData, p: string) => d.players[p] ?? p,
  sideName = (s: string) => (s === 'attack' ? 'attack' : 'defence'),
  pct = (n: number, of: number) => `${Math.round((100 * n) / of)}%`;

/** The habit and the player line to plan around first. What was missing in the last match weighs less, as in the match plan. */
export const firstOf = (habits: Habit[], people: UsualPerson[], last: Record<string, LastMatch> = {}) => ({
  h: [...habits].sort((a, b) => worth(b, last[b.id]) - worth(a, last[a.id]))[0] as Habit | undefined,
  // A player line that was missing last time never comes first while another one is still there.
  p: [...people].sort((a, b) => Number(b.last?.back ?? true) - Number(a.last?.back ?? true) || worth(b) - worth(a))[0] as UsualPerson | undefined
});
const GONE = ' It was missing in their last match, so check it early.';

export function peAnswer(d: MapData, ours: boolean, habits: Habit[], people: UsualPerson[], last: Record<string, LastMatch> = {}): Answer | null {
  const { h, p } = firstOf(habits, people, last);
  if (!h && !p) return null;
  const place = h && d.maps[h.map].places[h.place].name;
  if (ours) return {
    coach: h ? `Our clearest tell is ${who(
      d,
      h.player
    )}'s ${nice(h.ability)} from ${place} on ${sideName(h.side)} (${pct(
      h.n,
      h.rounds
    )} of rounds). Decide: keep it, disguise it or change it.` : `${who(
      d,
      p!.player
    )} is our easiest player to read. Decide if we change that.`,
    player: 'If the card names you, prepare a second version before the match.'
  };
  const person = p && {
    first: `${who(
      d,
      p.player
    )} ${howOften(p)} takes the first fight on ${sideName(p.side)}. Never meet them alone.`,
    op: `${who(
      d,
      p.player
    )} ${howOften(p)} has the Operator on ${sideName(p.side)}. Ask where they are before you cross a long view.`,
    stand: `${who(d, p.player)} ${howOften(p)} starts at ${p.what} on ${sideName(p.side)}. Agree who checks it.`
  }[p.kind];
  return {
    coach: h ? `Plan around one thing first: ${who(
      d,
      h.player
    )}'s ${nice(h.ability)} from ${place} on ${sideName(h.side)} (${pct(h.n, h.rounds)} of rounds, others ${Math.round(
      100 * h.usual)}%).${last[h.id] && !last[h.id].back ? GONE : ''}` : `No ability stands out. Plan around ${who(d, p!.player)} first.`,
    player: person && `${person}${p!.last && !p!.last.back ? GONE : ''}`
  };
}

export function booAnswer(d: MapData, map: string, r: WatchRound): Answer {
  const name = who(d, r.player), back = r.also.length > 0;
  return {
    coach: `Watch round ${r.round} against ${r.foe} from ${r.t < 0 ? 'the buy phase' : `${Math.floor(r.t
      / 60)}:${String(Math.floor(r.t % 60)).padStart(2, '0')} into the round`}. ${back
      ? 'They did it more than once in that match, so prepare one answer.'
      : 'They did it once, so do not change the whole plan. Agree one answer.'}`,
    player: `If ${name} shows up at ${d.maps[map].places[r.place].name}, call it at once and do not chase alone.`
  };
}

export function spendingAnswer(data: SpendingData, team: string, map: string, name: string): string | null {
  const e = data[`${team}|${map}`]?.team;
  if (!e || e.afterLoss < 15) return null;
  const low = e.bands.low.afterLoss + e.bands.part.afterLoss;
  return low / e.afterLoss >= 0.5
    ? `After a lost round, ${name} were short of full gear ${pct(
      low,
      e.afterLoss
    )} of the time. Expect a cheap round: keep your distance and do not give them your guns.`
    : `After a lost round, ${name} still had full gear ${pct(
      e.bands.full.afterLoss,
      e.afterLoss
    )} of the time. Do not expect an easy round.`;
}

export function botsAnswer(
  m: ReturnType<typeof tryMany>,
  sites: string[],
  place: (i: number) => string,
  side: string,
  total: number,
  /** Their known set-ups at a site, so the bots and the match plan do not tell two stories. */ known: (site: string) => string = () => ''
): Answer {
  const most = m.at.indexOf(Math.max(...m.at)),
    least = m.at.indexOf(Math.min(...m.at)),
    flat = m.at[most] - m.at[least] < 0.5,
    away = m.at.reduce((a, b) => a + b, 0) < 0.6 * total;
  return {
    coach: away
      ? `Most of them were still between the sites at 20 seconds, so this does not show an empty site yet. Watch a few rounds and see where they go.`
      : flat ? `They spread evenly, so no site is clearly emptier. Choose by your own strengths.` : side === 'defend'
        ? `${sites[least]} had the fewest defenders at 20 seconds (${m.at[least].toFixed(1)} of ${total}) and ${sites[most]} the most (${m.at[most].toFixed(
          1)}). That is the bots' set-up, not a site to choose by itself: the match plan looks at how attacks there ended. The bots do not react to you. ${known(sites[least])}`.trim()
        : `Most of them were near ${sites[most]} at 20 seconds (${m.at[most].toFixed(1)} of ${total}). Check that your plan sees them there early.`,
    player: m.rounds && m.where
      ? `The first meeting is most often near ${place(m.where[0])}, about ${Math.round(m.first)} seconds in. Be ready there, with a teammate close.`
      : 'This plan rarely meets anyone in the first 40 seconds.'
  };
}
