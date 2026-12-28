// A coach's own rounds from a spreadsheet, turned into the same counts as the match data. Nothing leaves the browser.
import { STEP, STEPS, toLog, type BotMatch, type BotTeam, type Use, type Walk } from './bots.ts';
import { listed } from './ability-kinds.ts';
import { AGENTS } from './agent-types.ts';
import type { MapData } from './data.ts';

export const COLUMNS = [
  'date',
  'team',
  'against',
  'map',
  'side',
  'round',
  'player',
  'agent',
  'second',
  'place',
  'ability'
] as const;
/** Columns that only the check of Boo's answers needs: where and when the spike went down ("A 38"), and whether the player died in this note. */
export const EXTRA = ['planted', 'died'] as const;
/** One line of the file. `key` is the same for both teams' notes about one round. */
export type Note = {
  key: string;
  name: string;
  map: string;
  side: 'attack' | 'defend';
  date: string;
  round: string;
  player: string;
  second: number;
  place: number;
  ability: string;
  died: boolean;
  plant: [site: string, second: number] | null
};

export class RowError extends Error {}

type Line = Record<(typeof COLUMNS)[number], string>;
const id = (s: string) => s.trim().toLowerCase().replaceAll('/', '').replace(/[\s_]+/g, '-'),
  same = (a: string, b: string) => id(a) === id(b);
const distance = (a: string, b: string) => {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] =
      Math.min(next[j - 1] + 1, prev[j] + 1, prev[j - 1] + Number(a[i - 1] !== b[j - 1]));
    prev = next;
  }
  return prev[b.length];
};

/** Spreadsheets put quotes around a value that holds the separator, and double a quote inside it. */
function cellsOf(l: string, mark: string): string[] {
  const out = [''];
  let quoted = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c === '"' && quoted && l[i + 1] === '"') {
      out[out.length - 1] += c;
      i++;
    } else if (c === '"' && (quoted || !out.at(-1)!.trim())) quoted = !quoted; else if (c === mark
      && !quoted) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((c) => c.trim());
}

