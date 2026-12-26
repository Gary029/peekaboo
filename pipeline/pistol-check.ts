// Do pistol habits come back? Every habit the screen would have shown before a pistol round is looked for in that round.
// Only earlier dates are used, for the player and for the others. Usage: npm run check:pistol
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadPistol } from './pistol-data.ts';
import { rowsOf, siteOf, isPistol, OTHERS, PISTOLS, usesOf } from './pistol.ts';

const input = loadPistol(), rows = rowsOf(input), like = Map.groupBy(rows, (r) => `${r.map}|${r.side}|${r.agent}`);
const sum = { tests: 0, before: 0, next: 0, others: 0 }, players = new Set<string>();
for (const own of Map.groupBy(rows, (r) => `${r.team}|${r.player}|${r.agent}|${r.map}|${r.side}`).values()) {
  own.sort((a, b) => a.date.localeCompare(b.date));
  for (let i = PISTOLS; i < own.length; i++) {
    const now = own[i],
      past = own.filter((r) => r.date < now.date),
      others = like.get(`${now.map}|${now.side}|${now.agent}`)!.filter((r) => r.date < now.date && r.team !== now.team
        && r.player !== now.player);
    for (const u of usesOf(past, others)) {
      sum.tests++;
      sum.before += u.n / u.pistols;
      sum.others += u.otherN / u.others;
      sum.next += Number(now.keys.has(`${u.ability}|${u.place}`));
      players.add(now.player);
    }
  }
}
// Does the last pistol plant tell the next site?
const plants = input.current.filter((r) => isPistol(r.round) && input.maps[r.map]).map((r) => ({
  team: r.attack.team,
  map: r.map,
  date: r.date,
  site: siteOf(r, input.maps[r.map])
})).filter((p) => p.site), site = { tests: 0, same: 0, others: 0 };
for (const list of Map.groupBy(plants, (p) => `${p.team}|${p.map}`).values()) {
  list.sort((a, b) => a.date.localeCompare(b.date));
  for (let i = 1; i < list.length; i++) {
    const last = list.filter((p) => p.date < list[i].date).at(-1),
      o = plants.filter((p) => p.map === list[i].map && p.team !== list[i].team && p.date < list[i].date);
    if (!last || o.length < OTHERS) continue;
    site.tests++;
    site.same += Number(list[i].site === last.site);
    site.others += o.filter((p) => p.site === last.site).length / o.length;
  }
}
const part = (v: number, n: number) => +(v / Math.max(1, n)).toFixed(3);
const out = {
  uses: {
    tests: sum.tests,
    players: players.size,
    before: part(sum.before, sum.tests),
    next: part(sum.next, sum.tests),
    others: part(sum.others, sum.tests)
  }, sites: { tests: site.tests, same: part(site.same, site.tests), others: part(site.others, site.tests) }
};
console.log(out);
writeFileSync(join(import.meta.dirname, '../public/results/pistol-check.json'), JSON.stringify(out));
