# Peekaboo

**Try it:** the online version is moving to a new address. Until then, it runs on your computer in two commands (below).

VALORANT scouting that goes from "they usually do this" to "practise this", and warns you about the surprises. Built for Cloud9 GC in the
Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 1).

- **Pe** (know it) shows what an opponent's players usually do: who takes the first fight, where they start, who holds the Operator
  and where they use abilities, next to what other teams do. It also shows how the team spends. The same screen shows what Cloud9 GC gives away.
- **Eka** (practise it) turns habits into three practice cards, saved plans and a one-page printout, with what other teams did against each habit.
- **Boo** (spot it) lists opponent rounds where a player broke their own pattern: a rare place, a rare time or a rare gun.

A map view, in 2D or 3D with measured ground height, shows where abilities and the Operator are used. Filter it by side, player, agent, ability, patch or the exact five agents.
How it works: [docs/METHOD.md](docs/METHOD.md). How AI tools built it: [AI_SHOWCASE.md](AI_SHOWCASE.md).

**When the spike goes down:** what teams won with more, even or fewer players alive, where and when this opponent plants, and which abilities they use after it.

**To take away:** a coach page, player notes, a drill sheet for a custom game, text for Discord, and a list of rounds to watch as CSV. VALORANT cannot load any of these as bots or settings, so people follow them by hand.

**Practice round:** bots built from the opponent's real players walk the map against a plan you draw, or against Cloud9 GC's own bots.
Choose the matches they learn from, change a bot's agent or play style, choose a site they lean to, repeat the same round by its number, and turn on a voice that reads the calls.
Bots do not shoot and nobody wins.

**Your own rounds:** load a CSV file with notes from scrims. They count for the bots, ability habits, Eka's cards and the map, and stay in your browser. A new team becomes a new opponent. New match files: `npm run add:data` (`-- --dry-run` shows the steps).

**For AI tools:** the server has a read-only MCP address with teams, rare plays, practice rounds and what happens after the plant, for Claude or for WebStorm's AI tools. See [server/README.md](server/README.md).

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
| Do the habits on the cards come back? | 1,223 habits: 67% of rounds before, 57% in the next match, 30% for other teams |
| Do players keep taking the first fight? | 1,060 habits: 44% of rounds before, 36% in the next match, 20% for others |
| Do they start in the same place? | 1,789 habits: 41% before, 29% next, 17% for others |
| Does the same player hold the Operator? | 530 habits: 32% before, 22% next, 4% for others |
| Do rare plays come back? | At least once in the player's next match in 27% of 2,611 cases |
| Do unusual times and guns come back? | At least once in the player's next match: 36% of 1,416 times, 21% of 494 guns |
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
npm run check:usual
npm run check:habits
npm run check:bots
npm run check:watch
npm run check:gear
npm run check:answers
npm run check:spike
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

Match data is provided by GRID. This project is not endorsed by Riot Games. Place names come from [valorant-api.com](https://valorant-api.com).
The code is under the [MIT licence](LICENSE). How it was built: [docs/BUILD_LOG.md](docs/BUILD_LOG.md).

If Peekaboo helps you, a star is welcome.