/** Reads rows of `date, team, against, map, side, round, player, agent, second, place, ability`. The first line names the columns. `notes` is filled with the lines themselves. */
export function readRounds(text: string, d: MapData, notes: Note[] = []): BotTeam[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/),
    mark = [';', '\t', ','].find((m) => lines[0].includes(m)) ?? ',';
  const cells = (l: string) => cellsOf(l, mark), head = cells(lines[0]).map(id);
  const missing = COLUMNS.filter((c) => c !== 'ability' && !head.includes(c));
  if (missing.length) throw new RowError(`The first line needs these columns too: ${missing.join(', ')}.`);
  if (lines.length > 20_000) throw new RowError('That file is too long. Use up to 20,000 lines.');
  const maps = Object.keys(d.maps).filter((m) => !m.includes('-before-'));
  const rounds = new Map<string, Line & { teamId: string; mapId: string; walk: Walk; uses: Use[]; botUses: Use[] }>();
  const owned = new Map<string, Set<string>>(), sides = new Map<string, string>(), five = new Map<string, Set<string>>();
  for (const r of d.abilities ?? []) owned.set(r[5], (owned.get(r[5]) ?? new Set()).add(r[4]));
  const known = new Set([...listed, ...(d.abilities ?? []).map((r) => r[5])]), plants = new Map<string, [string, number]>(),
    names = new Map<string, string>(),
    agentOf = new Map<string, string>(); // one spelling per player, one agent per match
  lines.forEach((raw, n) => {
    if (!n || !raw.trim()) return;
    const at = `Line ${n + 1}: `,
      v = cells(raw),
      r = Object.fromEntries(COLUMNS.map((c) => [c, v[head.indexOf(c)] ?? ''])) as Line;
    if (!r.team) throw new RowError(`${at}the team is needed.`);
    let team = Object.keys(d.teams).find((t) => same(d.teams[t], r.team));
    if (!team) {
      const near = Object.values(d.teams).find((name) => id(name).length > 3 && distance(id(name), id(r.team)) <= (id(name).length > 5 ? 2 : 1));
      if (near) throw new RowError(`${at}the team "${r.team}" is close to "${near}". Check the spelling.`);
      team = `own-${encodeURIComponent(id(r.team))}`;
    }
    let map = maps.find((m) => same(d.maps[m].name, r.map));
    if (!map) throw new RowError(maps.length
      ? `${at}the map must be one of: ${maps.map((m) => d.maps[m].name).join(', ')}.`
      : `${at}there are no maps in Peekaboo.`);
    if (map === 'lotus' || map === 'pearl') {
      const patch = v[head.indexOf('patch')] ?? '', parsed = /^(\d+)\.(\d{1,2})$/.exec(patch);
      if (!parsed) throw new RowError(`${at}add a patch column with this ${d.maps[map].name} match's patch, like 12.05.`);
      const version = Number(parsed[1]) * 100 + Number(parsed[2]),
        old = map === 'lotus' ? version < 1205 : version < 1108;
      if (old) {
        const previous = `${map}-before-${map === 'lotus' ? '12.05' : '11.08'}`;
        if (!d.maps[previous]) throw new RowError(`${at}old ${d.maps[map].name} is not available in these results.`);
        map = previous;
      }
    }
    const side = /^att/i.test(r.side) ? 'attack' : /^def/i.test(r.side) ? 'defend' : '';
    if (!side) throw new RowError(`${at}the side must be attack or defence.`);
    if (!/^\d{4}-\d\d-\d\d$/.test(r.date)
      || Number.isNaN(Date.parse(r.date)) || new Date(`${r.date}T00:00Z`).toISOString().slice(0, 10) !== r.date) throw new RowError(`${at}write the date like 2026-12-24.`);
    if (!r.player || !r.agent || !r.round) throw new RowError(`${at}the round, player and agent are needed.`);
    if (!/\d/.test(r.round)) throw new RowError(`${at}the round must have a number, like 7.`);
    if (r.against && same(r.team, r.against)) throw new RowError(`${at}the team and the other team are the same.`);
    const g = d.maps[map], place = g.places.findIndex((p) => same(p.name, r.place));
    if (place
      < 0) throw new RowError(`${at}the place "${r.place}" is not on ${g.name}. Use one of: ${g.places.map((p) => p.name).join(
      ', ')}.`);
    const second = Number(r.second);
    if (r.second === ''
      || !Number.isFinite(second)) throw new RowError(`${at}the second must be a number, like 12, or -5 for before the round.`);
    if (second < -60 || second > 200) throw new RowError(`${at}the second must be from -60 to 200. It counts up from the start of the round.`);
    const p = g.places[place],
      cell = g.outline.reduce((a, c) => {
        const far = (x: number) => Math.hypot(
          (x % g.cols) + 0.5 - p.col,
          Math.floor(x / g.cols) + 0.5 - p.row
        ) + (g.near[x] === place ? 0 : 99);
        return far(c) < far(a) ? c : a;
      }, g.outline[0]);
    const player = Object.keys(d.players).find((x) => same(d.players[x], r.player)) ?? names.get(id(r.player))
        ?? r.player,
      agent = id(r.agent) === 'kayo' ? 'kay/o' : id(r.agent),
      game = [team, map, r.date, id(r.against), player].join('|'),
      key = [team, map, side, r.date, id(r.against), r.round, player].join('|');
    names.set(id(r.player), player);
    // An agent we do not know may be new, but one letter off is a typing mistake.
    const meant = !AGENTS.includes(agent) && AGENTS.find((a) => distance(a, agent) <= (a.length > 4 ? 2 : 1)
      || [...a].sort().join() === [...agent].sort().join());
    if (meant) throw new RowError(`${at}the agent "${r.agent}" is close to "${meant}". Check the spelling.`);
    const ability = r.ability ? id(r.ability) : '', near = ability && !known.has(ability) && [...known].find((a) => distance(a, ability) <= (a.length > 5 ? 2 : 1));
    if (near) throw new RowError(`${at}the ability "${r.ability}" is close to "${near.replaceAll('-', ' ')}". Check the spelling.`);
    const owners = ability && owned.get(ability);
    if (owners && AGENTS.includes(agent) && !owners.has(agent)) throw new RowError(`${at}${r.agent} has no ${r.ability}. That belongs to ${[...owners].join(' or ')}.`);
    if ((agentOf.get(game) ?? agent)
      !== agent) throw new RowError(`${at}${r.player} has two agents in one match. If these are two matches on one day, write "${r.against} 2" as the other team in the second one.`);
    agentOf.set(game, agent);
    const extra = (c: string) => v[head.indexOf(c)] ?? '',
      planted = extra('planted'),
      spot = /^([a-z])\s*(\d+(?:\.\d+)?)$/i.exec(planted),
      letters = g.places.filter((x) => x.kind === 'site').map((x) => x.name[0]);
    if (planted && (!spot
      || !letters.includes(spot[1].toUpperCase()))) throw new RowError(`${at}write planted as the site and the second, like "${letters[0]} 38". ${g.name} has ${letters.sort().join(
      ', ')}.`);
    const plant: Note['plant'] = spot ? [spot[1].toUpperCase(), Number(spot[2])] : null,
      roundKey = [map, r.date, ...[id(r.team), id(r.against)].sort(), r.round].join('|'),
      before = plants.get(roundKey);
    if (plant && before && before.join()
      !== plant.join()) throw new RowError(`${at}round ${r.round} already has another plant (${before.join(' ')}).`);
    if (plant) plants.set(roundKey, plant);
    const teamRound = `${roundKey}|${id(r.team)}`, together = (five.get(teamRound) ?? new Set<string>()).add(player);
    if ((sides.get(teamRound) ?? side) !== side) throw new RowError(`${at}${r.team} attacks and defends in round ${r.round}.`);
    if (together.size > 5) throw new RowError(`${at}${r.team} has more than five players in round ${r.round}.`);
    sides.set(teamRound, side);
    five.set(teamRound, together);
    notes.push({
      key: roundKey,
      name: r.team,
      map,
      side,
      date: r.date,
      round: r.round,
      player,
      second,
      place,
      ability: r.ability ? id(r.ability) : '',
      died: /^(yes|y|1|true|died)$/i.test(extra('died')),
      plant
    });
    let one = rounds.get(key);
    if (!one) rounds.set(
      key,
      (one =
        { ...r, side, player, agent, teamId: team, mapId: map, walk: Array(STEPS).fill(null), uses: [], botUses: [] })
    );
    if (second <= STEP * (STEPS - 1)) one.walk[Math.min(STEPS - 1, Math.max(0, Math.round(second / STEP)))] = cell;
    if (r.ability) {
      const use = {
        ability: id(r.ability),
        step: second < 0 ? -1 : Math.min(STEPS - 2, Math.floor(second / STEP)),
        cell
      };
      one.uses.push(use);
      if (second <= STEP * (STEPS - 1)) one.botUses.push(use);
    }
  });
  for (const r of rounds.values()) r.botUses.sort((a, b) => a.step - b.step); // rows may come in any order
  if (!rounds.size) throw new RowError('No rounds found under the first line.');
  return [...Map.groupBy(rounds.values(), (r) => `${r.teamId}|${r.mapId}|${r.side}`).values()].map((list) => {
    const { teamId, mapId, side } = list[0],
      abilities = [...new Set(list.flatMap((r) => r.uses.map((u) => u.ability)))];
    // A note stays true until the next one: a player noted at 0 s and 20 s stood at the first place in between.
    for (const r of list) for (let s = 1; s < STEPS; s++) r.walk[s] ??= r.walk[s - 1];
    const matches: BotMatch[] = [...Map.groupBy(list, (r) => `${r.date}|${id(r.against)}`)].map(([k, rs]) => ({
      id: `own|${k}`,
      date: rs[0].date,
      foe: rs[0].against || 'own rounds',
      rounds: new Set(rs.map((r) => r.round)).size,
      players: Object.fromEntries([...Map.groupBy(rs, (r) => r.player)].map(([p, x]) => [
        p,
        toLog(
          x.filter((r) => r.agent === x[0].agent).map((r) => ({ ...r, uses: r.botUses })),
          d.maps[mapId].near,
          (a) => abilities.indexOf(a)
        )
      ])),
      samples: rs.map((r) => ({ round: r.round, player: r.player, agent: r.agent, uses: r.uses })),
    }));
    return {
      team: teamId, map: mapId, side: side as 'attack' | 'defend', abilities, matches, ...(teamId.startsWith('own-')
        && { name: list[0].team })
    };
  });
}

