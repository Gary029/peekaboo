# Task 7: what happens with the spike

Read `AGENTS.md` first, then `pipeline/usual-data.ts`, `pipeline/answers.ts` and `src/cards.ts`. This task is counting only. The screen is built by someone else at the same time, so **do not edit anything in `src/`** (types you need go in `pipeline/spike-types.ts`), and do not touch `README.md`.

## The question a coach has
"The spike is down. What do they do now, and should we retake or save?" Our extract already has the time and place of every plant (`round.plant`), every ability with the player's position, and every kill.

## Build `pipeline/spike.ts` (pure functions), `pipeline/export-spike.ts`, `npm run export:spike` -> `public/results/spike.json`
Counts only: no match, round, date or exact position. Current maps only, `session_valid` matches only, the team's latest line-up rule from `export-usual.ts` (at least three of the latest five).

1. **All teams, per map:** for every difference in players alive at the moment of the plant (attackers minus defenders): planted rounds and rounds the attackers won. Also per site: planted rounds and attacker wins.
2. **Per team and map, attacking:** rounds; planted rounds; wins after the plant; per site the number of plants by 5-second step of the round clock and the wins; plants per map square (`cell`, count), using the same squares as `map.json`.
3. **Per team and map, defending:** rounds; rounds in which the other team planted; rounds won after that; the same per site.
4. **Abilities after the plant,** separately for the attacking team (holding) and the defending team (retaking): player, agent, ability, site, number of planted rounds with at least one use after the plant, number of matches, and planted rounds that player played on that agent **while still alive at the plant**. Beside it, the same share for other teams' players on that agent. Also the most common place name, with its count.
   Mark an entry `habit: true` only with at least 15 such rounds, at least 2 matches, a blended share (see `blended` in `src/cards.ts`) of at least 30% and at least 10 points above others.

Look for values that cannot be real play before you use them: a plant after the round ended, a plant below 0 s, a plant later than the clock allows, uses after the round ended, two plants in one round. Leave those out, count them, and print the counts.

## Check it on later matches: `pipeline/spike-check.ts`, `npm run check:spike` -> `public/results/spike-check.json`
For each team and map split matches by date into an earlier and a later half. Report how well each of these comes back, with the number of cases: share of plants per site, plant time, win share after planting, retake share, and the after-plant ability habits (share before, share next, share of others). Do not tune anything to make a number look better. If something does not come back, the file says so.

## Use your tools
- Give the counting and the separate recount to **two different agents**, so that the one that checks has not seen the code it checks. The recount follows `.junie/skills/recount/SKILL.md`: at least 20 numbers over all four maps and both sides.
- Add tests in `pipeline/spike.test.ts` with made-up rounds for each rule above, including the wrong values.

## Done when
- `npm run build`, `npm run check:data` and `node --test "pipeline/*.test.ts"` pass. Do not run the full `npm test`: it makes temporary commits.
- Every other file in `public/results/` is unchanged. `spike.json` is under 250 KB.
- `docs/BUILD_LOG.md` has a row. Nothing is committed, pushed or put online.
- Your last message lists: what the numbers say, what does not come back in later matches, wrong values you found, and anything you are not sure about.
- Finish within about 30 minutes. Run slow, independent checks at the same time.
