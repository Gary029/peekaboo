// One match has one date on every screen, also when it ran past midnight.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (f: string) => JSON.parse(readFileSync(join(import.meta.dirname, `../public/results/${f}.json`), 'utf8'));
type Seen = { date: string; foe: string; number: number };

test('no match has two dates that are one day apart', () => {
  const dates = new Map<string, Map<string, string>>();
  const add = (key: string, from: string, x: Seen) => {
    const k = `${key.split('|').slice(0, 2).join('|')}|${x.foe.trim()}|${x.number}`;
    if (!dates.has(k)) dates.set(k, new Map());
    dates.get(k)!.set(x.date, from);
  };
  for (const file of ['watch', 'surprises']) for (const [k, l] of Object.entries<Seen[]>(read(file).lists)) l.forEach((x) => add(k, file, x));
  for (const [k, s] of Object.entries<{ watch: Seen[] }>(read('pistol').sides)) s.watch.forEach((x) => add(k, 'pistol', x));
  assert.ok(dates.size > 50);
  for (const [k, seen] of dates) {
    const l = [...seen].sort();
    for (let i = 1; i < l.length; i++) assert.ok(Date.parse(l[i][0]) - Date.parse(l[i - 1][0]) > 86_400_000, `${k}: ${l.map((x) => x.join(' in ')).join(', ')}`);
  }
});
