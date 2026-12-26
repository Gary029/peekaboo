// Writes the playstyle of each team and its latest five. Averages only, no rounds. Usage: npm run export:styles
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { mapData } from './bot-data.ts';
import { factOf, labelsOf, PLAYER_LABELS, TEAM_LABELS } from '../src/style-labels.ts';
import { loadMarks } from './style-data.ts';
import { styles, type Style } from './styles.ts';

const { players, teams, fives } = loadMarks(),
  short = (l: Style[] = []) => l.map((s) => ({
    ...s,
    mean: +s.mean.toFixed(3),
    others: +s.others.toFixed(3),
    gap: +s.gap.toFixed(4)
  }));
const people = styles(players), out = { players: {} as Record<string, Style[]>, teams: {} as Record<string, Style[]> };
for (const [team, name] of Object.entries(mapData.teams)) {
  const now = new Set(mapData.lineup[team]);
  // Only matches where at least three of the latest five played, as in Pe's other lines. Other teams keep all their rounds.
  const same = (game: string) => [...(fives.get(`${game}|${team}`) ?? [])].filter((p) => now.has(p)).length >= 3;
  out.teams[team] = short(styles(teams.filter((m) => m.team !== team || same(m.game))).get(team));
  console.log(`${name}: ${labelsOf(
    out.teams[team],
    TEAM_LABELS
  )?.map((x) => `${x.label.name} (${factOf(x)})`).join('; ') ?? 'not enough data'}`);
  for (const p of now) {
    out.players[p] = short(people.get(p));
    console.log(`   ${mapData.players[p]}: ${labelsOf(
      out.players[p],
      PLAYER_LABELS
    )?.map((x) => `${x.label.name} (${factOf(x)})`).join('; ') ?? 'not enough data'}`);
  }
}
writeFileSync(join(import.meta.dirname, '../public/results/styles.json'), JSON.stringify(out));
