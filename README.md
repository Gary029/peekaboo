# Peekaboo

**Try it:** the online version is moving to a new address. Until then, it runs on your computer in two commands (below).

VALORANT scouting that goes from "they usually do this" to "practise this", and warns you about the surprises. Built for Cloud9 GC in the
Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 1).

- **Pe** (know it) shows what an opponent's players usually do: who takes the first fight, where they start, who holds the Operator
  and where they use abilities, next to what other teams do. The same screen shows what Cloud9 GC gives away.
- **Eka** (practise it) turns habits into three practice cards, saved plans and a one-page printout.
- **Boo** (spot it) lists opponent rounds where a player broke their own pattern.

A map view, in 2D or 3D with measured ground height, shows where abilities and the Operator are used.

**Practice round:** bots built from the opponent's real players walk the map against a plan you draw, or against Cloud9 GC's own bots.
Choose the matches they learn from, change a bot's agent or play style, load your own rounds from a CSV file, and turn on a voice that reads the calls.
Bots do not shoot and nobody wins.

**For AI tools:** the server has a read-only MCP address with teams, rare plays and practice rounds, for Claude or for WebStorm's AI tools. See [server/README.md](server/README.md).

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

Limits: this covers Lotus, Haven, Split and current Pearl (patch 11.08 onward); the two Lotus layouts are counted separately and older Pearl is excluded. Unusual does not mean good, and we have not shown that any of this wins rounds. An earlier version
of the score had already been checked on 2026 matches, so that year was not fully unseen. Attack site and timing could not be predicted, so past plants are shown as background only.

## Build the results again

With the match data in place (below) and its path in `.env`:

```
npm run extract
npm run export:map
npm run export:heights
npm run extract:routes
npm run export:bots
npm run export:watch
npm run export:usual
npm run check:usual
npm run check:habits
npm run check:bots
npm run check:watch
```

## Match data

The GRID match data is licensed and is never in this repository. Clone
[the data repository](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter)
outside this folder and set `STL_DATA_DIR` to its path. Commits and pushes that contain
match data are stopped by `scripts/check-no-data.mjs`.

Match data is provided by GRID. This project is not endorsed by Riot Games. Place names come from [valorant-api.com](https://valorant-api.com).
The code is under the [MIT licence](LICENSE). How it was built: [docs/BUILD_LOG.md](docs/BUILD_LOG.md).
