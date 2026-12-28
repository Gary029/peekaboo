// Is the site model better than the plain counts on matches it has not seen? It learns from the older half and is tested on the newer half.
// A map whose layout is too new for that is split at its own middle date. Usage: npm run check:site
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ASKED, CLEAR, groupLikely, MIN_LIKE, nowLikely, settle, type Likely } from '../src/live-logic.ts';
import { ask, standKey } from '../src/site-model.ts';
import { lettersOf, type Signs } from './live.ts';
import { loadPistol } from './pistol-data.ts';
import { loadNear } from './stand.ts';
import { biggest, MIN_ROWS, rowsOf, train, type Row } from './site-train.ts';

const input = loadPistol(),
  near = loadNear(input),
  rounds = input.current.filter((r) => r.map in input.maps),
  start = new Map<string, string>();
for (const r of rounds) if (!start.has(r.game) || r.date < start.get(r.game)!) start.set(r.game, r.date);
// Every round gets the date its match began, so a match is never on both sides. Boo stays silent when nothing was seen, so those moments are left out.
const all = rounds.flatMap((r) => rowsOf(r, input.maps[r.map], near)).map((r) => ({ ...r, date: start.get(r.game)! }));
const middle = (l: Row[]) => {
  const d = [...new Map(l.map((r) => [r.game, r.date])).values()].sort();
  return d[Math.floor(d.length / 2)];
}, half = middle(all);
type Say = {
  game: string;
  map: string;
  model: [share: number, ok: boolean, loss: number];
  counts: Say['model'];
  /** Told where all attackers stand, only the biggest group, that group five seconds ago; the group alone; and the plain count of the group. */ all: Say['model'];
  group: Say['model'];
  late: Say['model'];
  only: Say['model'];
  crowd: Say['model'];
  /** The average of the model and the counts for the same signs: abilities, the group alone, and both. */ mix: Say['model'];
  onlyMix: Say['model'];
  groupMix: Say['model'];
  /** What Boo really says when it hears the biggest group, with the app's own rule for signs that do not agree. `open`: the version anybody can build, without the trained model. */ boo: Say['model'];
  open: Say['model'];
  usual: boolean
};
const says: Say[] = [], cuts: Record<string, string> = {};
for (const [map, m] of Object.entries(input.maps)) {
  const here = all.filter((r) => r.map === map),
    enough = ASKED.every((t) => here.filter((r) => r.t === t && r.date < half).length >= MIN_ROWS),
    cut = enough ? half : middle(here);
  cuts[map] = cut.slice(0, 10);
  const before = here.filter((r) => r.date < cut),
    model = train(before, { [map]: m })[map],
    n = lettersOf(m).length,
    grade = (p: number[], y: number): Say['model'] => {
      const top = Math.max(...p);
      return [top, p.indexOf(top) === y, -Math.log(Math.max(1e-4, p[y]))];
    };
  for (const t of ASKED) {
    const past = before.filter((r) => r.t === t),
      base = Array.from({ length: n }, (_, i) => past.filter((r) => r.y === i).length / past.length),
      top = base.indexOf(Math.max(...base)),
      table = new Map<string, number[]>(),
      crowds = new Map<string, number[]>(),
      put = (m: Map<string, number[]>, k: string, y: number) => {
        const c = m.get(k) ?? base.map(() => 0);
        c[y]++;
        m.set(k, c);
      };
    for (const r of past) {
      put(table, r.state, r.y);
      const k = standKey(r.stand![0], lettersOf(m));
      if (k) put(crowds, k, r.y);
    }
    const letters = lettersOf(m), signsAt = (l: Map<string, number[]>): Record<string, Signs> => ({ [t]: Object.fromEntries([...l].filter(([k]) => !/^0+$/.test(k))
      .map(([k, c]) => [k, Object.fromEntries(c.map((v, i) => [letters[i], v]))])) }), looks = signsAt(table), stands = signsAt(crowds),
      shares = (l: Likely) => letters.map((x) => (x === l.site ? l.share : l.rest.find((y) => y[0] === x)![1]));
    for (const r of here.filter((x) => x.t === t && x.date >= cut && x.x.some((v) => v))) {
      // The app's own rule: nothing is said below MIN_LIKE rounds. For the loss, the usual share of the sites stands in.
      const own = table.get(r.state),
        n = own?.reduce((a, b) => a + b, 0) ?? 0,
        c = own && n >= MIN_LIKE ? own : base,
        s = c.reduce((a, b) => a + b, 0);
      const [all5, five] = r.stand!,
        chance = (n: number[], x = r.x) => ask(model[t], x, n.some((v) => v) ? n : null).p,
        told = (n: number[], x = r.x) => grade(chance(n, x), r.y),
        key = standKey(all5, lettersOf(m)),
        crowd = key ? crowds.get(key) : undefined,
        many = crowd?.reduce((a, b) => a + b, 0) ?? 0,
        both = (p: number[], ...c: (number[] | null)[]) => {
          const l = [p, ...c.filter((x) => x !== null)];
          return grade(p.map((_, i) => l.reduce((a, x) => a + x[i], 0) / l.length), r.y);
        },
        byAbility = c === base ? null : c.map((v) => v / s),
        byGroup = many >= MIN_LIKE ? crowd!.map((v) => v / many) : null;
      // The app's own steps: the counts of the group and of the abilities, the average with the model, then the rule that names a site or none.
      const signs = nowLikely(looks, r.state, letters, t), heard = groupLikely(stands, key, letters, t)?.crowd ?? null,
        alone = chance(biggest(all5)), mixed = heard ? alone.map((v, i) => (v + shares(heard)[i]) / 2) : alone,
        final = (p: number[] | null, rule = true): Say['model'] => {
          if (!p) return [0, false, grade(base, r.y)[2]];
          const [share, ok, loss] = grade(p, r.y), { clear } = settle({ site: letters[p.indexOf(share)], share }, rule ? [signs, heard] : []);
          return [clear ? share : 0, ok, loss];
        }, plain = heard ?? signs;
      says.push({
        mix: both(chance([], r.x), byAbility),
        onlyMix: both(chance(biggest(all5), r.x.map(() => 0)), byGroup),
        groupMix: both(chance(biggest(all5)), byGroup),
        boo: final(mixed),
        // The public version goes by one count. Holding back when the two counts differ did not make it right more often (tried on 28 December 2026).
        open: final(plain && shares(plain), false),
        game: r.game,
        map,
        all: told(all5),
        group: told(biggest(all5)),
        late: told(biggest(five)),
        only: told(biggest(all5), r.x.map(() => 0)),
        crowd: many >= MIN_LIKE ? grade(crowd!.map((v) => v / many), r.y) : [0, false, grade(base, r.y)[2]],
        model: grade(ask(model[t], r.x, null).p, r.y),
        counts: c === base ? [0, false, grade(base, r.y)[2]] : grade(c.map((v) => v / s), r.y),
        usual: top === r.y
      });
    }
  }
}
const mean = (l: number[]) => +(l.reduce((a, b) => a + b, 0) / Math.max(1, l.length)).toFixed(4);
const sum = (l: Say[], k: 'model' | 'counts' | 'all' | 'group' | 'late' | 'only' | 'crowd' | 'mix' | 'onlyMix' | 'groupMix' | 'boo' | 'open') => {
  const named = l.filter((s) => s[k][0] >= CLEAR);
  return {
    named: mean(l.map((s) => +(s[k][0] >= CLEAR))),
    said: mean(named.map((s) => s[k][0])),
    right: mean(named.map((s) => +s[k][1])),
    answers: named.length,
    loss: mean(l.map((s) => s[k][2]))
  };
};
// How sure is the difference? Whole matches are drawn again, because rounds of one match belong together.
let seed = 7;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
  games = [...Map.groupBy(says, (s) => s.game).values()].map((l) => [
    l.reduce(
      (n, s) => n + s.counts[2] - s.model[2],
      0
    ), l.length, l.reduce((n, s) => n + s.model[2] - s.group[2], 0)
  ]);
