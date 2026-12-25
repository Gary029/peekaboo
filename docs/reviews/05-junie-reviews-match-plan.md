# Junie reviews the match plan and Boo's live helper

Read-only review on 25 December 2026 with Junie (command line, agent `data-reviewer`). Claude Code wrote the code and handled the points.

| # | What Junie found | What we did |
| --- | --- | --- |
| 1 | Signs in the last 8 seconds before a plant were left out, but nobody knows that moment during a round | Fixed. Each table now holds what was true at a fixed second, if the spike was not down |
| 2 | The test looked at the last moment before a plant, so 77% was not what a user would get | Fixed. Later matches are asked at 15, 25, 35 and 45 seconds: 74% right, against 56% for the most common site |
| 3 | Abilities used before the round starts were shown as 0:00 | Fixed in the words: "before the round starts" |
| 4 | An old version of a map could be shown as the last meeting | Not the case today: all meetings are from July to September 2026. The export now also leaves such games out |
| 5 | 5 of 8 rounds looked like a real tendency | Fixed. Below 15 rounds Boo says that it only has a few rounds. The team's own line needs 15 |
| 6 | "No smoke near A" counted a smoke | Fixed and tested |
| 7 | The practice plan could start with Haven while the calls were for Pearl | Fixed. It says so and opens the right plan |
| 8 | Training puts abilities together that may never have come together | Said on the screen: made-up rounds from real counts |
| 9 | The daily limit for the AI is kept in memory, and one sentence could cost three calls | Partly fixed. Every call counts, and there are at most two. The limit still starts again when the server restarts, so a spending limit at the AI provider is also needed. The AI is off now |
| 10 | The AI's own sentence was shown without a check | Fixed. The AI only works out what was said. The answer always comes from the counts |