/** Two files as one, for a coach who adds a match every week. The same line twice counts once, and a player's round that is in both
 * files is taken from the new one, so a corrected file replaces the old lines. The columns may stand in another order. */
export function joinFiles(before: string, more: string): string {
  if (!before.trim()) return more;
  const table = (text: string) => { const l = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((x) => x.trim()), mark = [';', '\t', ','].find((m) => l[0].includes(m)) ?? ','; return { head: cellsOf(l[0], mark).map(id), rows: l.slice(1).map((x) => cellsOf(x, mark)) }; },
    a = table(before), b = table(more), head = [...new Set([...a.head, ...b.head])], quote = (v: string) => (/[",;\t]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);
  const one = (t: typeof a, r: string[]) => ['date', 'team', 'against', 'map', 'side', 'round', 'player'].map((c) => id(r[t.head.indexOf(c)] ?? '')).join('|'),
    again = new Set(b.rows.map((r) => one(b, r)));
  a.rows = a.rows.filter((r) => !again.has(one(a, r)));
  return [head.join(','), ...new Set([a, b].flatMap((t) => t.rows.map((r) => head.map((c) => quote(r[t.head.indexOf(c)] ?? '')).join(','))))].join('\n');
}

/** Puts own matches beside the published ones. Ability numbers differ between the two lists, so they are matched by name. */
export function merge(base: BotTeam, own: BotTeam[]): BotTeam {
  const abilities = [...base.abilities], add: BotMatch[] = [];
  for (const o of own) if (o.team === base.team && o.map === base.map && o.side === base.side) {
    const to = o.abilities.map((a) => {
      const i = abilities.indexOf(a);
      return i >= 0 ? i : abilities.push(a) - 1;
    });
    for (const m of o.matches) add.push({
      ...m,
      players: Object.fromEntries(Object.entries(m.players).map(([p, l]) => [
        p,
        { ...l, uses: l.uses.map((v, i) => (i % 4 ? v : to[v])) }
      ]))
    });
  }
  return { ...base, abilities, matches: [...add, ...base.matches].sort((a, b) => b.date.localeCompare(a.date)) };
}
