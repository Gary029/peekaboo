# Task 2: add Split and Pearl (code)

Read `AGENTS.md` first. Its rules win over anything here.

## Goal
Pe, Eka and Boo cover only Lotus and Haven, so most opponents show "No clear habit". Add Split and Pearl, the two maps that gave the most new opponent habits in a quick count. A coach can then pick any opponent on four maps.

This task is the code only. The results are made afterwards by running the scripts, and task 3 is the screen. Keep to the files named here, so the task stays small.

## Part 1: one list of maps
Haven and Lotus are written by hand in many files. Make one shared list and use it everywhere.
- Keep the list in `pipeline/map-counts.ts`, next to `mapVersion`. Add one helper that gives the base map of a version (`lotus-before-12.05` gives `lotus`).
- Use them in `export-map.ts`, `export-watch.ts`, `routes.ts`, `bot-data.ts`, `bots-check.ts`, `watch-check.ts`, `habit-check.ts` and `usual-data.ts` (all in `pipeline/`). `routes.ts` and `bot-data.ts` have the two names inside a filter.
- The text in `src/own-rounds.ts` ("must be Haven or Lotus") and `server/src/mcp.ts` should name the maps from the results file, not by hand.

## Part 2: the two maps
**Pearl has two versions.** Riot changed B Long and B Site in patch 11.08.
- `mapVersion('pearl', '11.00')` gives `pearl-before-11.08`; from `11.08` on it gives `pearl`. Never add the old rounds to the new map.
- Do not publish old Pearl. Skip its rounds in every export and check. Today the code expects every version to be in `map.json`, so `export-map.ts` and `bot-data.ts` need this skip or they will crash.
- Split has one version: the official map history lists no layout change in our patches.

**Place names.** Add these to `pipeline/places.ts`, in the same format. They come from valorant-api.com/v1/maps, read 25 December 2026. The source puts "B Club" on Pearl at exactly the same point as "Mid Shops", so B Club is left out; say this in a comment.

```
SPLIT
A Back|7345|-7858
A Lobby|6814|-2458
A Main|6280|-4493
A Rafters|5435|-6258
A Ramps|4330|-4750
A Screens|5649|-8869
A Sewer|4863|-2367
A Site|6589|-6761
A Tower|4637|-6748
B Alley|-1158|-8066
B Back|-3107|-7417
B Link|-28|-2370
B Garage|-2191|-3848
B Rafters|-637|-6071
B Site|-2167|-6265
B Stairs|1061|-6761
B Tower|169|-5290
B Lobby|-1272|-1984
Mid Bottom|1923|-2899
Mid Mail|1155|-4809
Mid Top|2022|-4597
Mid Vent|3155|-5339
Attacker spawn|1902|60
Defender spawn|2142|-8965

PEARL
B Hall|7496|-4954
Mid Doors|4701|597
Mid Connector|6047|1800
Defender Water|7808|1800
A Flowers|9264|2507
A Secret|10458|3832
A Dugout|7661|5854
A Site|6614|5570
Defender Records|8973|-1470
Mid Top|2075|725
B Tunnel|8973|-2155
B Tower|8533|-2851
A Main|6369|3825
A Restaurant|4430|2813
B Link|4503|-592
A Art|4562|3407
A Link|6055|3783
Mid Plaza|2750|-325
Mid Shops|800|-1450
B Ramp|1750|-3800
B Main|4050|-4375
B Site|5800|-2850
B Screen|6260|-5001
Attacker spawn|-550|-600
Defender spawn|11092|379
```

Do not change any minimum (15 rounds, 2 matches, a gap of 10 points) to make more habits appear. Do not run the `export:` or `extract:` scripts in this task.

## Done when
- `npm run build`, `npm test` and `npm run check:data` pass.
- New tests, with made-up rounds, cover: both versions of Pearl, the base-map helper, old Pearl being skipped, and Split and Pearl place names being unique.
- `docs/BUILD_LOG.md` has a new line: tool "JetBrains Air (Junie)", what it did and the test results. Leave "what a person changed" for Gary.
- Nothing is committed, pushed or put online.
