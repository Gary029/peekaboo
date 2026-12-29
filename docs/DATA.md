# Match data: where it lives and how to rebuild the results

You do not need the match data to run the app. The counts it shows are in `public/results/`.

## Try the method without the data

`npm run sample` runs the habit test on made-up matches: 24 invented teams, some players with a planted habit, the rest only chance. It uses the app's own rule for a habit (`isHabit` in `src/cards.ts`) and the same steps as the real test (`pipeline/habit-check.ts`): learn from earlier matches, count in the next one, compare with other teams. It shows that the rule finds the planted habits and almost nothing when none is planted. It does not read the licensed match format, so it cannot rebuild the files in `public/results/`.

## The rules
- The GRID match data is licensed for this hackathon. The files and extracts of them never go into this repository. The MIT licence covers our code, not the data.
- `scripts/check-no-data.mjs` runs before every commit and push. It stops the file types and names that match data uses. It does not read what is inside a file, so look at new result files yourself.
- Boo's trained model (`public/model/`) is made from the match data, so it is not published either. Without it, Boo uses plain counts.

## What we hide in the bot files
One match is a small sample. Before this rule, most numbers in a single match were 1, which can point to one round. Hiding small counts is a normal method in official statistics; the US health agency CMS, for example, [does not show counts from 1 to 10](https://www.hhs.gov/guidance/document/cms-cell-suppression-policy).

| File in `public/results/bots/` | What it holds | What is hidden |
| --- | --- | --- |
| One team, map and side | For each match: date, opponent, rounds, who played which agent, and the abilities a player used in **at least 5 rounds** at one place in one part of the round (before it, the first 20 seconds, later) | Every number under 5, the exact seconds, and all walks |
| `everyone-*`, `agents-*` | All teams together: walks and abilities for each agent with at least 100 rounds | Every number under 5. Agents with fewer rounds walk like everyone |

**How the gaps are filled:** when a round is played, the hidden part of a match becomes what players of that agent usually do. It is not a guess of the real number.

**What it costs** (`npm run check:bots`, 218 player matches in 2026): how often bots use an ability is 7.8 points away from the real player, against 1.0 without hiding. The error of their places is 3% higher (log loss). A habit seen in at least half of the rounds is almost always kept (98% of 1,263, in a separate test on all matches).

**Limits:** this makes it much harder to work back to a round, but hiding numbers is never perfect. It is our own reading of the licence, and the organisers have not reviewed it.

**Other files with numbers from one match:** the last match of a habit (`usual.json`, `look-back.json`) and a team against Cloud9 GC (`live.json`) also hide 1 to 4. The app then says "1 to 4 of 12 rounds". A zero is shown.

**The matches behind a habit** (`habit-matches.json`): for each match the date, the opponent, the rounds played and the count. 1 to 4 is hidden. When a hidden number could be worked out from the total, the next smallest number is hidden too and shown as "5 or more". The app lists single rounds only when the match data is on that computer (`npm run dev` reads `evidence.json` from the private folder); a build never contains them.

**Files that name single rounds:** `watch.json`, `surprises.json` and `pistol.json` are short lists of examples to watch. An entry has the date, opponent, map, round number and who won. The first two also name the one play it is about: the player, agent, side, patch, ability or gun, place and second, with our counts of how rare it is. `pipeline/watch.test.ts` fails if another field appears. GRID's match numbers and the chance of winning second by second were taken out on 26 December 2026; older commits still have them.

The limit is `HIDE` in `src/bots.ts`. `pipeline/bot-files.test.ts` fails if one of these files shows a smaller number, and `pipeline/watch.test.ts` fails if a GRID match number comes back. Matches that a user adds stay exact, because they never leave the browser.

## Set it up
1. Clone [the data repository](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter) outside this folder. Read its licence first.
2. Copy `.env.example` to `.env` and set `STL_DATA_DIR` to that folder.

## Rebuild
```
npm run add:data -- --dry-run   # shows every step, runs nothing
npm run add:data                # runs them in order and stops at the first error
```

This is the only list of steps we keep: it is in `pipeline/add-data.ts`. After a change to the gear format, run `npm run extract:gear -- --refresh`.
