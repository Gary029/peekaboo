# Junie reviews playstyles, 25 December 2026

Junie's read-only [data-reviewer](../../.junie/agents/data-reviewer.md) agent read the first version of the playstyle labels and agent types, written by Claude Code.

| # | What Junie found | What we did |
| --- | --- | --- |
| 1 | Abilities placed before the round count as early abilities | Meant that way. The text now says "By 15 seconds" |
| 2 | A revived player counted as dead | The label is gone, see below |
| 3 | Rounds without a kill were missing from first-fight shares | Fixed |
| 4 | The test's earlier half could see later matches of other teams | Fixed: one date cuts all matches |
| 5 | After a change of team, a player was compared with their own old rounds | Fixed, with a test |
| 6 | A team's abilities ignored which agents it picked | Fixed: compared agent by agent |
| 7 | No sample size for "others" | Added |
| 8 | Names such as "Takes risks" guess a motive | Renamed to what was counted |
| 9 | "More than most" was only "more than average" | Fixed |
| 10 | The test counted labels the screen does not show | Fixed: it tests the shown labels |
| 11 | "Plays like most others" could hide missing data | Now needs enough rounds for every number |
| 12 | A test without labels would show 0% | The line is hidden then |

After the fixes, survival labels (1 of 14 came back) and total team abilities (0 of 6) did not hold up. Both were removed.
