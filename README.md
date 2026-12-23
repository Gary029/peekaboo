# Peekaboo

VALORANT scouting that goes from "this round was unusual" to "practise this". Built for Cloud9 GC in the
Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 (Category 1).

- **Boo** lists opponent rounds where a player broke their own pattern.
- **Pe** shows the habits our own team gives away, next to what other teams do.
- **Eka** turns both into three practice cards, saved plans and a one-page printout.

A map view shows where abilities and the Operator are used, with place names and sample sizes.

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
| Can we tell where a player will use an ability? | 6.6% lower error (log loss) than the league average, on 37,209 plays |
| Do the habits on the cards come back? | 884 habits: 63% of rounds before, 51% in the next match, 28% for other teams |
| Do rare plays come back? | At least once in the player's next match in 27% of 2,258 cases |

Limits: this covers Lotus and Haven only. Unusual does not mean good, and we have not shown that any of this wins rounds. An earlier version
of the score had already been checked on 2026 matches, so that year was not fully unseen. Attack site and timing could not be predicted, so they are left out.

## Build the results again

With the match data in place (below) and its path in `.env`:

```
npm run extract
npm run export:map
npm run export:watch
npm run check:habits
npm run check:watch
```

## Match data

The GRID match data is licensed and is never in this repository. Clone
[the data repository](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter)
outside this folder and set `STL_DATA_DIR` to its path. Commits and pushes that contain
match data are stopped by `scripts/check-no-data.mjs`.

Match data is provided by GRID. This project is not endorsed by Riot Games. Place names come from [valorant-api.com](https://valorant-api.com).
The code is under the [MIT licence](LICENSE). How it was built: [docs/BUILD_LOG.md](docs/BUILD_LOG.md).
