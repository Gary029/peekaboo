# Task 5: Eka shows what worked against a habit

Read `AGENTS.md` first. Start after task 4.
The contest asks for "data-backed ways Cloud9 could respond". But a test on 10,802 rounds (both teams with full gear) found that the best past answer to a set-up won 19 points more often in earlier matches and only 0.3 points more in later ones (between -5.6 and 7.7), better in 47% of cases. So show what happened, and never call it the best answer, a counter or advice.

## The feature
On Eka's Stop and Rehearse cards made from an ability habit, a part named **What other teams did**:
1. Take rounds in which the player did the habit on that map and side. If there are fewer than 15 rounds where both teams had gear worth 19,000 or more, add rounds in which other teams did the same (same map, side, ability and place) and say that clearly.
2. An answer is an ability the other side used before the first kill, named with its place, or the time of the first kill (before 15 s, 15-30 s, after 30 s). Only what came before the first kill counts, because a team that is winning lives longer and uses more.
3. Show up to three answers, most used first, never sorted by wins: "Recon bolt from C Lobby: won 23 of 41 rounds. Without it: 60 of 129." Needs 10 rounds with and 10 without.
4. Below it, always: "This is what happened, not a promise. In our test, answers that looked best in earlier matches did no better later." with the numbers from the check.
5. A button "Add to card" puts the answer in the card's text as something to try. The round numbers stay out of saved plans, as today.
6. The printed page shows it on one line for each card, and still fits one page.

Write `public/results/answers.json` (counts only) with `npm run export:answers`, and the test above as `npm run check:answers`, which writes `public/results/answers-check.json`. The first 60% of rounds by date are for learning, the rest for testing.

## Done when
- Tests with made-up rounds cover: before the first kill, the 10-round minimum, the order, and the fallback to other teams.
- Ten numbers match a separate recount. Existing result files are unchanged.
- `npm run build`, `npm run check:data` and `node --test "pipeline/*.test.ts"` pass; 1280 and 375 px have no sideways scrolling.
- `docs/BUILD_LOG.md` and the README table are updated. Nothing is committed, pushed or put online.

## Learned from task 4 (keep to this)
- Keep cards short: a title, one line with the match, one line with the counts, then the buttons. No words like "blended", no raw decimals such as 17.203 s, and no notes about how the code works.
- Put new parts below what a coach reads first. Use the team's name, never "selected team".
- Look for values that cannot be real play (long pauses, uses before the round starts) before you show them.
- Finish within about 40 minutes: run slow, independent checks at the same time.
