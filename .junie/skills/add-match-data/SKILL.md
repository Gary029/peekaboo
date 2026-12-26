---
name: add-match-data
description: Add new match files to Peekaboo and rebuild every result from them, without publishing match data. Use when new series files arrive or when the patch or map pool changes.
---

# Add new match files

1. Put the new files beside the old ones in the folder that `STL_DATA_DIR` names in `.env`. Update `meta/` in the same folder. Never copy them into this repository.
2. Look at the steps first: `npm run add:data -- --dry-run`. Then run `npm run add:data`. It stops at the first error.
3. Compare the new files in `public/results/` with the old ones. The number of rounds must go up, never down. A new team or map must appear in `map.json`.
4. A new map needs its places in `pipeline/places.ts` and its name in `MAPS` in `pipeline/map-counts.ts` before anything else. If Riot rebuilt the map, `mapVersion` there and the patch check in `src/own-rounds.ts` need it too. Say so and stop if one is missing.
5. Use the `recount` skill on at least three numbers that changed.
6. Run `npm run check:data`. It must pass before anyone commits.
7. Report: matches added, results that changed, checks that passed, and anything you could not check.
