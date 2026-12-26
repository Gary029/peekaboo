# Add a map

You need the licensed match data ([DATA.md](DATA.md)). Without it, you can do steps 1 to 3, but not make the results. This page is only for a map that is new to Peekaboo. For new matches on a map we have, use [the data skill](../.junie/skills/add-match-data/SKILL.md).

You do not draw anything. The scripts find the map's shape and heights from where players stood, fought and used abilities.

## 1. Tell the scripts about the map
| File | What to add |
| --- | --- |
| `pipeline/places.ts` | A list of `name\|x\|y` lines from valorant-api.com, in the game's own coordinates, and one entry in `PLACES`. Do not turn the points: the scripts do that |
| `pipeline/map-counts.ts` | The map's name in `MAPS`, in small letters, as the match data writes it |

Names matter, because the app reads their meaning from them:
- A name that ends in ` Site` is a bomb site. Its first letter is the site letter that Boo uses.
- The start areas must be named exactly `Attacker spawn` and `Defender spawn`.
- No two places may have the same point.
- A place that belongs to a site starts with the site letter and a space, such as `A Main`.

## 2. Only if Riot rebuilt the map
Old and new rounds must never be added together. Change all of these:
- `mapVersion` in `pipeline/map-counts.ts`: the patch where the new layout starts.
- `publishableMap` in the same file, if the old layout should be left out.
- The check for old Pearl rounds in `pipeline/export-map.ts` (`r.map !== 'pearl'`).
- `VERSIONS` in `pipeline/export-map.ts`, if the old layout should stay visible, as for Lotus.
- The patch check in `src/own-rounds.ts`, and the sentence about patches in `src/AddMatches.tsx`.

## 3. Tell the app and the checks
- `OUT` in `src/main.tsx` lists maps that are not in the current map pool. Add or remove names there, and in the copy in `pipeline/live.test.ts`.
- Some sentences on screen say "four maps". Find them with `grep -rn "four maps" src`.
- `src/listen.ts` needs no change. Boo listens for the names in `pipeline/places.ts`. If players say something else than the game does, use their word and put the game's word in brackets, such as `A Short (Sewer)`. Boo ignores the brackets, but a coach's CSV file needs the full name.
- Add the map to `pipeline/places.test.ts` (number of places, unique names) and to `scripts/four-maps-browser-check.py`: the map lists, their order, and the number of team and map pairs with a habit (now 13).

## 4. Make the results
```
npm run add:data -- --dry-run   # shows the steps
npm run add:data                # runs them all, in order
```

This makes everything the app needs. You do not run the steps one by one.

| What you see | Comes from | File |
| --- | --- | --- |
| Shape, places and counts on the map | `export:map` | `public/results/map.json` |
| Heights in 3D | `export:heights` | `public/results/heights.json` |
| Practice bots | `export:bots` | `public/results/bots/` |
| Boo's odds from counts | `export:live` | `public/results/live.json` |
| Boo's trained model | `train:site` | `public/model/site.json`, never committed |

`export:map` stops if `map.json` grows over 1 MB. It is about 700 KB with four maps. The files for slices, spikes and look-back have limits too. Do not raise one without asking.

`add:data` hides the messages of a step, because they could show match data. If it stops, run that one step alone to read why.

## 5. Check it
1. `npm test` and `npm run build`.
2. `python scripts/four-maps-browser-check.py`. It checks computer and phone width. Start the app first with `npm run dev -- --port 5180`.
3. Open the map in the app, in 2D and 3D. The sites and start areas must be in the right place.
4. Count three numbers again with [the recount skill](../.junie/skills/recount/SKILL.md).
5. `npm run check:data`.

## 6. Tell people
Name the map in [RESULTS.md](RESULTS.md), update the numbers there and in the README, and add a row to [BUILD_LOG.md](BUILD_LOG.md).
