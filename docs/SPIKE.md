# When the spike goes down

## What goes in

The counts use valid VALORANT sessions on current Lotus, Haven, Split and Pearl. Old Lotus and Pearl are different maps and are left out. A team's own counts use matches where at least three players from its latest five played. The all-team tables use every eligible team. The round reader has a start, live-clock plant, end, winner, kills and ability uses; the gear reader supplies the live roster. We stream the original compressed feeds to check how many plant events occurred, because the round reader keeps only the last plant. The resulting per-round check stays in the private derived directory, never in the published file.

A plant is assigned to the closest named site. Its time is seconds after the round went live, in five-second steps; a plant can complete up to 104 seconds because the action may start before the 100-second clock expires. Its position goes into the existing map grid. Players killed at or before the plant are not alive at the plant. The difference is attackers alive minus defenders alive. A defending win after a plant is a defending win in a planted round, not proof of a particular retake plan. It includes all ways the defenders won.

## What the numbers answer

* **Where and when?** For each team, map and side, rounds, plants, wins in planted rounds, plants and wins by site; attacking plants also have a five-second timeline and grid. The all-team table has the same site counts and attacker's alive-player difference. The site share is its plants divided by all plants. No individual rounds are published.
* **What do players use?** For each team, player, agent, side, site and ability, `n` is planted rounds in which the player was alive at the plant and used that ability after the plant and no later than round end. Each player and ability counts once per round even if used several times. `rounds` is planted rounds on that site and agent with the player alive. The place is the named place with the most rounds containing a qualifying use; a round can count once at each place. A missing or incomplete live roster excludes the round from player and alive-difference counts, not from plant totals.
* **Is it unusual?** Other players on the same agent, map, side and site supply the comparison; every player on the selected team is excluded. We blend the player's count with 20 comparison rounds, exactly as the existing card rule does. A habit needs at least 15 eligible planted rounds, uses in at least two matches, a blended share of at least 30%, and at least 10 percentage points above others. This is a description, not a prediction.

Invalid plants are excluded rather than guessed: more than one plant event, a missing time or position, a plant before the live clock, after 104 seconds, after round end, or outside the map grid. A use after the round end is excluded and counted. Missing original feed or unmatched round coverage is reported as unknown, not as zero plant events. The export prints these exclusions.

## Testing later matches

The holdout groups each team and map's eligible series by date and keeps whole series together. The first half is earlier and the other half later. An earlier series that overlaps the later cutoff is left out. Other-team comparisons only use series completed before that cutoff. Missing or uncertain end times cannot be used in the earlier half. The same current-lineup filter is applied throughout; this describes the current roster retrospectively, not a historical roster-selection forecast.

The check compares site shares, average plant time, attack wins and defending wins in planted rounds, plus habits selected on the earlier half. It reports the number of cases and planted-round observations, the earlier and later means, mean absolute change and correlation when it can be calculated. A site's denominator is repeated for each site, so summed site observations are not unique rounds. Habits also report the other-team share and the fraction still above that share later. These summaries show association and stability, not proof that a play causes a win. Cases with no later sample are not evaluated.

## What this run found

The export is 114,197 bytes. It contains 1,865 player-ability-site rows, zeros included, three of which meet the habit rule. All rows are stored in the short `sparseAbilities` table; `unpackAbilities` restores them. A site where the player was alive but never used an ability is stored as a zero for every ability the screen can show, so sites can be added up on both sides of the comparison. Junie's review found that these zeros were missing. Export again if the screen's minimums change.

This run has 16,512 eligible current-map rounds and 10,776 valid plants. That is far below the earlier rough expectation of roughly 40,000 plants: this run is limited to the four current map versions and valid sessions, and it drops invalid plants. It also finds three post-plant habits, not the earlier rough expectation of 865; these are different, narrower rules and no like-for-like earlier calculation was available to reconcile the estimates. Neither estimate is used to set a threshold.

Across the current-map data, five plants completed after 104 seconds and 632 after the recorded round end. No plant had a negative time, two plant events, an unknown plant count, a missing position, an unknown end or an out-of-grid position. There were 3,981 ability uses after the end and 143 valid plants without a complete roster. No feed was missing. These diagnostic counts cover the full eligible map data, not just the selected teams.

The chronological check had 19 team/map cases. Site shares changed by 11.5 percentage points on average (48 site cases; 580 earlier and 810 later planted-round observations, counting each site's denominator again), with correlation 0.71. Average plant time changed by 9.5 seconds (19 cases; 226 earlier and 317 later planted rounds), with correlation 0.01. Attacking win share changed by 12.6 points on average (19 cases; 226 and 317 planted rounds), correlation 0.23. Defending win share changed by 15.7 points (19 cases; 245 and 292 planted rounds), correlation -0.15. Site shares showed some association in this small sample; plant timing and win shares did not show a strong one. These are descriptive comparisons, not evidence that a team should choose a site or retake.

No earlier-half ability habit had a qualifying later sample, so this run cannot say whether the ability habits return. An empty check is not a zero recurrence rate. More matches are needed.

## Independent recount

A separate recount used the private rounds and gear extracts and valid-session metadata, without reading the spike counter. For team 3429 it checked 24 published numbers (rounds / plants / planted-round wins) across all maps and both sides:

| Map | Side | Published | Recount |
| --- | --- | --- | --- |
| Lotus | Attack | 76 / 54 / 44 | 76 / 54 / 44 |
| Lotus | Defend | 71 / 51 / 20 | 71 / 51 / 20 |
| Haven | Attack | 43 / 24 / 17 | 43 / 24 / 17 |
| Haven | Defend | 38 / 21 / 5 | 38 / 21 / 5 |
| Split | Attack | 20 / 10 / 8 | 20 / 10 / 8 |
| Split | Defend | 24 / 13 / 5 | 24 / 13 / 5 |
| Pearl | Attack | 15 / 11 / 8 | 15 / 11 / 8 |
| Pearl | Defend | 24 / 13 / 6 | 24 / 13 / 6 |

The recount also matched eight player-ability comparisons across the four maps and both sides, and selected site, clock-bin, grid and alive-difference counts. Its initial comparisons included incomplete rosters and counted duplicate kill records as extra deaths; correcting those mistakes resolved the differences. Independently, it found 637 plants after round end, including all five plants after 104 seconds, and 3,981 uses after round end. The export reports the late plants first, so its categories are five late plus 632 after end.

The recount did not independently verify duplicate plants: the round extract only retains one plant. The export's separate raw-feed scan reports zero, but that particular validation still needs an independent raw-feed recount.