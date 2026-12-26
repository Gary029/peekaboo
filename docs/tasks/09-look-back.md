# Task 9: a past match next to what Peekaboo would have said before it

For JetBrains Air. Read `AGENTS.md` first. Its rules win over anything here.

## Goal
A coach asks "would this have helped?". Pick an opponent and a map, and see their latest match there: on the left the habits Peekaboo would have listed the day before, on the right what the players then did. Show the misses as clearly as the hits.

## Part 1: results file
Write `pipeline/look-back.ts` (pure functions), `pipeline/export-look-back.ts`, and an `export:look-back` script in `package.json`. Add it to `pipeline/add-data.ts`.
- `pipeline/habit-check.ts` already walks matches in date order and finds habits with the app's own rule. Reuse its parts; do not write a second rule.
- For each opponent and map in the app, take the latest match. Learn only from matches with an **earlier date**. Another match on the same date does not count as earlier.
- "Other teams" also uses earlier matches only, and leaves out this opponent and the same player's rounds for an older team.
- Keep at most five habits, in the order the app would have shown them **then**. Never order or choose them by what happened later.
- For each habit store: side, player, agent, ability, place, `before` (uses, rounds, matches), `others` (share) and `after` (uses, rounds). If the player did not play that agent on that side, store `after` as null.
- Store the match date and the opponent's name, never round numbers, times, positions or ids.
- Write `public/results/look-back.json`, under 100 KB.

## Part 2: screen
Add `src/LookBack.tsx` inside "Know it", after the habits.
- One row for each habit: "Before: 32 of 40 rounds" and "In the match: 9 of 12 rounds". Then one plain word: **Came back**, **Did not**, or **Not tested** (`after` is null or under 5 rounds). "Came back" means a share closer to what the player did before than to what other teams did. (Changed in review: at first any share above other teams counted, so 2 of 8 after 18 of 36 passed.)
- One line above: "3 of 5 came back". Never leave out a miss and never call this a prediction.
- No habits before the match: say "Peekaboo had nothing clear to say before this match."
- Works at 375 px wide and with the keyboard. Match `src/style.css`.

## Done when
- Tests with made-up rounds show that a later match, or one on the same date, cannot change what was "said before".
- A throwaway script that shares no code with the app recounts three rows, and they match.
- `npm test`, `npm run build` and `npm run check:data` pass.
- `docs/BUILD_LOG.md` has a line for JetBrains Air: what it did and what was not tested.
- Nothing is committed or pushed. A person reviews first.
