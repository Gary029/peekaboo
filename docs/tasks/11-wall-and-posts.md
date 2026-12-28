# Task 11: does the wall move their defenders?

Written for Junie. Claude Code wrote the feature. You count it again with your own code.

## What the feature says
Under "Why this call", for a wall or a smoke that usually stands alone: "But it moves nobody (on average A 2.0, B 0.4, C 1.8;
without it, in 19 rounds, A 2.0, B 0.3, C 1.7). So it warns about Garage. It is no reason to choose a site."
The numbers are in `public/results/live.json` under `moves` (`"team|map|defend"`), in each row with `posts`: `up` and `down` are living defenders near
A, B, C at 20 seconds, added up over the rounds with the ability at that place (`rounds[0]`) and without it (`rounds[1]`).

## Rules of the count
- Current rounds only (`loadPistol().current`) in which this team defends and at least four of today's five (`lineups`) played in that game.
- "With": this player used this ability while standing nearest to this place, not after the round ended. "Without": all their other rounds.
- A defender counts for a site when they are alive at 20 seconds and the nearest place belongs to that site. Use the last position at or before second 20.

## Do
1. Write `pipeline/posts-recount.ts`. Do not call `countPosts`, `countAlone`, `loadNear`, `loadStanding` or `nearSites`. You may use `loadPistol`, the route
   files, `cellOf`, `turn`, `letterOf` and `lettersOf`. Compare every row with `posts` and print one line per row: team, map, ability, rounds, your sums, equal or not.
   End with "N of N rows match".
2. Is the sentence fair? Look at `aloneProof` in `src/match-plan.ts`. Say what the numbers cannot show (19 rounds are few), with the line number.
3. Write `docs/reviews/08-junie-recounts-the-wall.md`: how many rows matched, and what you found, in short plain English.

## Limits
- Touch only the two new files above. Do not edit any other file. Do not commit.
- Never print or save single rounds, player tracks or match ids. Totals only.
- Run `node --max-old-space-size=6000 --env-file-if-exists=.env pipeline/posts-recount.ts` and `npx --no-install tsc --noEmit -p pipeline`.
- Say clearly what you did not check.

## What changed after Junie's report
Junie ran on 29 December 2026, started with the run button *junie: recount the wall* in WebStorm. See
[the report](../reviews/08-junie-recounts-the-wall.md). Line numbers and counts in it describe the code before these changes (Claude Code):
- The sentence no longer says "moves nobody". It says they stood about the same at that second, and that this does not show which site is better.
- The comparison is shown only when every use came before second 20. That left 9 of 17 rows. FlyQuest Red's wall on Haven did not change (69 and 19 rounds).
- The one row that differed uses the app's rule for this part, three of today's five players. Our task text said four. With three, Junie's count is equal.
