// Adds a coach's own rounds to the published counts.
import type { BotTeam } from './bots.ts';
import type { MapData, Row, Tally } from './data.ts';

type Seen = { rounds: Set<string>; games: Set<string> };
const note = <K>(map: Map<K, Seen>, key: K, game: string, round: string) => {
  let seen = map.get(key);
  if (!seen) map.set(key, (seen = { rounds: new Set(), games: new Set() }));
  seen.rounds.add(JSON.stringify([game, round]));
  seen.games.add(game);
};
const add = (before: Tally | undefined, seen: Seen): Tally => [
  (before?.[0] ?? 0) + seen.rounds.size,
  (before?.[1] ?? 0) + seen.games.size
];
const flat = (before: number[], incoming: Map<number, Seen>) => {
  const all = new Map<number, Tally>();
  for (let i = 0; i < before.length; i += 3) all.set(before[i], [before[i + 1], before[i + 2]]);
  for (const [id, seen] of incoming) all.set(id, add(all.get(id), seen));
  return [...all].sort((a, b) => a[0] - b[0]).flatMap(([id, tally]) => [id, ...tally]);
};

/** Adds browser-only coach rounds to the published totals without modifying either input. */
export function withOwn(d: MapData, own: BotTeam[]): MapData {
  if (!own.length) return structuredClone(d);
  const out = structuredClone(d),
    rounds = new Map<string, Seen>(),
    agents = new Map<string, Seen>(),
    players = new Map<string, Seen>();
  const uses = new Map<string, { cells: Map<number, Seen>; places: Map<number, Seen>; total: Map<string, Seen> }>();
  const latest = new Map<string, { date: string; players: Set<string> }>();
  const rosters = new Map<string, Map<string, string>>();
  for (const team of own) for (const match of team.matches) {
    if (!match.samples) throw new Error('Own rounds need per-round samples; read the spreadsheet again.');
    const key = JSON.stringify([team.team, team.map, match.id]);
    let roster = rosters.get(key);
    if (!roster) rosters.set(key, (roster = new Map()));
    for (const sample of match.samples) {
      const old = roster.get(sample.player);
      if (old && old !== sample.agent) throw new Error('A player has more than one agent in a match.');
      roster.set(sample.player, sample.agent);
    }
  }
  for (const team of own) {
    if (!out.maps[team.map]) throw new Error(`Unknown map ${team.map} in own rounds.`);
    if (!out.teams[team.team]) out.teams[team.team] = team.name ?? team.team;
    for (const match of team.matches) {
      if (!match.samples) throw new Error('Own rounds need per-round samples; read the spreadsheet again.');
      const base = `${team.team}|${team.map}|${team.side}`, game = match.id;
      const roster = rosters.get(JSON.stringify([team.team, team.map, match.id]))!;
      for (const player of roster.keys()) out.players[player] ??= player;
      if (!(team.team in d.lineup)) {
        let last = latest.get(team.team);
        if (!last || match.date > last.date) latest.set(team.team, (last = { date: match.date, players: new Set() }));
        if (match.date === last.date) for (const player of roster.keys()) last.players.add(player);
      }
      // Notes are rarely complete. A player counts only in rounds with a note about them, so a missing note is not read as "did nothing".
      for (const { round, player, agent } of match.samples) {
        note(rounds, base, game, round);
        note(agents, `${base}|${agent}`, game, round);
        note(players, `${base}|${player}`, game, round);
        note(players, `${base}|${player}|${agent}`, game, round);
      }
      for (const sample of match.samples) for (const use of sample.uses) {
        const place = out.maps[team.map].near[use.cell];
        if (place === undefined || place < 0) continue;
        const key = `${base}|${sample.player}|${sample.agent}|${use.ability}`;
        let row = uses.get(key);
        if (!row) uses.set(key, (row = { cells: new Map(), places: new Map(), total: new Map() }));
        note(row.cells, use.cell, game, sample.round);
        note(row.places, place, game, sample.round);
        note(row.total, '', game, sample.round);
      }
    }
  }
  for (const [team, last] of latest) out.lineup[team] = [...last.players];
  for (const [key, seen] of rounds) out.rounds[key] = add(out.rounds[key], seen);
  for (const [key, seen] of agents) out.agentRounds[key] = add(out.agentRounds[key], seen);
  for (const [key, seen] of players) out.playerRounds[key] = add(out.playerRounds[key], seen);

  const agentAdds = new Map<string, number>();
  for (const [key, seen] of agents) {
    const [, map, side, agent] = key.split('|'), k = `${map}|${side}|${agent}`;
    agentAdds.set(k, (agentAdds.get(k) ?? 0) + seen.rounds.size);
  }
  const baseLeagueRounds = new Map<string, number>();
  for (const [key, entry] of Object.entries(d.league)) baseLeagueRounds.set(
    key.split('|').slice(0, 3).join('|'),
    entry.rounds
  );
  for (const [key, entry] of Object.entries(out.league)) entry.rounds +=
    agentAdds.get(key.split('|').slice(0, 3).join('|')) ?? 0;
  const rows = new Map(out.abilities.map((row) => [row.slice(0, 6).join('|'), row]));
  for (const [key, value] of uses) {
    const parts = key.split('|'), [team, map, side, player, agent, ability] = parts;
    const previous = rows.get(key),
      row: Row = [
        team,
        map,
        side,
        player,
        agent,
        ability,
        flat(previous?.[6] ?? [], value.cells),
        flat(previous?.[7] ?? [], value.places),
        add(previous?.[8], value.total.get('')!)
      ];
    if (previous) out.abilities[out.abilities.indexOf(previous)] = row; else out.abilities.push(row);
    rows.set(key, row);
    const agentKey = `${map}|${side}|${agent}`, leagueKey = `${agentKey}|${ability}`;
    const league = out.league[leagueKey] ??=
      { rounds: (baseLeagueRounds.get(agentKey) ?? 0) + (agentAdds.get(agentKey) ?? 0), places: [] };
    const places = new Map<number, number>();
    for (let i = 0; i < league.places.length; i += 2) places.set(league.places[i], league.places[i + 1]);
    for (const [place, seen] of value.places) places.set(place, (places.get(place) ?? 0) + seen.rounds.size);
    league.places = [...places].sort((a, b) => a[0] - b[0]).flat();
  }
  return out;
}
