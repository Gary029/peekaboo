# Peekaboo

**Try it:** the online version is moving to a new address. Until then, it runs on your computer in two commands (below).

VALORANT scouting that goes from "they usually do this" to "practise this", and warns you about the surprises. Built for Cloud9 GC in the
Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 1).

- **Pe** (know it) shows what an opponent's players usually do: who takes the first fight, where they start, who holds the Operator
  and where they use abilities, next to what other teams do. It also shows how the team spends. The same screen shows what Cloud9 GC gives away.
- **Eka** (practise it) writes a match plan: what happened last time, at most three "if we see this, we do that" calls, and one job for each Cloud9 GC player. A practice plan says which map to start with, what to practise and when to play a scrim. The coach can change every word.
- **Boo** (spot it) lists opponent rounds where a player broke their own pattern: a rare place, a rare time or a rare gun.

A map view, in 2D or 3D with measured ground height, shows where abilities and the Operator are used. Filter it by side, player, agent, ability, patch or the exact five agents.
How it works: [docs/METHOD.md](docs/METHOD.md). How AI tools built it: [AI_SHOWCASE.md](AI_SHOWCASE.md).

**Talk to Boo:** say what you see ("two abilities near A, 30 seconds in") and Boo answers aloud with what usually followed in past rounds, or says that it is still open. *Live match* mode is for watching the opponent's other matches or a recording. Riot's event rules do not allow devices like this in the match area. *Training* mode reads a script of the opponent's round to the teammates who copy them, ten tries, with each ability about as often as in real rounds. Our own players have their side too: they choose their name, hear their job from the match plan, ask questions ("what if I see the Alarmbot?") and say after each try if they did it. The odds come from a small machine-learning model (logistic regression, 14 KB, in the browser). Boo says which signs it leaned on and shows the plain counts beside it. The data licence keeps the trained file out of this repository: `npm run train:site` makes it from the match data, and without it Boo uses the counts.

**Playstyle:** a short label for each player and team, such as "First fighter" or "Operator team", next to others on the same agent, map and side. Agents also show their type (Duelist, Initiator, Controller, Sentinel), with the team's usual mix and a type filter on the map.

**Pistol rounds:** what each player repeats in rounds 1 and 13, what the team does after a lost pistol, and how often saving or buying won the next two rounds. A habit can become an extra drill.

**When the spike goes down:** what teams won with more, even or fewer players alive, where and when this opponent plants, and which abilities they use after it.

**To take away:** a coach page, player jobs, a practice sheet, text for Discord, and a list of rounds to watch as CSV. VALORANT cannot load any of these as bots or settings, so people follow them by hand.

**Practice round:** bots built from the opponent's real players walk the map against a plan you draw, or against Cloud9 GC's own bots.
Choose the matches they learn from, change a bot's agent or play style, choose a site they lean to, repeat the same round by its number, and turn on a voice that reads the calls.
Bots do not shoot and nobody wins.

**My page:** a Cloud9 GC player picks their name and sees their job, who to watch, what opponents can read about them and one thing to practise.

**Add your matches:** load a CSV file with notes from scrims. They count for the bots, ability habits, Eka's calls and the map, and stay in your browser. Peekaboo then checks itself on them: did Boo name the right site, and did the habits come back? A new team becomes a new opponent. New match files: `npm run add:data` (`-- --dry-run` shows the steps).

**For AI tools:** the server has a read-only MCP address with teams, rare plays, practice rounds, what happens after the plant and what usually follows a sign, for Claude or for WebStorm's AI tools. See [server/README.md](server/README.md).

## Run it

```
npm install
npm run dev
```

Needs Node 22.18 or newer. The results in `public/results` are included, so the match data is not needed to try it.
Saving plans to a database is optional: see [server/README.md](server/README.md). Without it, plans stay in the browser.

Tests: `npm test`, and `npm test` in `server/`.

## Does it hold up?

Each test learns from earlier matches and is checked on later ones.

