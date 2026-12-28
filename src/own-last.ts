// A coach's own newer match also counts as "the last match": the published file cannot know it.
import type { BotTeam } from './bots.ts';
import { findHabits } from './cards.ts';
import type { MapData } from './data.ts';
import { lastMatch, MIN_LAST, type LastMatch } from './last-match.ts';

/** The published last matches, with the coach's own match where it is newer. `published` gives the usual share, without the own rounds. */
export function ownLast(published: MapData, own: BotTeam[], last: Record<string, LastMatch>): Record<string, LastMatch> {
  const out = { ...last }, spots = new Set(own.filter((o) => published.teams[o.team]).map((o) => `${o.team}|${o.map}`));
  for (const spot of spots) {
    const [team, map] = spot.split('|'), all = own.filter((o) => o.team === team && o.map === map);
    for (const h of findHabits(published, team, map)) {
      const was = last[h.id]?.date ?? '';
      // Which agent the player had does not depend on the side.
      const mine = all.flatMap((o) => o.matches.map((m) => ({ date: m.date, side: o.side, of: (m.samples ?? []).filter((s) => s.player === h.player) })))
        .filter((m) => m.of.length && m.date > was).sort((a, b) => b.date.localeCompare(a.date));
      if (!mine.length) continue;
      const now = mine[0].of[0].agent, day = mine.find((m) => m.side === h.side && m.of.some((s) => s.agent === h.agent)
        && new Set(m.of.map((s) => s.round)).size >= MIN_LAST);
      let l = out[h.id];
      if (day) {
        const rounds = new Set(day.of.map((s) => s.round)), used = new Set(day.of.filter((s) => s.uses.some((u) => u.ability === h.ability
          && published.maps[map].near[u.cell] === h.place)).map((s) => s.round));
        // Their own file, so a small count needs no hiding.
        l = { ...lastMatch(day.date, used.size, rounds.size, h.n / h.rounds, h.usual), n: used.size };
      }
      if (l) out[h.id] = now === h.agent ? l : { ...l, now: { agent: now, date: mine[0].date } };
    }
  }
  return out;
}
