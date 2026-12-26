// Reads guns, gear value and ability times from the private gear extracts.
import { existsSync } from 'node:fs';
import { readLines } from './read-series.ts';
import type { Point } from './types.ts';

// File v2: { schemaVersion, series, rounds }. Each round has timingVersion 1 and the fields below.
export const GEAR_SCHEMA = 2;
export type FirstCast = {
  eventId: string;
  at: string;
  t: number;
  team: string;
  player: string;
  agent: string;
  ability: string;
  position: Point | null
};
export type GearRound = {
  game: string;
  session: number;
  round: number;
  teams: Record<string, { loadout: number; money: number }>;
  players: Record<string, { start: string[]; changes: { t: number; items: string[] }[] }>;
  timingVersion: 1;
  startedAt: string;
  liveAt: string;
  roster: Record<string, { team: string; agent: string }>;
  firstCasts: FirstCast[];
};

const GUNS = new Set([
  'classic', 'shorty', 'frenzy', 'ghost', 'sheriff', 'stinger', 'spectre', 'bucky', 'judge',
  'bulldog', 'guardian', 'phantom', 'vandal', 'marshal', 'outlaw', 'operator', 'ares', 'odin'
]);
const WANTED = /"type":"(?:grid-started-feed|series-!started-game|game-!?started-round|round-ended-freezetime|team-!?won-round|player-used-ability|player-(?:pickedUp|dropped)-item|player-(?:self|team)?killed-player)"/;

/* eslint-disable @typescript-eslint/no-explicit-any -- GRID events are large, loosely shaped JSON */
type Any = any;
type Pending = {
  gear: GearRound;
  liveAt: number | null;
  hasMap: boolean;
  winner: string | null;
  casts: Map<string, FirstCast>
};
const point = (p: Any): Point | null => p && Number.isFinite(p.x) && Number.isFinite(p.y) ? {
  x: Math.round(p.x),
  y: Math.round(p.y)
} : null;

