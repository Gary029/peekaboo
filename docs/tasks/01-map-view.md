# Task 1: map view for Lotus and Haven

Read `AGENTS.md` first. Its rules win over anything here.

## Goal
A coach picks an opponent and sees where that team uses each ability, and where its Operator stands.

## Part 1: results file
Write `pipeline/export-map.ts` and an `export:map` script in `package.json`.
- Read rounds from `DERIVED_DIR/rounds/*.json` (types in `pipeline/types.ts`). Keep only rounds whose game and session are `session_valid` in `meta/games.csv`; `pipeline/habits.ts` shows how.
- Maps: `lotus` and `haven`. Teams: Cloud9 GC (team id `3429`) and every team it played on any map in 2026.
- Divide each map into square grid cells. Publish counts per cell only. Never publish raw events, exact positions, event ids or timestamps.
- Ability counts by team, map, side, player, agent, ability and cell. Count each ability once per player per round.
- Operator counts by team, map, side, player, agent, cell and time: 0-20 s, 20-40 s, later. Count a player once per time band per round.
- Include the rounds played for every team, map and side, so each number can read "18 of 26 rounds".
- Map outline: cells with enough kills and casts across all teams. Do not use Riot artwork.
- Write `public/results/map.json`, under 1 MB.

## Part 2: screen
Add `src/MapView.tsx` and show it under the mascots.
- Filters: team, map, side, player, agent, ability. Default to a real opponent with results on screen.
- Heatmap drawn on the outline, with a colour scale. Switch between Abilities and Operator.
- Placeable abilities first in the list (`PLACED` in `pipeline/plays.ts`).
- Click a cell to see its count, rounds and share. Under 15 rounds, say "not enough data".
- Works at 390 px wide and with the keyboard. Match `src/style.css`.
- Do not show a surprise score here. That is a later task.

## Done when
- `npm run build`, `npm test` and `npm run check:data` pass, with new tests for the counting that use made-up rounds.
- For one team, one map and one ability, a direct count from the round files equals the number on screen.
- `docs/BUILD_LOG.md` has a line for JetBrains Air: what it did and what a person changed.
- Nothing is committed or pushed. Gary reviews first with **Review Code**.
