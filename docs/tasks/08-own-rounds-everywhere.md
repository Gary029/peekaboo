# Task 8: a coach's own rounds count everywhere, and new match files are easy to add

Peekaboo learns from the hackathon's match files. A coach can also add rounds from a spreadsheet (CSV), but today those rounds only feed the practice bots. Make them useful in the other screens too, and make adding new match files one command.

## Part A: own rounds in Pe, Eka and the map

- Write `src/own-counts.ts` with a pure function `withOwn(d: MapData, own: BotTeam[]): MapData`. It returns a new `MapData` where the coach's rounds are added to `rounds`, `agentRounds`, `playerRounds`, `league` and `abilities` with the same meaning as in `pipeline/map-counts.ts`. Never change the input object.
- Read how `src/own-rounds.ts` stores rounds first. A player's agent can differ between matches. Count a player once per round for each ability and place, and count matches correctly.
- A player who is not in the latest line-up stays outside the habit list, as today.
- With no own rounds, the result must equal the input.
- Do not weaken any limit in `src/cards.ts` (15 rounds, 2 matches). Own rounds may help a habit pass, never skip the rule.
- `src/own-rounds.ts` must also accept an opponent that is not in the data yet: a team name that does not match becomes a new team with an id that starts with `own-`. A near miss (one or two letters different from a known team) must still give a clear error, so a typing mistake does not make a new team.
- Do not edit any `.tsx` file. The screens are connected by someone else after your work.

## Part B: one command for new match files

- `npm run add:data` runs the extract steps, then every export, then every check, in the right order, and stops at the first error with a plain message. Read the scripts in `package.json` for the real order and dependencies.
- It must have `-- --dry-run`, which prints the steps without running them.
- Say at the end which files in `public/results` changed, and run `npm run check:data`.
- Do not run the full command: it takes long. Test the order, the stop on error and the dry run with a fake runner.

## Rules

- No match data in the repository. Never print rounds or player rows in logs.
- Tests in `pipeline/own-counts.test.ts` and `pipeline/add-data.test.ts`. For Part A, compare `withOwn` against a second, separate way of counting on random made-up rounds, at least 200 cases.
- Finish with `npm test` and `npm run build`. Say honestly what you did not test.
- Add one line to `docs/BUILD_LOG.md`.
