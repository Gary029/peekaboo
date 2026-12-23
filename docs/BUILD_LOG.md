# Build log

| Date | Tool | Task | Problems and human changes |
| --- | --- | --- | --- |
| 2026-12-23 | Claude Code | Mascot design in three.js | Gary chose the Mochi style from three options |
| 2026-12-24 | Claude Code | Project setup and data protection | |
| 2026-12-24 | WebStorm | Opened the project, ran the shared `build` and `dev` run configurations | The New Project wizard replaced `package.json`; restored |
| 2026-12-24 | Claude Code | Match reader, surprise score and tests | Set-up abilities got the agent from the previous map; fixed and covered by a test |
| 2026-12-24 | Claude Code | First score test on all 857 matches | Site and timing habits failed the test; player utility placement passed on 2026 matches |
| 2026-12-24 | JetBrains Air (Claude Code) | Map view for Lotus and Haven: `export:map` writes per-cell ability and Operator counts to `public/results/map.json` (200 KB); `MapView` heatmap with filters, counting tests on made-up rounds | A direct count from the round files matched the screen (FlyQuest Red, Lotus defence, Trapwire: 22 of 86 rounds, every cell). No human changes yet; awaiting Gary's Review Code |
| 2026-12-24 | Claude Code | Reviewed the map view made in Air | Only the first use of an ability per round was counted (31% of uses were in several squares), and player round totals skipped quiet rounds; both fixed, then all 17,165 square counts matched a separate recount |
| 2026-12-24 | Claude Code | PostgreSQL in Docker and a small server for coaches' plans | 5 tests pass; not connected to the app yet |
| 2026-12-24 | Claude Code | Map view: Lotus split at patch 12.05, place names, turned to match the game's minimap, and the rounds behind each number (local only, because the licence forbids publishing them) | A separate recount matched all 18,381 square and 9,732 place counts; 26 pipeline and script tests pass; checked at 1200 and 390 px |
| 2026-12-24 | Claude Code | Eka: three practice cards from the clearest habits, saved plans, a printed page. `check:habits` tests the card rule on each player's next match | 947 habits: seen in 65% of rounds before, 53% in the next match (forecast 52%), 29% for other teams. All 17 card numbers matched a separate recount; 32 app and 5 server tests pass |
| 2026-12-24 | Claude Code | Boo (rounds to watch), Pe (our habits) and one shared match-up; surprise score moved to place names with old and new Lotus apart | Score on 37,209 later plays: 6.6% lower error than the league average. After a rare play, the same place was used at least once in the next match in 27% of 2,474 cases. 53 Boo rounds and 7 Pe habits matched a separate recount; 37 app tests pass |
| 2026-12-24 | Claude Code | Boo's top round was a Turret dropped in the attackers' own spawn: rare but meaningless. Plays in a team's own spawn are now skipped everywhere | New numbers replace the ones above: 884 habits, 63% before, 51% next match, 28% other teams. 48 Boo rounds, 38 app tests |