| Question | Result |
| --- | --- |
| Can we tell where a player will use an ability? | 7.9% lower error (log loss) than the league average, on 44,364 plays |
| Do ability habits come back? | 1,223 habits: 67% of rounds before, 57% in the next match, 30% for other teams |
| Do players keep taking the first fight? | Barely. 207 habits: 47% of rounds before, 31% in the next match, 26% for others on the same agent |
| Is Boo's small model better than counting? | Yes, on all four maps. In 349 later matches it named a site in 40% of moments and was right 79% of the time. Counting alone: 24% and 73%. Only rounds with a plant are in this test, and every ability and kill was known |
| Does it help to tell Boo where they stand? | Yes. With only their biggest group told ("three at A"), Boo named a site in 54% of the same moments and was right 79% of the time; with all attackers told, 50% and 81%. Told five seconds late: 53% and 77%. Ten seconds late it helped no more than nothing, so Boo forgets positions after five seconds. Without the trained model, counting the group alone gives 45% and 76% |
| Do the plain counts hold up? | Asked at 15, 25, 35 and 45 seconds in later matches: when they named a site and the spike went down, it was that site 74% of the time (3,272 answers). Always saying the most common site: 56%. In 39% of those answers there was no plant |
| Do they start in the same place? | 1,789 habits: 41% before, 29% next, 17% for others |
| Does the same player hold the Operator? | 530 habits: 32% before, 22% next, 4% for others |
| Do rare plays come back? | At least once in the player's next match in 27% of 2,611 cases |
| Do unusual times and guns come back? | At least once in the player's next match: 36% of 1,416 times, 21% of 494 guns |
| Do playstyle labels come back? | 84 player labels: 80% still leaned the same way in later matches, 35% were strong enough for the same label (about 9% by chance). Only 8 team labels, too few to test well |
| Do pistol habits come back? | 1,807 tests: seen in 77% of pistol rounds before, 40% in the next one, 24% for other teams. The last pistol plant site told us nothing (42%, others 42%) |
| Do plant sites come back? | Partly: 0.71 correlation between earlier and later matches, on 19 team and map pairs. Plant time (0.01), attack wins (0.23) and retake wins (-0.15) do not |
| Do after-plant abilities come back? | Not known. No habit had enough later rounds to test, and the screen says so |
| Do the best past answers to a habit keep working? | No. 67 answers: 23 points more wins earlier, 1 point fewer later (between 5 fewer and 3 more). So the app does not call them advice |

Limits: this covers Lotus, Haven, Split and current Pearl (patch 11.08 onward); the two Lotus layouts are counted separately and older Pearl is excluded. Unusual does not mean good, and we have not shown that any of this wins rounds. An earlier version
of the score had already been checked on 2026 matches, so that year was not fully unseen. Attack site and timing could not be predicted, so past plants are shown as background only.

## Build the results again

With the match data in place (below) and its path in `.env`:

```
npm run extract
npm run export:map
npm run export:slices
npm run export:heights
npm run extract:routes
npm run extract:gear
npm run export:bots
npm run export:watch
npm run export:surprises
npm run export:spending
npm run export:usual
npm run export:answers
npm run export:spike
npm run export:styles
npm run export:pistol
npm run check:usual
npm run check:habits
npm run check:bots
npm run check:watch
npm run check:gear
npm run check:answers
npm run check:spike
npm run check:styles
npm run check:pistol
```

Notes on the newer checks:
- **Guns** are what a player had, not what was in their hands. Pistol rounds are left out, and old Lotus and old Pearl are not used.
- **Unusual times** never include uses before the round starts. 704 timing habits were seen in 78% of rounds before, 66% in the next match and 44% for other teams.
- **Timing with and without the Operator** is left out: only 2 cases had enough rounds.
- **Past answers** use 10,802 rounds in which both teams had full gear, with whole matches kept apart. An answer needs 10 rounds with it and 10 without.
- After an update to the gear format, run `npm run extract:gear -- --refresh`.

## Match data

The GRID match data is licensed and is never in this repository. Clone
[the data repository](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter)
outside this folder and set `STL_DATA_DIR` to its path. Commits and pushes that contain
match data are stopped by `scripts/check-no-data.mjs`.

Match data is provided by GRID. This project is not endorsed by Riot Games. All 3D characters and toy guns are our own designs, made in code (`src/toys.ts`, `src/mochi.js`); no VALORANT pictures or models are used. Place names come from [valorant-api.com](https://valorant-api.com).
The code is under the [MIT licence](LICENSE). How it was built: [docs/BUILD_LOG.md](docs/BUILD_LOG.md).

If Peekaboo helps you, a star is welcome.
