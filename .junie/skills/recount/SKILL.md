---
name: recount
description: Check a number Peekaboo shows (a habit, round count or share) by counting it again from the match files with separate code. Use after changing anything in pipeline/ or before publishing new results.
---

# Recount a number

A coach may act on these numbers, so each new one is counted twice, by code that shares nothing.

1. Pick the numbers to check. Take them from `public/results/`, and include at least one from each map, side and kind of habit that changed.
2. Write a throwaway script outside the repository. Do not import anything from `pipeline/` or `src/`: a shared mistake would then hide.
3. Read `<PEEKABOO_DERIVED_DIR>/rounds/*.json`. Keep a round only if its game and session have `title` `val` and `session_valid` `True` in `meta/games.csv` under `STL_DATA_DIR`. Both paths are in `.env`.
4. Remember the rules that change counts:
   - Times below 0 are the buy phase. They do not count as a first fight or as holding the Operator.
   - Count a player once per round for each habit.
   - A player who did nothing in a quiet round still played it.
   - Lotus before patch 12.05 and Pearl before patch 11.08 are other maps.
5. Show a table: habit, number on screen, your recount, same or not.
6. If a number differs, find the cause before changing code. Say which side was wrong.
7. Delete the script. Never copy match data into the repository.
