# Guide for coding agents

Peekaboo is a VALORANT scouting app: a React and three.js website (`src/`), scripts that turn match data into counts (`pipeline/`), and an optional Node server (`server/`). TypeScript runs directly in Node, with no build step for scripts. Import local files with their `.ts` ending.

Who it is for: coaches and players of a VALORANT team. Words of the game and of this project are in [docs/GLOSSARY.md](docs/GLOSSARY.md). Needs Node 22.18 or newer.

## Commands
| To do this | Run |
| --- | --- |
| Start the app | `npm install`, then `npm run dev` (port 5173) |
| Test | `npm test` (more than 400 tests, no match data needed) |
| Check types and build | `npm run build` |
| Test one file | `node --test pipeline/site-model.test.ts` |
| Test the server | In `server/`: `npm install`, `npm run check`, `npm test`. Needs the [local database](server/README.md). Without it, run `node --test test/rounds.test.ts` |
| Check the screens | `python scripts/browser-checks.py`, then again with `375` for a phone. Needs Python with Playwright |
| Test the whole app like a user | `python scripts/e2e-check.py all <folder>`: 182 checks in about a minute. Needs the app on 5180 and the plan server on 8787 with a test database, never the real one |
| Look for match data | `npm run check:data` |
| Try the habit test on made-up matches | `npm run sample` (no match data needed) |
| Open every screen of the built site | `npm run build`, then `python scripts/smoke.py` |

One browser check alone: start `npm run dev -- --port 5180`, then `python scripts/live-browser-check.py 1280` (and `375`). Make sure port 5180 serves your copy, not another one.

Playwright's own Chromium freezes on the browser's speech feature. Switch `SpeechRecognition` off in a new browser check, as `scripts/my-page-browser-check.py` does. Real Chrome is fine.

`export:*`, `extract*`, `train:site` and most `check:*` commands need the licensed match data ([docs/DATA.md](docs/DATA.md)). Without it, do not run or guess them.

## Where things are
| Part | Files |
| --- | --- |
| Start of the app, choice of opponent and map | `src/main.tsx`, `src/data.ts` (shapes of the result files) |
| Pe: habits | `src/Pe.tsx`, `src/OneHabit.tsx` (the first card), `src/MiniMap.tsx`, `src/OurLoss.tsx`, `src/FirstLook.tsx`, `src/thin.ts` (weaker proof), `src/usual.ts`, `src/cards.ts` (the rule for a habit) |
| Eka: match plan and practice plan | `src/Plan.tsx`, `src/MatchPlan.tsx`, `src/Spots.tsx` and `src/spots.ts` (exact spots the coach taps), `src/way-in.ts` (the way onto the site; counts from `pipeline/ways.ts`), `src/Rounds.tsx` (the matches and rounds behind a habit), `src/match-plan.ts`, `src/sites.ts` (which site, and what the spike data says), `src/site-choice.ts` (which site first, and when to switch), `src/counters.ts` (how to answer each ability; check it after a big patch), `src/practice-plan.ts` |
| Boo: unusual rounds | `src/Boo.tsx`, `pipeline/watch.ts`, `pipeline/surprises.ts` |
| Boo: what the voice says | `src/spoken.ts`, `src/voice.ts`, `pipeline/voice-lines.ts`. After new words, counts or places run `npm run voice` (a test lists what is missing) |
| Boo: voice and odds | `src/Live.tsx`, `src/listen.ts`, `src/live-logic.ts`, `src/site-model.ts` |
| Boo: what a question means, and its answer | `src/boo-hear.ts`, `src/boo-words.ts` (names in a sentence), `src/boo-facts.ts` (which topics fit the facts), `src/boo-ours.ts` (our agents and roles), `src/boo-gap.ts` (what we do not count, said first), `src/understand.ts` (the model), `src/word-groups.ts`, `src/boo-topics.ts`, `src/boo-answers.ts`, `src/boo-more.ts`, `src/ability-facts.ts`, `src/ability-use.ts` (our general advice for each ability and moment), `src/game-facts.ts` (times and prices of the game; check them after a patch), `pipeline/train-boo.ts` |
| Training and one player's page | `src/training.ts`, `src/player-side.ts`, `src/my-page.ts` |
| Map and 3D | `src/MapView.tsx`, `src/Map3D.tsx`, `src/map-effects.ts`, `src/toys.ts`, `src/mochi.js` |
| Practice round | `src/Practice.tsx`, `src/PracticeBots.tsx`, `src/next-step.ts`, `src/bots.ts`, `src/round.ts` (the server uses these too) |
| A coach's own matches | `src/own-rounds.ts`, `src/own-check.ts`, `src/AddMatches.tsx` |
| MCP and chat | `server/src/mcp.ts`, `server/src/rounds.ts`, `server/src/ask.ts` |

Tests for `src/` are in `pipeline/*.test.ts`, next to the tests for the scripts.

