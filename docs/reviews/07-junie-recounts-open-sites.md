# Junie recounts open sites

Junie wrote an independent recount and tests. The feature and its check were not changed by this task.

## Recount

The recount reads the current rounds and routes, finds living defenders at 20 seconds, and builds the team and
other-team counts separately. It compares round totals, site counts and other-team shares, including hidden sites.
All 15 published team-and-map rows matched; there were no extra rows. This used 16,133 eligible rounds.

There were no missing routes, lineups, living-player positions or end times in those rounds. There were 82 living
positions outside the map grid and 10,612 positions not assigned to a site; neither counts toward a site. The recount
shares the input loader and map grid with the feature, so it does not prove that those inputs are correct.

## What the check can and cannot say

- `pipeline/open-site-check.ts:38-43`: the other-team baseline can include earlier rounds of the match being tested,
  or a different match that is still in progress. A round's date is its start time, not its match's start time
  (`pipeline/read-series.ts:67-85`). This is not a clean earlier-match-only comparison.
- `pipeline/open-site-check.ts:19,39`: the five comes from the whole tested game (`pipeline/pistol-data.ts:35`,
  `pipeline/map-counts.ts:171-187`). Players first seen later can affect the selection of past rounds. The date
  filter does not explicitly exclude the same game from the team's past either.
- `pipeline/open-site-check.ts:44-45`: subtracting the same estimated league share from both past and next shares
  can make them move together even when the team's shares do not. Other teams are pooled by round, not equally by
  team. The comparison does not establish a cause or prove what will happen in a future match.
- `pipeline/open-site-check.ts:49-52`: both choices get credit when they pick the same site. The existing check
  reports 466 qualifying four-player matches, but the choices differed in only 39; it reports those separately.
- `pipeline/open-site-check.ts:30-33` uses all dates and the round itself in its same-round baseline. It is not a
  forward test. The live export also uses all current rounds, without an as-of date (`pipeline/export-live.ts:33-44`),
  so it must not be presented as a prediction made before an old match.
- `src/site-choice.ts:31-34,55-61`: the other-team percentage has no sample size; the shorter call also omits the
  opponent's round count. Both need context before the numbers can be checked on screen.

## Tests and limits

The made-up-round tests cover deaths, the 25-second end and early plant, hiding counts below five, the four-player
lineup filter in the real export, and guard's three outcomes and limits. They need no match data. All six pass.
The exact ten-point test initially failed due to floating-point subtraction; the calculation was changed by another
concurrent edit, and the same test then passed. Junie did not change that calculation.

The recount and its self-test passed, as did `npx --no-install tsc --noEmit -p pipeline`. The check was reviewed but
not rerun: it writes a result file, which this task forbids changing. The frequency and effect of the leakage were not
measured, the original match feeds were not independently checked, and the screens were not tested.