// A coach's own rounds from a spreadsheet, turned into the same counts as the match data. Nothing leaves the browser.
import { STEP, STEPS, toLog, type BotMatch, type BotTeam, type Use, type Walk } from './bots.ts';
import type { MapData } from './data.ts';

export const COLUMNS = ['date', 'team', 'against', 'map', 'side', 'round', 'player', 'agent', 'second', 'place', 'ability'] as const;
export class RowError extends Error {}
type Line = Record<(typeof COLUMNS)[number], string>;
const id = (s: string) => s.trim().toLowerCase().replaceAll('/', '').replace(/[\s_]+/g, '-'), same = (a: string, b: string) => id(a) === id(b);

/** Reads rows of `date, team, against, map, side, round, player, agent, second, place, ability`. The first line names the columns. */
export function readRounds(text: string, d: MapData): BotTeam[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/), mark = [';', '\t', ','].find((m) => lines[0].includes(m)) ?? ',';
  const cells = (l: string) => l.split(mark).map((c) => c.trim().replace(/^"(.*)"$/, '$1')), head = cells(lines[0]).map(id);
  const missing = COLUMNS.filter((c) => c !== 'ability' && !head.includes(c));
  if (missing.length) throw new RowError(`The first line needs these columns too: ${missing.join(', ')}.`);
  if (lines.length > 20_000) throw new RowError('That file is too long. Use up to 20,000 lines.');
  const maps = Object.keys(d.maps).filter((m) => !m.includes('-before-'));
  const rounds = new Map<string, Line & { teamId: string; mapId: string; walk: Walk; uses: Use[] }>();
  lines.forEach((raw, n) => {
    if (!n || !raw.trim()) return;
    const at = `Line ${n + 1}: `, v = cells(raw), r = Object.fromEntries(COLUMNS.map((c) => [c, v[head.indexOf(c)] ?? ''])) as Line;
    const team = Object.keys(d.teams).find((t) => same(d.teams[t], r.team)); if (!team) throw new RowError(`${at}the team "${r.team}" is not in Peekaboo. Use one of: ${Object.values(d.teams).join(', ')}.`);
    const map = maps.find((m) => same(d.maps[m].name, r.map)); if (!map) throw new RowError(maps.length ? `${at}the map must be one of: ${maps.map((m) => d.maps[m].name).join(', ')}.` : `${at}there are no maps in Peekaboo.`);
    const side = /^att/i.test(r.side) ? 'attack' : /^def/i.test(r.side) ? 'defend' : ''; if (!side) throw new RowError(`${at}the side must be attack or defence.`);
    if (!/^\d{4}-\d\d-\d\d$/.test(r.date) || Number.isNaN(Date.parse(r.date))) throw new RowError(`${at}write the date like 2026-12-24.`);
    if (!r.player || !r.agent || !r.round) throw new RowError(`${at}the round, player and agent are needed.`);
    const g = d.maps[map], place = g.places.findIndex((p) => same(p.name, r.place)); if (place < 0) throw new RowError(`${at}the place "${r.place}" is not on ${g.name}. Use one of: ${g.places.map((p) => p.name).join(', ')}.`);
    const second = Number(r.second); if (r.second === '' || !Number.isFinite(second)) throw new RowError(`${at}the second must be a number, like 12, or -5 for before the round.`);
    if (second > STEP * (STEPS - 1)) return; // the bots stop at 40 s
    const p = g.places[place], cell = g.outline.reduce((a, c) => { const far = (x: number) => Math.hypot((x % g.cols) + 0.5 - p.col, Math.floor(x / g.cols) + 0.5 - p.row) + (g.near[x] === place ? 0 : 99); return far(c) < far(a) ? c : a; }, g.outline[0]);
    const player = Object.keys(d.players).find((x) => same(d.players[x], r.player)) ?? r.player, key = [team, map, side, r.date, id(r.against), r.round, player].join('|');
    let one = rounds.get(key); if (!one) rounds.set(key, (one = { ...r, side, player, agent: id(r.agent) === 'kayo' ? 'kay/o' : id(r.agent), teamId: team, mapId: map, walk: Array(STEPS).fill(null), uses: [] }));
    one.walk[Math.max(0, Math.round(second / STEP))] = cell;
    if (r.ability) one.uses.push({ ability: id(r.ability), step: second < 0 ? -1 : Math.min(STEPS - 2, Math.floor(second / STEP)), cell });
  });
  if (!rounds.size) throw new RowError('No rounds found under the first line.');
  return [...Map.groupBy(rounds.values(), (r) => `${r.teamId}|${r.mapId}|${r.side}`).values()].map((list) => {
    const { teamId, mapId, side } = list[0], abilities = [...new Set(list.flatMap((r) => r.uses.map((u) => u.ability)))];
    // A note stays true until the next one: a player noted at 0 s and 20 s stood at the first place in between.
    for (const r of list) for (let s = 1; s < STEPS; s++) r.walk[s] ??= r.walk[s - 1];
    const matches: BotMatch[] = [...Map.groupBy(list, (r) => `${r.date}|${id(r.against)}`)].map(([k, rs]) => ({
      id: `own|${k}`, date: rs[0].date, foe: rs[0].against || 'own rounds', rounds: new Set(rs.map((r) => r.round)).size,
      players: Object.fromEntries([...Map.groupBy(rs, (r) => r.player)].map(([p, x]) => [p, toLog(x.filter((r) => r.agent === x[0].agent), d.maps[mapId].near, (a) => abilities.indexOf(a))])),
    }));
    return { team: teamId, map: mapId, side: side as 'attack' | 'defend', abilities, matches };
  });
}

/** Puts own matches beside the published ones. Ability numbers differ between the two lists, so they are matched by name. */
export function merge(base: BotTeam, own: BotTeam[]): BotTeam {
  const abilities = [...base.abilities], add: BotMatch[] = [];
  for (const o of own) if (o.team === base.team && o.map === base.map && o.side === base.side) {
    const to = o.abilities.map((a) => { const i = abilities.indexOf(a); return i >= 0 ? i : abilities.push(a) - 1; });
    for (const m of o.matches) add.push({ ...m, players: Object.fromEntries(Object.entries(m.players).map(([p, l]) => [p, { ...l, uses: l.uses.map((v, i) => (i % 4 ? v : to[v])) }])) });
  }
  return { ...base, abilities, matches: [...add, ...base.matches].sort((a, b) => b.date.localeCompare(a.date)) };
}
