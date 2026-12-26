// Reads one GRID match file, line by line, into rounds.
import { createReadStream, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createZstdDecompress } from 'node:zlib';
import type { Point, Round, SeriesResult, Side } from './types.ts';

/* eslint-disable @typescript-eslint/no-explicit-any -- GRID events are large, loosely shaped JSON */
type Any = any;

// Most lines are damage or clock updates. Skipping them before JSON.parse saves most of the work.
const WANTED = /"type":"(?:grid-started-feed|series-!?started-game|game-!?started-round|round-ended-freezetime|player-used-ability|player-(?:self|team)?killed-player|player-completed-(?:plant|defuse|explode)Bomb|team-!?won-round|player-(?:pickedUp|dropped)-item)"/;

export async function* readLines(path: string): AsyncGenerator<string> {
  const lines = createInterface({ input: createReadStream(path).pipe(createZstdDecompress()), crlfDelay: Infinity });
  for await (const line of lines) if (line) yield line;
}

const point = (p: Any): Point | null => (p && Number.isFinite(p.x) && Number.isFinite(p.y) ? {
  x: Math.round(p.x),
  y: Math.round(p.y)
} : null);

/** Exact cast positions by GRID event ID. The feed's own position can lag by several metres. */
async function readCastPositions(path: string): Promise<Map<string, Point>> {
  const out = new Map<string, Point>();
  if (!existsSync(path)) return out;
  for await (const line of readLines(path)) {
    const c = JSON.parse(line);
    if (!c.in_grid || c.quality === 'missing_both') continue;
    const near = c.quality !== 'gap_exceeded' ? c.interpolated
      : [c.frame_before, c.frame_after].filter(Boolean).sort((a: Any, b: Any) => Math.abs(a.offset_ms)
        - Math.abs(b.offset_ms))[0];
    const p = point(near?.position);
    if (p) out.set(c.grid_event_id, p);
  }
  return out;
}

export async function readSeries(feed: string, supplement: string, info: { series: string }): Promise<SeriesResult> {
  const exact = await readCastPositions(supplement);
  const rounds: Round[] = [], notes: string[] = [];
  let session = 0, live: Round | null = null, startedAt = 0, liveAt: number | null = null;
  const agentOf = new Map<string, string>(), holders = new Set<string>(), lastSample = new Map<string, number>();

  const removeGame = (id: string) => {
    for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i].game === id && rounds[i].session
      === session) rounds.splice(i, 1);
    if (live?.game === id) live = null;
    notes.push(`rolled back game ${id}`);
  };

  for await (const line of readLines(feed)) {
    if (!WANTED.test(line)) continue;
    const envelope = JSON.parse(line), now = Date.parse(envelope.occurredAt);
    const clock = () => Math.round(((now - (liveAt ?? startedAt)) / 1000) * 10) / 10;
    for (const e of envelope.events as Any[]) {
      const { type, actor, target } = e;
      if (type === 'grid-started-feed') {
        session++;
        live = null;
        continue;
      }
      if (type === 'series-!started-game') {
        removeGame(target.id);
        continue;
      }
      if (type === 'game-started-round') {
        const number = Number(String(target.id).split('-').at(-1));
        // A restarted round replaces the first attempt.
        const again = rounds.findIndex((r) => r.game === actor.id && r.round === number && r.session === session);
        if (again >= 0) {
          rounds.splice(again, 1);
          notes.push(`round ${number} restarted`);
        }
        startedAt = now;
        liveAt = null;
        holders.clear();
        lastSample.clear();
        const none: Side = { team: '', name: '', loadout: 0, agents: [] };
        live = {
          series: info.series,
          session: Math.max(1, session),
          game: actor.id,
          map: '',
          date: envelope.occurredAt,
          round: number,
          attack: none,
          defend: none,
          winner: null,
          winType: null,
          plant: null,
          end: null,
          kills: [],
          casts: [],
          operator: []
        };
        rounds.push(live);
        continue;
      }
      if (type === 'game-!started-round') {
        const number = Number(String(target.id).split('-').at(-1));
        const i = rounds.findIndex((r) => r.game === actor.id && r.round === number && r.session === session);
        if (i >= 0) rounds.splice(i, 1);
        live = null;
        notes.push(`rolled back round ${number}`);
        continue;
      }
      if (!live) continue;
      const round: Round = live;

      if (type === 'round-ended-freezetime') {
        const game = e.seriesState.games.find((g: Any) => g.id === round.game) ?? e.seriesState.games.at(-1);
        // Casts made in the buy phase were timed from the round start; move them onto the live clock.
        const shift = (now - startedAt) / 1000;
        liveAt = now;
        round.map = game.map.name;
        for (const t of game.teams) {
          const side: Side = {
            team: t.id,
            name: t.name,
            loadout: t.loadoutValue ?? 0,
            agents: t.players.map((p: Any) => p.character?.id).filter(Boolean).sort()
          };
          if (t.side === 'attacker') round.attack = side; else round.defend = side;
          for (const p of t.players) {
            agentOf.set(p.id, p.character?.id ?? '');
            if (p.inventory?.items?.some((i: Any) => i.id === 'operator')) holders.add(p.id);
          }
        }
        // On a new map the player's agent is only known now, so buy-phase casts get theirs here.
        for (const c of round.casts) {
          c.t = Math.round((c.t - shift) * 10) / 10;
          c.agent = agentOf.get(c.player) ?? '';
        }
        continue;
      }
      if (type === 'team-won-round') {
        round.winner = actor.id;
        round.winType = target.state?.teams?.find((t: Any) => t.won)?.winType ?? null;
        round.end = clock();
        continue;
      }
      if (type === 'team-!won-round') {
        round.winner = null;
        continue;
      }

      if (type === 'player-used-ability') {
        const p = exact.get(e.id) ?? point(actor.state?.game?.position);
        if (p) round.casts.push({
          t: clock(), ...p,
          team: actor.state.teamId,
          player: actor.id,
          agent: agentOf.get(actor.id) ?? '',
          ability: target.id
        });
      } else if (type === 'player-completed-plantBomb') {
        const p = point(actor.state?.game?.position);
        if (p) round.plant = { t: clock(), ...p };
      } else if (/killed-player$/.test(type)) {
        const own = type !== 'player-killed-player';
        round.kills.push({
          t: clock(),
          killer: own ? null : actor.id,
          killerTeam: own ? null : actor.state.teamId,
          victim: target.id,
          victimTeam: target.state.teamId,
          at: point(target.state?.game?.position),
          from: own ? null : point(actor.state?.game?.position)
        });
        holders.delete(target.id);
      } else if (target.id === 'operator') {
        if (type === 'player-pickedUp-item') holders.add(actor.id); else if (type
          === 'player-dropped-item') holders.delete(actor.id);
      }

      if (liveAt !== null && holders.size && round.winner === null) {
        const t = clock(), game = e.seriesState?.games?.find((g: Any) => g.id === round.game);
        for (const team of game?.teams ?? []) for (const pl of team.players ?? []) {
          if (!holders.has(pl.id) || t - (lastSample.get(pl.id) ?? -9) < 3) continue;
          const p = point(pl.position);
          if (p) {
            lastSample.set(pl.id, t);
            round.operator.push({ t, ...p, team: team.id, player: pl.id, agent: agentOf.get(pl.id) ?? '' });
          }
        }
      }
    }
  }
  return { series: info.series, rounds: rounds.filter((r) => r.map && r.winner), notes };
}
