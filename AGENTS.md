# Guide for coding agents

Peekaboo is a VALORANT scouting app: a React and three.js website (`src/`), scripts that turn match data into counts (`pipeline/`), and an optional Node server (`server/`). TypeScript runs directly in Node, with no build step for scripts. Import local files with their `.ts` ending.

## Commands
| To do this | Run |
| --- | --- |
| Start the app | `npm install`, then `npm run dev` (port 5173) |
| Test | `npm test` (about 250 tests, no match data needed) |
| Check types and build | `npm run build` |
| Test one file | `node --test pipeline/site-model.test.ts` |
| Test the server | In `server/`: `npm install`, `npm run check`, `npm test`. Needs the [local database](server/README.md). Without it, run `node --test test/rounds.test.ts` |
| Check the screens | `python scripts/browser-checks.py`, then again with `375` for a phone. Needs Python with Playwright |
| Look for match data | `npm run check:data` |

One browser check alone: start `npm run dev -- --port 5180`, then `python scripts/live-browser-check.py 1280` (and `375`). Make sure port 5180 serves your copy, not another one.

Playwright's own Chromium freezes on the browser's speech feature. Switch `SpeechRecognition` off in a new browser check, as `scripts/my-page-browser-check.py` does. Real Chrome is fine.

`export:*`, `extract*`, `train:site` and most `check:*` commands need the licensed match data ([docs/DATA.md](docs/DATA.md)). Without it, do not run or guess them.

## Where things are
| Part | Files |
| --- | --- |
| Start of the app, choice of opponent and map | `src/main.tsx`, `src/data.ts` (shapes of the result files) |
| Pe: habits | `src/Pe.tsx`, `src/usual.ts`, `src/cards.ts` (the rule for a habit) |
| Eka: match plan and practice plan | `src/Plan.tsx`, `src/MatchPlan.tsx`, `src/match-plan.ts`, `src/practice-plan.ts` |
| Boo: unusual rounds | `src/Boo.tsx`, `pipeline/watch.ts`, `pipeline/surprises.ts` |
| Boo: voice and odds | `src/Live.tsx`, `src/listen.ts`, `src/live-logic.ts`, `src/site-model.ts` |
| Training and one player's page | `src/training.ts`, `src/player-side.ts`, `src/my-page.ts` |
| Map and 3D | `src/MapView.tsx`, `src/Map3D.tsx`, `src/map-effects.ts`, `src/toys.ts`, `src/mochi.js` |
| Practice round | `src/Practice.tsx`, `src/bots.ts`, `src/round.ts` (the server uses these too) |
| A coach's own matches | `src/own-rounds.ts`, `src/own-check.ts`, `src/AddMatches.tsx` |
| MCP and chat | `server/src/mcp.ts`, `server/src/rounds.ts`, `server/src/ask.ts` |

Tests for `src/` are in `pipeline/*.test.ts`, next to the tests for the scripts.

## Common changes
**What Boo understands or answers, such as "three at A":**
1. `src/listen.ts` turns the sentence into facts. 2. `src/site-model.ts` holds the odds and forgets positions after five seconds. 3. `tell` in `src/live-logic.ts` writes the answer. 4. Add cases: sentences and odds in `pipeline/site-model.test.ts`, answers in `pipeline/live.test.ts`. 5. Run `scripts/live-browser-check.py`.

**Add a map** (needs the match data):
1. Places in `pipeline/places.ts`. 2. The name in `MAPS` in `pipeline/map-counts.ts`. 3. If Riot rebuilt the map, also `mapVersion` there and the patch check in `src/own-rounds.ts`. 4. The map list in `scripts/four-maps-browser-check.py`. 5. Run `npm run add:data`: it makes the map's shape, sites, counts and Boo's model, in the right order. 6. Follow [the data skill](.junie/skills/add-match-data/SKILL.md) to check the result, and name the map in the README and `docs/RESULTS.md`. A new way of saying a site goes in `src/listen.ts`.

**Add a new agent or gun:** `src/agent-types.ts` and `src/ability-kinds.ts`, or `src/gun-kinds.ts`.

## Rules
- Never commit GRID match data, or an extract, cache or database made from it. Extracts go to `PEEKABOO_DERIVED_DIR`, outside this repository. The trained model in `public/model/` is private too.
- Never skip the git hooks with `--no-verify`.
- Read match data from `STL_DATA_DIR`. Stream the `.zst` files; do not unpack them to disk.
- Do not edit `public/results/` by hand. The scripts make it. New result files hold totals, scores, sample sizes and short round lists only. The rounds behind a count (`evidence.json`) stay private.
- Lotus before patch 12.05 and Pearl before patch 11.08 are separate maps. Never add their rounds to the current ones.
- Every number on screen shows its sample size. Below the minimum, show "not enough data".
- Test on matches played later than the ones learned from.
- No VALORANT pictures, sounds or models. Our art is made in code.
- Write short, plain English on screen and in the docs. Do not claim that the app wins rounds or predicts a match.
- Keep each fact in one place: results in [docs/RESULTS.md](docs/RESULTS.md), method in [docs/METHOD.md](docs/METHOD.md), features in [docs/FEATURES.md](docs/FEATURES.md). When a number changes, search the README and `AI_SHOWCASE.md` for it too.
- Log each task in [docs/BUILD_LOG.md](docs/BUILD_LOG.md): tool, what it did, what a person changed.
