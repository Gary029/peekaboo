# Junie reviews Claude Code's work, 25 December 2026

Claude Code wrote the spike screen, the exports, the bot settings and the new 3D map. Then Junie read the 12 files with our read-only [data-reviewer](../../.junie/agents/data-reviewer.md) agent. It could not edit. It found eight points in one run.

| # | What Junie found | Our check | What we did |
| --- | --- | --- | --- |
| 1 | After-plant abilities: the player's share covered every site, but the share of other teams covered only sites where this player had used the ability | **Right, a real bug.** It could make a normal play look like a habit | Sites with zero uses are now stored, and other teams are compared on the same sites. New test |
| 2 | "They spread evenly" also appeared when most bots stood between the sites | Right | The answer now says that no empty site is shown yet |
| 3 | The MCP tool promised who is met first, but counts everyone met | Right | Text corrected |
| 4 | Shares of other teams had no number of rounds | Right | Added to every ability habit |
| 5 | "The one you will see most" sounds like a prediction | Right | Now "the most common so far" |
| 6 | The bot files hold counts per match, with date and opponent | True, and on purpose: the date filter needs them. They hold no rounds, times of single events or raw files | Kept. To be confirmed with the organisers |
| 7 | "Copy link" after an edit shared the old plan | Right | It now asks to save first |
| 8 | Drawing on the 3D map needs a mouse or a finger | Right | The screen now points keyboard users to the 2D map, which has the same function |
