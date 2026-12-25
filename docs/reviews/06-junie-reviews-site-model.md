# Junie reviews the site model

Read-only review on 25 December 2026 with Junie (command line, agent `data-reviewer`). Claude Code wrote the code and handled the points.

| # | What Junie found | What we did |
| --- | --- | --- |
| 1 | The date of a round was used to split the test, so one match could be on both sides | Fixed. Every round gets the date its match began |
| 2 | The model has seen the older matches that somebody may watch | Said on the screen |
| 3 | The trained file could reach a website build or git by force | Fixed. The hook blocks it, and builds leave it out unless `MODEL=on` |
| 4 | The test knows every ability, also those a viewer cannot see, and the place where it was used, not where it landed | Said on the screen: "with every ability and kill known". Not tested with a real person yet |
| 5 | The same smoke reported twice counts as two, in training as one | Open. From speech alone Boo cannot tell if it is the same one |
| 6 | "Two abilities near A" counted as new, even if they were old | Fixed. Unless the coach says "new" or names one, Boo tries both and gives the more careful answer |
| 7 | The test compared with smoothed counts, not with the app's own rule | Fixed. The counts now name a site only from 30 rounds, like the app |
| 8 | Moments without any sign were in the test, but Boo is silent then | Fixed. They are left out |

Before the fixes the test said 39% named and 79% right, against 24% and 75%. After them: 40% and 79%, against 24% and 73%.
