// Writes what the latest five of each team did, and a test of which numbers come back in later matches. Totals only, no rounds. Usage: npm run export:players
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PlayerFile, PlayerRow } from '../src/player-logic.ts';
import { typeOf, type AgentType } from '../src/agent-types.ts';
import { loadSeen, mapData } from './bot-data.ts';
import { lastAlive, lastAliveOdds, linesOf, varied, type Line, type Stand } from './players.ts';
import { loadRounds } from './style-data.ts';
import { styles, type Mark } from './styles.ts';

const lines = loadRounds().flatMap(({ round, players }) => linesOf(round, players));
// Where each ability was used first in a round. Standing places after 15 seconds were tried too, and said nothing about later matches (0.03).
const stands: Stand[] = loadSeen().flatMap((s) => [
  ...new Map([...s.uses].reverse().map((u) => [
    u.ability,
    u.cell
  ]))
].flatMap(([ability, cell]) => {
  const place = mapData.maps[s.map].near[cell];
  return place < 0 ? [] : [
    {
      who: s.player,
      team: s.team,
      date: s.date,
      like: `${s.map}|${s.side}|${s.agent}|${ability}`,
      place
    }
  ];
}));
const marks = (list: Line[]): Mark[] => list.flatMap((l) => ([
  ['net', l.net],
  ['big', Number(l.kills >= 3)]
] as const).map(([metric, value]) => ({
  metric,
  value,
  weight: 1,
  who: l.who,
  team: l.team,
  like: `${l.map}|${l.side}|${l.agent}`,
  game: l.game,
  date: l.date
})));

function rows(list: Line[], where: Stand[]): Map<string, PlayerRow> {
  const odds = lastAliveOdds(list), like = styles(marks(list)), vary = varied(where);
  return new Map([...Map.groupBy(list, (l) => l.who)].map(([who, mine]) => {
    const of = (m: string) => like.get(who)?.find((s) => s.metric === m),
      net = of('net'),
      big = of('big'),
      mean = mine.reduce((s, l) => s + l.net, 0) / mine.length,
      last = lastAlive(mine, odds),
      v = vary.get(who);
    const types = new Map<AgentType, number>();
    for (const l of mine) {
      const t = typeOf(l.agent);
      if (t) types.set(t, (types.get(t) ?? 0) + 1);
    }
    const r3 = (x: number) => +x.toFixed(3),
      sd = Math.sqrt(mine.reduce((s, l) => s + (l.net - mean) ** 2, 0) / Math.max(1, mine.length - 1));
    return [
      who, {
        rounds: mine.length,
        matches: new Set(mine.map((l) => l.game)).size,
        type: [...types].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
        net: net ? {
          own: r3(net.mean),
          others: r3(net.others),
          gap: r3(net.gap),
          error: r3(sd / Math.sqrt(net.rounds)),
          rounds: net.rounds
        } : null,
        big: {
          count: mine.filter((l) => l.kills >= 3).length,
          own: r3(big?.mean ?? 0),
          others: r3(big?.others ?? 0),
          gap: r3(big?.gap ?? 0)
        },
        aces: mine.filter((l) => l.kills >= 5).length,
        last: { ...last, usual: +last.usual.toFixed(1) },
        varied: v ? { rounds: v.rounds, own: r3(v.own), others: r3(v.others) } : null
      }
    ];
  }));
}

const all = rows(lines, stands),
  out: PlayerFile = { players: {}, check: { players: 0, net: 0, big: 0, aces: 0, last: 0, varied: 0 } };
for (const [team, five] of Object.entries(mapData.lineup)) for (const p of five) {
  const r = all.get(p);
  if (r && mapData.teams[team]) out.players[p] = r;
}

// All matches are cut at one date. A number that says something about a player is similar before and after it.
const dates = [...new Map(lines.map((l) => [l.game, l.date])).values()].sort(),
  cut = dates[Math.floor(dates.length / 2)];
const early = rows(lines.filter((l) => l.date < cut), stands.filter((s) => s.date < cut)),
  later = rows(lines.filter((l) => l.date >= cut), stands.filter((s) => s.date >= cut));
const both = [...early].filter(([p, r]) => r.rounds >= 100 && (later.get(p)?.rounds ?? 0) >= 100).map(([p, r]) => [
  r,
  later.get(p)!
] as const);
const alike = (f: (r: PlayerRow) => number | null) => {
  const l = both.map(([a, b]) => [f(a), f(b)]).filter((x): x is [number, number] => x[0] !== null && x[1] !== null),
    m = (i: 0 | 1) => l.reduce((s, x) => s + x[i], 0) / l.length,
    a = m(0),
    b = m(1);
  return +(l.reduce((s, x) => s + (x[0] - a) * (x[1] - b), 0) / Math.sqrt(l.reduce((s, x) => s + (x[0] - a) ** 2, 0)
    * l.reduce((s, x) => s + (x[1] - b) ** 2, 0))).toFixed(2);
};
out.check = {
  players: both.length,
  net: alike((r) => r.net && r.net.own - r.net.others),
  big: alike((r) => r.big.own - r.big.others),
  aces: alike((r) => r.aces / r.rounds),
  last: alike((r) => (r.last.tries >= 5 ? (r.last.won - r.last.usual) / r.last.tries : null)),
  varied: alike((r) => r.varied && r.varied.own - r.varied.others)
};
const sum = (f: (l: Line) => number) => lines.reduce((s, l) => s + f(l), 0);
console.log({
  playerRounds: lines.length,
  aces: sum((l) => Number(l.kills >= 5)),
  lastAlive: sum((l) => Number(!!l.last)),
  wonAlone: sum((l) => Number(!!l.last?.won)),
  cut: cut.slice(0, 10),
  check: out.check
});
console.table(Object.fromEntries(Object.entries(out.players).filter(([, r]) => r.rounds >= 100).map(([p, r]) => [
  mapData.players[p],
  {
    rounds: r.rounds,
    net: r.net?.gap,
    error: r.net?.error,
    big: r.big.count,
    aces: r.aces,
    last: `${r.last.won}/${r.last.tries} (${r.last.usual})`,
    varied: r.varied && `${r.varied.own} / ${r.varied.others}`
  }
])));
writeFileSync(join(import.meta.dirname, '../public/results/players.json'), JSON.stringify(out));
