# Task 3: four maps on screen, and a recount

Read `AGENTS.md` first. Start this only after task 2 is done and the results have been made again.

## Part 1: check the numbers
Use the `recount` skill on five habits for Split and five for Pearl. These round counts must also match (attack / defence): FlyQuest Red on Split 90 / 87, SEN Otters on Split 40 / 45, FlyQuest Red on Pearl 35 / 33, :3 on Pearl 50 / 50.
Then use the `peekaboo` MCP server (`list_teams`) and check that it gives the same round counts. Stop and report if anything differs.

## Part 2: the screen
- The map list, all three scouts, the 2D and 3D map, the plan page and the printed page work on all four maps.
- Place names do not cover each other on Split and Pearl at 1280 px and 375 px.
- The app opens on an opponent and map that has habits. It does today (FlyQuest Red on Haven), so keep that.
- Bug: "Open the map" always starts on FlyQuest Red and Haven. It must start on the opponent and map picked at the top.
- Update the numbers and the "Limits" line in `README.md` from the new check results. If a check got worse, write the worse number.

## Done when
- `npm run build`, `npm test` and `npm run check:data` pass.
- You show the recount table, and say how many of the 36 opponent and map choices show at least one habit. Before, it was 6 of 18.
- `docs/BUILD_LOG.md` has a new line: tool "Junie (JetBrains, command line)", what it did and the results. Leave "what a person changed" for Gary.
- Nothing is committed, pushed or put online.
