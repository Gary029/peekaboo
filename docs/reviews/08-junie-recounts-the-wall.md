# Junie recounts the wall

## The count

Junie wrote a separate recount of every published `posts` row. It matched **16 of 17 rows** under the task's rule
of at least four of today's five players. The 596 eligible team-and-map rounds all had route files.

The exception is SwimTrek Blue on Lotus, Poison Cloud at C Main. No rounds qualify under the four-player rule.
The published row matches a separate count using three players instead: `pipeline/export-live.ts:32-34,59-61`
uses that lower limit for this feature. The export and the result file were not changed.

The recount prints only totals, with small or single-match groups suppressed. It checks the rounds, the two sets
of site sums and their order. The FlyQuest Red Haven wall row matched, including its 69 and 19 rounds.

## Is the sentence fair?

No. `src/match-plan.ts:211-213` calls the averages similar when every difference is below 0.3, then says the wall
"moves nobody" and is "no reason to choose a site". Similar averages do not show whether anyone moved or what
caused their positions. Different arrangements can have the same averages, and 19 comparison rounds are few. The
threshold is not a test of equivalence; the code gives no uncertainty range. A fairer line would say the average
site counts were similar in these rounds, but the comparison cannot show what the wall caused.

There is a timing problem too. `pipeline/stand.ts:84-88` counts a use anywhere in the round up to its end, even
after the 20-second position. The other group can include uses at another place. Thus "with it up" and "without
it" (`src/match-plan.ts:212-213`) do not establish that the ability was active or absent at 20 seconds.

## Checks and limits

The recount command finished with exit code 1 because one row differed; the made-up-case self-test and
`npx --no-install tsc --noEmit -p pipeline` passed. The self-test covers the lineup limit, cast place and end time,
death at 20 seconds, latest positions and missing positions.

This checks only rows already published with `posts`, not whether rows were omitted. It shares the input loader,
map grid and place labels with the export; the original match feeds, extract accuracy and individual missing
positions were not independently checked. It does not test whether the ability was active, whether the advice
helps win rounds, future matches, or the screen.

Tool: Junie. No person changed the feature during this task.