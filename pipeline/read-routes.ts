// Reads where players walked from the private route extracts.
import { readLines } from './read-series.ts';

/** Where each player stood in one round: `[seconds, x, y, seconds, x, y, ...]` by player. Times are after the buy phase. */
export type Tracks = { game: string; session: number; round: number; tracks: Record<string, number[]> };

/* eslint-disable @typescript-eslint/no-explicit-any -- GRID events are large, loosely shaped JSON */
/** Keeps a position about once a second, up to `until` seconds. GRID sends one with most events, not at a steady rate. */
export async function readRoutes(lines: AsyncIterable<string>, until = 60): Promise<Tracks[]> {
  const out = new Map<string, Tracks>();
  let session = 0, live: Tracks | null = null, liveAt = 0;
  for await (const line of lines) {
    // Most lines after the first minute are not needed, and reading them is the slow part.
    const marks = /"type":"(?:grid-started-feed|series-!started-game|game-!?started-round|round-ended-freezetime|team-won-round)"/.test(
      line);
    if (!marks && (!live || !liveAt || !line.includes('"position"'))) continue;
    const at = Date.parse(/"occurredAt":"([^"]+)"/.exec(line)?.[1] ?? '');
    if (!marks && at - liveAt > until * 1000) continue;
    for (const e of JSON.parse(line).events as any[]) {
      const { type, actor, target } = e;
      if (type === 'grid-started-feed') {
        session++;
        live = null;
      } else if (type === 'series-!started-game') {
        for (const [k, r] of out) if (r.game === target.id && r.session === session) out.delete(k);
        live = null;
      } else if (type === 'game-started-round' || type === 'game-!started-round') {
        const round = Number(String(target.id).split('-').at(-1)), key = `${session}|${actor.id}|${round}`;
        out.delete(key);
        live = null;
        liveAt = 0;
        if (type === 'game-started-round') out.set(
          key,
          (live = { game: actor.id, session: Math.max(1, session), round, tracks: {} })
        );
      } else if (type === 'round-ended-freezetime') liveAt = at;
      else if (type === 'team-won-round') {
        live = null;
        continue;
      }
      if (!live || !liveAt) continue;
      const now: Tracks = live,
        t = Math.round((at - liveAt) / 100) / 10,
        game = e.seriesState?.games?.find((g: any) => g.id === now.game);
      for (const team of game?.teams ?? []) for (const p of team.players ?? []) {
        if (!Number.isFinite(p.position?.x) || !Number.isFinite(p.position?.y)) continue;
        const x = Math.round(p.position.x),
          y = Math.round(p.position.y),
          track = (now.tracks[p.id] ??= []),
          n = track.length;
        if (n && (t - track[n - 3] < 1 || (track[n - 2] === x && track[n - 1] === y))) continue;
        track.push(t, x, y);
      }
    }
  }
  return [...out.values()];
}

export const readRouteFile = (path: string) => readRoutes(readLines(path));
