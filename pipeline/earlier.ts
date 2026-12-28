// Which rounds a test on later matches may learn from. Junie found that this went wrong once: every round carries its own start,
// so the later rounds of a match could learn from its first ones. The rule lives here so that a test can hold it.
type Dated = { game: string; date: string };

/** The first and the last round of each match. */
export function matchTimes(rows: Dated[]): Map<string, { start: string; last: string }> {
  const out = new Map<string, { start: string; last: string }>();
  for (const { game, date } of rows) {
    const t = out.get(game);
    if (!t) out.set(game, { start: date, last: date });
    else if (date < t.start) t.start = date;
    else if (date > t.last) t.last = date;
  }
  return out;
}
/** Only rounds of matches that were over when this match began: never its own rounds, nor those of a match played at the same time. */
export function earlier<T extends Dated>(rows: T[], game: string, times: ReturnType<typeof matchTimes>): T[] {
  const { start } = times.get(game)!;
  return rows.filter((r) => r.game !== game && times.get(r.game)!.last < start);
}