const range = (k: 0 | 2) => {
  const draws = Array.from({ length: 2000 }, () => {
    let a = 0, b = 0;
    for (let i = 0; i < games.length; i++) {
      const g = games[Math.floor(rnd() * games.length)];
      a += g[k];
      b += g[1];
    }
    return a / b;
  }).sort((a, b) => a - b);
  return [draws[50], draws[1949]].map((v) => +v.toFixed(4));
};
const out = {
  rows: says.length,
  matches: games.length,
  usual: mean(says.map((s) => +s.usual)),
  model: sum(says, 'model'),
  counts: sum(says, 'counts'),
  mix: sum(says, 'mix'),
  gain: range(0),
  stand: {
    all: sum(says, 'all'),
    group: sum(says, 'group'),
    late: sum(says, 'late'),
    only: sum(says, 'only'),
    counts: sum(says, 'crowd'),
    onlyMix: sum(says, 'onlyMix'),
    groupMix: sum(says, 'groupMix'),
    boo: sum(says, 'boo'),
    open: sum(says, 'open'),
    gain: range(2)
  },
  cuts,
  maps: Object.fromEntries(Object.keys(input.maps).map((m) => {
    const l = says.filter((s) => s.map === m);
    return [m, { model: sum(l, 'model'), counts: sum(l, 'counts'), group: sum(l, 'group') }];
  }))
};
console.log(JSON.stringify(out, null, 1));
writeFileSync(join(import.meta.dirname, '../public/results/site-model-check.json'), JSON.stringify(out));
