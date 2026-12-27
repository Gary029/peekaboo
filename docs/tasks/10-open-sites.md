# Task 10: recount how teams guard each site

Written for Junie. Claude Code wrote the feature. You check it with your own code, and you add the tests that it is missing.

## What the feature says
For one opponent and one map, a call can say: "They leave it open more than others: one defender or nobody early in 63% of 46 rounds, other teams 48%."
The numbers are in `public/results/live.json` under `open` (`"team|map"`: `rounds`, and for each site `[rounds open, share of other teams]`).

## Rules of the count
- Only current rounds (`loadPistol().current`) in which this team defends and at least four of today's five (`lineups`) played.
- A round counts only when it was still going after 25 seconds: not ended before, and a planted spike does not end it.
- A site is open when, at 20 seconds, nobody or one living defender is nearest to a place of that site.
- "Other teams" are all rounds on the same map in which another team defends, by the same rules, without the line-up rule.

## Do
1. **Recount without the feature's code.** Write `pipeline/open-recount.ts`. Do not call `countOpen`, `loadNear` or `nearSites`. You may use `loadPistol`,
   the route files, `cellOf` and `turn`. Compare every row of `open` and print each difference. If something differs, find out who is right. Do not
   change the feature: write it down.
2. **Try to break the claim** in `pipeline/open-site-check.ts`: does it ever learn from the match it predicts, or from a later one? Is the
   comparison with other teams fair? Say what is wrong, with the line number.
3. **Tests** in `pipeline/open-site.test.ts` with made-up rounds and no match data: a dead defender does not count, a round that ended early does not
   count, small numbers stay hidden (fewer than 5 on either side), fewer than four of today's five does not count in `guard`'s input, and `guard` gives
   `open`, `held` and `same` at the right limits.
4. Write `docs/reviews/07-junie-recounts-open-sites.md`: what you compared, how many rows matched, what you found, in short plain English.

## Limits
- Touch only the three new files above. Do not edit any other file: somebody else is working on the screens now.
- Never print or save single rounds, player tracks or match ids. Totals only. Do not commit.
- Run `node --max-old-space-size=6000 --env-file-if-exists=.env pipeline/open-recount.ts`, your test file, and `npx --no-install tsc --noEmit -p pipeline`.
- Say clearly what you did not check.
