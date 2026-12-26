# Match data: where it lives and how to rebuild the results

You do not need the match data to run the app. The counts it shows are in `public/results/`.

## The rules
- The GRID match data is licensed for this hackathon. The files and extracts of them never go into this repository. The MIT licence covers our code, not the data.
- `scripts/check-no-data.mjs` runs before every commit and push. It stops the file types and names that match data uses. It does not read what is inside a file, so look at new result files yourself.
- Boo's trained model (`public/model/`) is made from the match data, so it is not published either. Without it, Boo uses plain counts.

## Set it up
1. Clone [the data repository](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter) outside this folder. Read its licence first.
2. Copy `.env.example` to `.env` and set `STL_DATA_DIR` to that folder.

## Rebuild
```
npm run add:data -- --dry-run   # shows every step, runs nothing
npm run add:data                # runs them in order and stops at the first error
```

This is the only list of steps we keep: it is in `pipeline/add-data.ts`. After a change to the gear format, run `npm run extract:gear -- --refresh`.