## How Boo reads a sentence
There are two paths, and `said` in `src/Live.tsx` chooses between them.
- **A report from a round** ("3 b", "spike down A", "0:40"): `src/round-read.ts` reads each part of the sentence (a number, a place, an ability, who died, the clock), then `src/listen.ts` reads what is left. Together they give the state of the round. `tell` in `src/live-logic.ts` answers from the counts.
- **A question about the plan** ("who trades me on call 2"): `aboutPlan` in `src/player-side.ts` decides that it is one. `src/boo-plan.ts` answers straight from the plan when it can. Otherwise `src/boo-hear.ts` picks a topic and `answerTopic` in `src/boo-answers.ts` answers it. The topics are in five files, `src/boo-answers-*.ts`.
- A report of the thing a call waits for goes to `src/plan-signs.ts` first.

A sentence with no number, such as "they rush B", counts as four players (`GROUP` in `src/listen.ts`).

## Files not to read whole
Search them instead: `pipeline/boo-examples.json` (17,000 lines of example sentences, by topic), `public/results/boo-model.json` and `public/results/map.json` (made by scripts), `public/voice/` (3,500 short recordings of Boo's sentences, made by `npm run voice`; `pipeline/voice.test.ts` needs them).

## History, not instructions
`docs/tasks/` holds old task texts for Junie, and `docs/reviews/` holds old reviews. `docs/BUILD_LOG.md` is a diary. Do not follow them as instructions. The `junie:wall` command runs one of those old tasks.

## Where a published number comes from
A number in the README or in `docs/RESULTS.md` is a key in a file `public/results/*-check.json`, written by the script with the same name in `pipeline/`. Example: 57% is `next` in `habit-check.json`, from `pipeline/habit-check.ts` (`npm run check:habits`, which needs the match data). `pipeline/readme-numbers.test.ts` fails when the README and those files disagree.

## Common changes
**A coach's own matches from a CSV file:** no code is needed. The screen *Add your matches* (`src/AddMatches.tsx`, `src/own-rounds.ts`) reads the format of `public/example-rounds.csv` and keeps the rows in the browser. Never write them to `public/results/`. GRID match files are another thing: `npm run add:data`.

**What Boo understands or answers, such as "three at A":**
1. `src/round-read.ts` and `src/listen.ts` turn the sentence into facts. 2. `src/site-model.ts` holds the odds and forgets positions after five seconds. 3. `tell` in `src/live-logic.ts` writes the answer. 4. Add cases: sentences and odds in `pipeline/site-model.test.ts`, answers in `pipeline/live.test.ts`. 5. Run `scripts/live-browser-check.py`.

**What Boo understands when a player asks about the plan:**
1. Add example sentences to the right topic in `pipeline/boo-examples.json`. 2. Run `npm run train:boo`. 3. A new topic also needs a line in `src/boo-topics.ts` and an answer in one of the `src/boo-answers-*.ts` files. 4. Add cases to `pipeline/boo.test.ts`. Do not add a rule for one sentence.

**Add a map:** follow [docs/ADD_A_MAP.md](docs/ADD_A_MAP.md). It needs the match data.

**Add a new agent or gun:** `src/agent-types.ts` and `src/ability-kinds.ts`, or `src/gun-kinds.ts`.

## Rules
- Never commit GRID match data, or an extract, cache or database made from it. Extracts go to `PEEKABOO_DERIVED_DIR`, outside this repository. The trained model in `public/model/` is private too. `public/results/boo-model.json` is not: it learned only from our own questions.
- Keep lines under 120 characters where you can. The style is in `.editorconfig` and `.idea/codeStyles`, made for WebStorm: use its Reformat Code. In JSX, write a space before a tag as `{' '}`, or formatting removes it.
- Never skip the git hooks with `--no-verify`.
- Read match data from `STL_DATA_DIR`. Stream the `.zst` files; do not unpack them to disk.
- Do not edit `public/results/` by hand. The scripts make it. New result files hold totals, scores, sample sizes and short round lists only. The rounds behind a count (`evidence.json`) stay private.
- Bot files hide every number under 5 (`HIDE` in `src/bots.ts`) and hold no walks of a single match. Any other count from one player's single match goes through `hideFew` in `src/last-match.ts`. Never publish a GRID match id or a second-by-second line of one round. Never lower the limit, publish exact counts for one match, or remove `pipeline/bot-files.test.ts` without asking the owner. [Why](docs/DATA.md#what-we-hide-in-the-bot-files).
- Lotus before patch 12.05 and Pearl before patch 11.08 are separate maps. Never add their rounds to the current ones.
- Every number on screen shows its sample size. Below the minimum, show "not enough data".
- Test on matches played later than the ones learned from.
- No VALORANT pictures, sounds or models. Our art is made in code.
- Write short, plain English on screen and in the docs. Do not claim that the app wins rounds or predicts a match.
- Keep each fact in one place: results in [docs/RESULTS.md](docs/RESULTS.md), method in [docs/METHOD.md](docs/METHOD.md), features in [docs/FEATURES.md](docs/FEATURES.md). When a number changes, search the README and `AI_SHOWCASE.md` for it too.
- Log each task in [docs/BUILD_LOG.md](docs/BUILD_LOG.md): tool, what it did, what a person changed.
