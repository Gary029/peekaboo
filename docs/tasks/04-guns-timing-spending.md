# Task 4: guns and timing for Boo, spending for Pe

Read `AGENTS.md` first. Gary's goal: Pe, Eka and Boo should each have a similar amount to do. Today Boo only shows abilities used from a rare place.
Keep every existing number the same. Do not change `pipeline/read-series.ts`, `rounds/` or `routes/`.

## Part 1: read the gear
New `pipeline/read-gear.ts` (pure, takes lines, like `read-routes.ts`) and `pipeline/gear.ts` (workers, like `routes.ts`; default 4 workers; skips files that exist). Output: `<PEEKABOO_DERIVED_DIR>/gear/<series>.json`, only for matches on `MAPS`. Never in this repository.
- `round-ended-freezetime` has the full state: `seriesState.games[].teams[]` with `loadoutValue`, `money`, and `players[].inventory.items[]` (`id`, e.g. `vandal`; `equipped` means the player owns it, not that it is in their hands).
- After that, `player-pickedUp-item` and `player-dropped-item` change what a player owns. A player who dies owns nothing.
- Follow the same rules as `read-series.ts` for sessions, restarted rounds and rolled-back rounds and games.
- For each round and player keep: guns owned when the buy phase ends, and each later change with its time.
- We know which guns a player owns, not which one is in their hands. Every text must say "had" or "carried", never "was holding" or "shot with".

## Part 2: Boo, two new kinds of surprise
Boo gets three groups: **Unusual place** (today's list, unchanged), **Unusual time**, **Unusual gun**. A choice above the list picks the group; hide a group with no entries and say so when all are empty. New file `public/results/surprises.json`; leave `watch.json` as it is.
- Same people and comparison as `export-watch.ts`: 2026 opponents, latest line-up, one match judged by the player's other matches, at least 15 earlier uses or rounds, `chance()` below 0.06, not old Lotus or old Pearl.
- **Time**: the player's first use of an ability in a round, in bands: before the start, 0-15 s, 15-30 s, 30-60 s, later. Bands have hard edges, so also require that at most 6% of the player's other uses were within 10 s of this one.
- **Gun**: only rounds where the team's gear is worth 19,000 or more, not rounds 1 and 13. The main gun when the buy phase ends, and only `operator`, `outlaw`, `marshal`, `odin`, `ares`, `judge` or `bucky` can be a surprise.
- Each entry shows: player, ability or gun, match, date, round, own count of own total, other teams' share, what they usually do, won or lost, and the gun they carried when they used the ability. Buttons "Practise an answer" and, for time, "See it on the map", as today. At most 10 per opponent and map.
- Also in Boo, **With and without the Operator**: for a player with at least 15 rounds with it and 15 without on the same map, side and agent, show how the time of their first use of one ability changes, if the shares differ by 20 points or more. If fewer than 5 cases exist in all, leave this out and say so.

## Part 3: Pe, spending
In Pe, for the opponent (and for us in "What we give away"): how many rounds with low (under 10,000), part (10,000 to 18,999) and full (19,000 or more) team gear, and rounds won in each, next to other teams. Leave out rounds 1 and 13. Also: after a lost round, how often they spend low, part or full, next to other teams. Below 15 rounds show "not enough data". Use the values already in `rounds/`.

## Part 4: check
`npm run check:gear`: learn from earlier matches, test on the player's next match on the same map, side and agent.
- Time habits (15 or more uses, 2 or more matches, blended share 40% or more and 15 points above others): share before, in the next match, and for others. An early test by Gary's other tool found about 865 habits: 77%, 66%, 44%. Say why if you get something far from that.
- Gun surprises and time surprises: how often the rare thing comes back at least once in the player's next match.
- Write the results to `public/results/gear-check.json` and one line in Boo and in the README table. If a check is bad, write the bad number.

## Done when
- Tests with made-up rounds cover gear reading (pickup, drop, death, rolled-back round), both surprise rules and spending.
- Ten numbers on screen match a separate recount (see `.junie/skills/recount/SKILL.md`; open the file if the skill is not offered).
- `npm run build`, `npm run check:data` and `node --test "pipeline/*.test.ts"` pass. The page works at 1280 and 375 px with no sideways scrolling.
- `docs/BUILD_LOG.md` has a new line: tool "Junie (JetBrains, command line)". Leave "what a person changed" for Gary.
- Nothing is committed, pushed or put online. Other files under `docs/` and `AI_SHOWCASE.md` may appear while you work; leave them alone.
