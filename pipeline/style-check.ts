// Do playstyle labels come back? All matches are cut at one date, so the earlier half never sees a later match. The labels the app would
// have shown from the earlier half are then looked for in the later half. Usage: npm run check:styles
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { labelsOf, PLAYER_LABELS, TEAM_LABELS, type Label, type StyleCheck } from '../src/style-labels.ts';
import { loadMarks } from './style-data.ts';
import { styles, type Mark } from './styles.ts';

const data = loadMarks(),
  out = {} as StyleCheck,
  dates = [...new Map(data.teams.map((m) => [m.game, m.date])).values()].sort(),
  cut = dates[Math.floor(dates.length / 2)];
console.log(`Earlier: before ${cut.slice(0, 10)}. Later: from that date.`);
for (const [name, marks, labels] of [
  ['players', data.players, PLAYER_LABELS],
  ['teams', data.teams, TEAM_LABELS]
] as [keyof StyleCheck, Mark[], Label[]][]) {
  const before = styles(marks.filter((m) => m.date < cut)), later = styles(marks.filter((m) => m.date >= cut));
  const both = [...before].filter(([who, s]) => labelsOf(s, labels) && labelsOf(later.get(who), labels)),
    total = { labels: 0, side: 0, same: 0, anyone: 0 },
    table: Record<string, object> = {};
  for (const l of labels) {
    const gap = (who: string) => later.get(who)!.find((s) => s.metric === l.metric)!.gap * l.sign;
    const had = both.filter(([, s]) => labelsOf(s, labels)!.some((x) => x.label === l)).map(([who]) => gap(who)),
      side = had.filter((g) => g > 0).length,
      same = had.filter((g) => g >= l.at).length,
      any = both.filter(([who]) => gap(who) >= l.at).length / Math.max(1, both.length);
    total.labels += had.length;
    total.side += side;
    total.same += same;
    total.anyone += any * had.length;
    table[`${l.name} (${l.metric})`] = {
      labels: had.length,
      'same side of average later': side,
      'same label later': same,
      'anyone later': `${Math.round(100 * any)}%`
    };
  }
  console.log(`${name}: ${both.length} with enough rounds in both halves`);
  console.table(table);
  const part = (v: number) => +(v / Math.max(1, total.labels)).toFixed(3);
  out[name] =
    { labels: total.labels, sameSide: part(total.side), sameLabel: part(total.same), anyone: part(total.anyone) };
}
console.log(out);
writeFileSync(join(import.meta.dirname, '../public/results/styles-check.json'), JSON.stringify(out));
