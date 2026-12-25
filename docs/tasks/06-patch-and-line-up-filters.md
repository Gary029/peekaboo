# Task 6: patch and line-up filters on the map

Read `AGENTS.md` first. Start after task 5.

## The feature
Two more filters on the map view, for Abilities and Operator:
- **Patches**: all, or from one patch onward (for example "13.00 and later"). Old Lotus stays its own map.
- **Line-up**: all, or rounds in which the team played with one exact set of five agents. List the sets by rounds played, most first, with the number of rounds.
Both work with the filters that exist, in 2D and 3D. Below the minimum number of rounds show "not enough data". Changing the team, map or side sets a filter back to "all" when its choice no longer exists.

## How
`map.json` is 705 KB and the limit is 1 MB, so do not grow it. Write one small file per team and map, `public/results/slices/<team>-<map>.json`, with counts per patch and line-up, never per match (cells, places, rounds, patch, agents) and load it only when one of the two filters is used. Counts only, no list of rounds. With both filters on "all", every number must be the same as today.

## Done when
- A test adds up all slices and gets exactly the totals in `map.json`, for every row.
- Ten filtered numbers match a separate recount.
- `npm run build`, `npm run check:data` and `node --test "pipeline/*.test.ts"` pass; 1280 and 375 px have no sideways scrolling.
- `docs/BUILD_LOG.md` is updated. Nothing is committed, pushed or put online.

## Learned from task 4 (keep to this)
- Keep cards short: a title, one line with the match, one line with the counts, then the buttons. No words like "blended", no raw decimals such as 17.203 s, and no notes about how the code works.
- Put new parts below what a coach reads first. Use the team's name, never "selected team".
- Look for values that cannot be real play (long pauses, uses before the round starts) before you show them.
- Finish within about 40 minutes: run slow, independent checks at the same time.
- Put new tests in `pipeline/`: `npm test` does not run tests in `src/`.
- Say a warning once on a screen, in plain words.
