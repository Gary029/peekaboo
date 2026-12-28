// Practice rounds for the MCP server and the chat, played by the same code as the website and from the same published counts.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BotTeam, League, Typical } from '../../src/bots.ts';
import { nice } from '../../src/cards.ts';
import { CLOUD9_GC, type MapData, type WatchData } from '../../src/data.ts';
import {
  fileNames,
  MANY,
  other,
  playRound,
  setUp,
  sideName,
  STYLES,
  tryMany,
  type Files,
  type Side,
  type Spec,
  type Style
} from '../../src/round.ts';
import { fresh, lettersFor, tell, type Now, type Told } from '../../src/live-logic.ts';
import type { LiveData } from '../../pipeline/live.ts';
import { afterPlant, ENOUGH, share, steps } from '../../src/spike-logic.ts';
import type { SpikeData } from '../../pipeline/spike-types.ts';
import { BadInput } from './plan.ts';

export type Rounds = ReturnType<typeof openRounds>;

export function openRounds(dir: string) {
  const read = <T>(name: string) => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')) as T,
    kept = new Map<string, unknown>();
  const once = <T>(name: string, empty: T): T => {
    if (!kept.has(name)) kept.set(
      name,
      existsSync(join(dir, `${name}.json`)) ? read(name) : empty
    );
    return kept.get(name) as T;
  };
  const d = read<MapData>('map'),
    watch = read<WatchData>('watch'),
    maps = Object.keys(d.maps).filter((m) => !m.includes('-before-')),
    nobody: Typical = { abilities: [], uses: {} };
  const files = (team: string, map: string, side: Side): Files => {
    const n = fileNames(team, map, side),
      empty = (t: string, s: Side): BotTeam => ({ team: t, map, side: s, abilities: [], matches: [] });
    return {
      theirs: once(`bots/${n.theirs}`, empty(team, side)),
      ours: once(`bots/${n.ours}`, empty(CLOUD9_GC, other(side))),
      leagues: {
        attack: once<League>(`bots/everyone-${map}-attack`, {}),
        defend: once<League>(`bots/everyone-${map}-defend`, {})
      },
      typical: { attack: once(`bots/agents-${map}-attack`, nobody), defend: once(`bots/agents-${map}-defend`, nobody) }
    };
  };
  const teamId = (name: string) => {
    const t = Object.keys(d.teams).find((x) => x === name || d.teams[x].toLowerCase() === name.trim().toLowerCase());
    if (!t) throw new BadInput(`Unknown team. Use one of: ${Object.values(d.teams).join(', ')}`);
    return t;
  };
  const mapId = (name: string) => {
    const m = maps.find((x) => x === name.trim().toLowerCase());
    if (!m) throw new BadInput(`Unknown map. Use one of: ${maps.join(', ')}`);
    return m;
  };

  /** Checks everything that comes from outside before it reaches the round. */
  function readSpec(x: unknown): Spec {
    const s = (x ?? {}) as Record<string, unknown>,
      text = (v: unknown, n = 40) => {
        if (typeof v !== 'string' || v.length > n) throw new BadInput('That round is not valid');
        return v;
      };
    const ids = (v: unknown) => {
      if (v === undefined) return undefined;
      if (!Array.isArray(v) || v.length > 100) throw new BadInput('That match list is not valid');
      return v.map((i) => text(i));
    };
    const map = mapId(text(s.map)),
      side = s.side === 'attack' || s.side === 'defend' ? s.side : undefined,
      seed = s.seed ?? 1;
    if (!side) throw new BadInput('The side must be attack or defend');
    if (typeof seed !== 'number' || !Number.isInteger(seed) || seed < 1 || seed > 1e6) throw new BadInput(
      'The round number must be from 1 to 1000000');
    let plan: number[][] | undefined, picks: Spec['picks'];
    if (s.plan !== undefined) {
      const open = new Set(d.maps[map].outline);
      if (!Array.isArray(s.plan) || s.plan.length !== 5 || !s.plan.every((p) => Array.isArray(p) && p.length <= 4
        && p.every((c) => open.has(c)))) throw new BadInput('That plan is not valid');
      plan = s.plan as number[][];
    }
    if (s.picks !== undefined) {
      const all = Object.entries((s.picks ?? {}) as Record<string, { agent?: unknown; style?: unknown }>);
      if (all.length > 20) throw new BadInput('Too many changes');
      picks = Object.fromEntries(all.map(([p, v]) => {
        if (v?.style !== undefined && !Object.hasOwn(
          STYLES,
          text(v.style)
        )) throw new BadInput(`Unknown play style. Use one of: ${Object.keys(STYLES).join(', ')}`);
        return [
          text(p),
          {
            ...(v?.agent !== undefined && { agent: text(v.agent) }), ...(v?.style !== undefined
              && { style: v.style as Style })
          }
        ];
      }));
    }
    const focus = s.focus;
    if (focus !== undefined && (typeof focus !== 'number' || d.maps[map].places[focus]?.kind
      !== 'site')) throw new BadInput('The bots can only lean towards a bomb site');
    const op = s.op as { player?: unknown; place?: unknown } | null | undefined;
    if (op !== undefined && (typeof op !== 'object' || op === null || !Object.hasOwn(d.players, text(op.player))
      || (op.place !== null && !(Number.isInteger(op.place) && d.maps[map].places[op.place as number])))) throw new BadInput('That Operator is not valid');
    return {
      ...(op && { op: { player: op.player as string, place: op.place as number | null } }),
      team: teamId(text(s.team)),
      map,
      side, ...(focus !== undefined && { focus: focus as number }),
      seed,
      surprise: s.surprise !== false,
      matches: ids(s.matches),
      ourMatches: ids(s.ourMatches),
      plan,
      picks
    };
  }

  const playerId = (name: string) => Object.keys(d.players).find((p) => d.players[p].toLowerCase()
    === name.trim().toLowerCase());

  function teams() {
    return Object.entries(d.teams).map(([id, name]) => ({
      team: name, ...(id === CLOUD9_GC && { note: 'our own team' }),
      lineup: (d.lineup[id] ?? []).map((p) => d.players[p] ?? p),
      data: maps.flatMap((m) => (['attack', 'defend'] as const).flatMap((s) => {
        const r = d.rounds[`${id}|${m}|${s}`];
        return r ? [{ map: d.maps[m].name, side: s, rounds: r[0], matches: r[1] }] : [];
      }))
    }));
  }

  /** The rounds Boo suggests watching: unusual for that player, which does not mean good. */
  function rare(team: string, map: string) {
    const t = teamId(team), m = mapId(map), g = d.maps[m], pct = (v: number) => `${Math.round(v * 1000) / 10}%`;
    return (watch.lists[`${t}|${m}`] ?? []).map((r) => ({
      player: d.players[r.player] ?? r.player,
      agent: nice(r.agent),
      ability: nice(r.ability),
      place: g.places[r.place].name,
      side: r.side,
      seconds: r.t,
      chance: pct(r.chance),
      usual: `${g.places[r.usual].name} (${pct(r.usualShare)} of their ${r.uses} other uses)`,
      match: `${r.date} vs ${r.foe}, map ${r.number}, round ${r.round}`
    }));
  }

  /** After the plant: rounds won by players alive, where they plant, and what they use. Counts only. */
  function spike(team: string, map: string) {
    const t = teamId(team), m = mapId(map), s = once<SpikeData | null>('spike', null);
    if (!s) throw new BadInput('There are no spike results here');
    const list = (goal: 'retake' | 'hold') => steps(s.all[m]?.advantage, goal).map((x) => {
      const v = share(x);
      return {
        playersAlive: x.label,
        rounds: x.rounds,
        won: v === null ? `not enough data (fewer than ${ENOUGH} rounds)` : `${Math.round(100 * v)}%`
      };
    }), mine = s.teams[`${t}|${m}`];
    const uses = (side: 'attack' | 'defend') => afterPlant(s, t, m, side).map((a) => ({
      player: d.players[a.player] ?? a.player,
      agent: nice(a.agent),
      ability: nice(a.ability),
      used: `${a.n} of ${a.rounds} planted rounds`,
      otherTeams: `${Math.round(100 * a.usual)}%`,
      place: a.place
    }));
    return {
      map: d.maps[m].name,
      allTeams: { retake: list('retake'), holdAfterPlanting: list('hold') },
      team: d.teams[t],
      plants: Object.entries(mine?.attack.sites ?? {}).map(([site, v]) => ({ site, plants: v.plants, won: v.wins })),
      afterTheyPlant: uses('attack'),
      whenTheyRetake: uses('defend'),
      limits: 'Counts from past matches. Past sites and retake results say little about the next match.'
    };
  }

  function setup(spec: Spec) {
    const s = setUp(d, watch, files(spec.team, spec.map, spec.side), spec);
    if (!s.theirs.length) throw new BadInput(`No ${sideName(spec.side)} rounds for ${d.teams[spec.team]} on ${d.maps[spec.map].name} in the data`);
    return s;
  }

  function describe(spec: Spec) {
    const s = setup(spec),
      r = playRound(s, spec.seed, spec.surprise),
      bot = (b: (typeof s.theirs)[number]) => ({
        player: d.players[b.player] ?? b.player,
        agent: nice(b.agent),
        basedOn: b.typical
          ? `the agent was picked by hand: ${b.rounds} rounds by other players, none of their own`
          : `${b.rounds} of their own rounds. Anything done in under 5 rounds of a match is hidden and filled with what players of the agent usually do`,
        playStyle: spec.picks?.[b.player]?.style ?? 'normal'
      });
    return {
      round: spec.seed,
      map: d.maps[spec.map].name,
      opponent: { team: d.teams[spec.team], side: spec.side, bots: s.theirs.map(bot) },
      cloud9: {
        side: other(spec.side), ...(s.plan
          ? { plan: 'a plan drawn by the coach' }
          : { bots: s.ours.map(bot) })
      },
      ...(spec.op && { whatIf: `${d.players[spec.op.player]} has the Operator in this round${spec.op.place === null ? '' : ` and waits at ${s.g.places[spec.op.place].name}`}. The coach chose this, it is not a forecast. How far it sees is our own setting.` }),
      whatHappened: r.log.map((l) => `${Math.floor(l.t)} s ${l.foe === null ? 'meeting' : l.foe
        ? 'opponent'
        : 'Cloud9 GC'}: ${l.text}${l.boo ? ' (RARE PLAY from Boo\'s list)' : ''}`),
      whereTheyStood: [0, 10, 20, 30, 40].map((t) => `${t} s: ${r.theirs.map((x) => `${d.players[x.player]
      ?? x.player} ${s.g.places[s.g.near[x.path[t * 2]]].name}`).join(', ')}`),
      limits: LIMITS,
    };
  }

  function many(spec: Spec) {
    const s = setup(spec), m = tryMany(s), at = s.g.places.filter((p) => p.kind === 'site').map((p) => p.name[0]);
    return {
      rounds: MANY,
      averageBotsNearSiteAt20s: Object.fromEntries(at.map((a, i) => [a, m.at[i]])),
      roundsWithAMeeting: m.rounds,
      usualFirstMeeting: m.rounds
        ? `about ${Math.round(m.first)} s, most often near ${s.g.places[m.where[0]].name}`
        : null,
      metMost: m.met.slice(0, 5).map(([player, n]) => ({ player, rounds: n })),
      limits: LIMITS
    };
  }

  /** The state of a round, checked, because it can come from a web page or from an AI. */
  function readNow(map: string, x: unknown): Now {
    const s = (x ?? {}) as Record<string, unknown>,
      whole = (v: unknown, name: string, min: number, max: number) => {
        if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v
          > max) throw new BadInput(`${name} must be a whole number from ${min} to ${max}`);
        return v;
      };
    if (s.side !== 'attack' && s.side !== 'defend') throw new BadInput('The side must be attack or defend');
    const letters = lettersFor(d, map),
      letter = (v: unknown) => {
        if (typeof v !== 'string' || !letters.includes(v)) throw new BadInput(`Sites here are ${letters.join(', ')}`);
        return v;
      },
      near = (s.near ?? {}) as Record<string, unknown>,
      stand = (s.stand ?? {}) as Record<string, unknown>,
      given = (v: unknown) => v !== undefined && v !== null;
    return {
      ...fresh(s.side), ...(given(s.t) && { t: whole(s.t, 'Seconds', 0, 100) }),
      near: Object.fromEntries(Object.entries(near).map(([l, n]) => [
        letter(l),
        whole(n, 'Abilities', 0, 9)
      ])), ...(Object.keys(stand).length && {
        stand: Object.fromEntries(Object.entries(stand).map(([l, n]) => [letter(l), whole(n, 'Players', 0, 5)])),
        stoodAt: given(s.stoodAt) ? whole(s.stoodAt, 'Seconds', 0, 100) : given(s.t) ? (s.t as number) : null
      }), ...(given(s.us) && { us: whole(s.us, 'Players', 1, 5) }), ...(given(s.them) && {
        them: whole(
          s.them,
          'Players',
          1,
          5
        )
      }),
      ...(given(s.plant) && { plant: s.plant === '?' ? '?' : letter(s.plant) }), ...(given(s.site)
        && { site: letter(s.site) }), ...(given(s.place) && {
        place: whole(
          s.place,
          'Place',
          0,
          d.maps[map].places.length - 1
        )
      })
    };
  }

  function likelyNow(name: string, mapName: string, state: unknown): Told & { now: Now } {
    const team = teamId(name), map = mapId(mapName), live = once<LiveData | null>('live', null);
    if (!live) throw new BadInput('The counts for live questions are missing');
    const now = readNow(map, state);
    return { ...tell({ data: d, live, spike: once<SpikeData | null>('spike', null), team, map }, now), now };
  }

  const about = (name: string, mapName: string) => {
    const map = mapId(mapName);
    return { team: d.teams[teamId(name)], map: d.maps[map].name, sites: lettersFor(d, map) };
  };
  return { likelyNow, about, readSpec, playerId, teams, rare, spike, describe, many, siteNames: maps };
}

export const LIMITS = 'Bots repeat past counts. They do not shoot, react or work together, nobody wins, and this is not a forecast. Ability use follows the real player. After about 10 seconds the walking is no closer to the real player than to any player of the agent. Play styles and leaning towards a site are settings, not data. A meeting only means two players were close.';