async function castPositions(path: string): Promise<Map<string, Point>> {
  const out = new Map<string, Point>();
  if (!path || !existsSync(path)) return out;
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

export function requireTiming(r: GearRound | undefined): asserts r is GearRound {
  if (!r || r.timingVersion !== 1 || !Array.isArray(r.firstCasts) || !r.roster
    || !Number.isFinite(Date.parse(r.startedAt)) || !Number.isFinite(Date.parse(r.liveAt)) ||
    Date.parse(r.liveAt) < Date.parse(r.startedAt) || r.firstCasts.some((c) => !c || !c.eventId || typeof c.at
      !== 'string' || !Number.isFinite(Date.parse(c.at)) || !Number.isFinite(c.t) ||
      !c.team || !c.player || !c.agent || !c.ability || (c.position !== null && (!c.position
        || !Number.isFinite(c.position.x) || !Number.isFinite(c.position.y)))) ||
    new Set(r.firstCasts.map((c) => JSON.stringify([c.team, c.player, c.ability]))).size !== r.firstCasts.length) {
    throw new Error('Missing or old gear timing data, or cast without an agent; run extract:gear -- --refresh');
  }
}

/** Buy-phase gun ownership and later full inventories, with times in seconds after freezetime. */
export async function readGear(lines: AsyncIterable<string>, exact = new Map<string, Point>()): Promise<GearRound[]> {
  const rounds: Pending[] = [];
  let session = 0, live: Pending | null = null;
  for await (const line of lines) {
    if (!WANTED.test(line)) continue;
    const envelope = JSON.parse(line), at = Date.parse(envelope.occurredAt);
    for (const e of envelope.events as Any[]) {
      const { type, actor, target } = e;
      if (type === 'grid-started-feed') {
        session++;
        live = null;
        continue;
      }
      if (type === 'series-!started-game') {
        for (let i = rounds.length - 1; i >= 0; i--) if (rounds[i].gear.game === target.id && rounds[i].gear.session
          === Math.max(1, session)) rounds.splice(i, 1);
        if (live?.gear.game === target.id) live = null;
        continue;
      }
      if (type === 'game-started-round' || type === 'game-!started-round') {
        const number = Number(String(target.id).split('-').at(-1));
        const i = rounds.findIndex((r) => r.gear.game === actor.id && r.gear.round === number && r.gear.session
          === Math.max(1, session));
        if (i >= 0) rounds.splice(i, 1);
        if (type === 'game-started-round' || (live && live.gear.game === actor.id && live.gear.round === number)) live =
          null;
        if (type === 'game-started-round') {
          live = {
            gear: {
              game: actor.id,
              session: Math.max(1, session),
              round: number,
              teams: {},
              players: {},
              timingVersion: 1,
              startedAt: envelope.occurredAt,
              liveAt: '',
              roster: {},
              firstCasts: []
            }, liveAt: null, hasMap: false, winner: null, casts: new Map()
          };
          rounds.push(live);
        }
        continue;
      }
      if (!live) continue;
      if (type === 'round-ended-freezetime') {
        const game = e.seriesState.games.find((g: Any) => g.id === live!.gear.game) ?? e.seriesState.games.at(-1);
        live.liveAt = at;
        live.gear.liveAt = envelope.occurredAt;
        live.hasMap = !!game.map?.name;
        for (const team of game.teams) {
          live.gear.teams[team.id] = { loadout: team.loadoutValue ?? 0, money: team.money ?? 0 };
          for (const player of team.players) {
            const guns = new Set<string>((player.inventory?.items
              ?? []).map((item: Any) => item.id).filter((id: string) => GUNS.has(id)));
            live.gear.players[player.id] = { start: [...guns].sort(), changes: [] };
            live.gear.roster[player.id] = { team: team.id, agent: player.character?.id ?? '' };
          }
        }
        continue;
      }
      if (type === 'team-won-round') {
        live.winner = actor.id;
        continue;
      }
      if (type === 'team-!won-round') {
        live.winner = null;
        continue;
      }
      if (type === 'player-used-ability') {
        if (!Number.isFinite(at) || typeof e.id !== 'string' || !actor?.id || !actor.state?.teamId
          || !target?.id) throw new Error('Invalid raw ability event');
        const key = JSON.stringify([actor.state.teamId, actor.id, target.id]), old = live.casts.get(key);
        if (!old || at < Date.parse(old.at)) live.casts.set(key, {
          eventId: e.id,
          at: envelope.occurredAt,
          t: 0,
          team: actor.state.teamId,
          player: actor.id,
          agent: '',
          ability: target.id,
          position: exact.get(e.id) ?? point(actor.state?.game?.position)
        });
        continue;
      }
      if (live.liveAt === null) continue;
      const dead = /^player-(?:self|team)?killed-player$/.test(type);
      if (!dead && type !== 'player-pickedUp-item' && type !== 'player-dropped-item') continue;
      const player = live.gear.players[dead ? target.id : actor.id];
      if (!player) continue;
      const inventory = new Set(player.changes.at(-1)?.items ?? player.start), before = inventory.size;
      if (dead) inventory.clear();
      else if (GUNS.has(target.id)) {
        if (type === 'player-pickedUp-item') inventory.add(target.id);
        else if (type === 'player-dropped-item') inventory.delete(target.id);
      }
      if (inventory.size !== before) player.changes.push({
        t: Math.round((at - live.liveAt) / 100) / 10,
        items: [...inventory].sort()
      });
    }
  }
  return rounds.filter((r) => r.hasMap && r.winner).map((r) => {
    r.gear.firstCasts = [...r.casts.values()].map((c) => ({
      ...c, t: (Date.parse(c.at) - r.liveAt!) / 1000,
      agent: r.gear.roster[c.player]?.team === c.team ? r.gear.roster[c.player].agent : ''
    }));
    return r.gear;
  });
}

export const readGearFile = async (path: string, supplement = '') => readGear(
  readLines(path),
  await castPositions(supplement)
);
