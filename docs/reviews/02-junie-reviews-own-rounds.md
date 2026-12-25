# Junie reviews own rounds, 25 December 2026

Junie's read-only [data-reviewer](../../.junie/agents/data-reviewer.md) agent looked at how a coach's own rounds are read and added. Part of that code came from an earlier Junie session, part from Claude Code. It found twelve points.

| # | What Junie found | What we did |
| --- | --- | --- |
| 1 | A player without a note in a round was counted as "did nothing" | Fixed: a player counts only in rounds with a note about them |
| 2 | Own rounds made Operator shares too low, because notes have no guns | Fixed: Operator shares use the match files only |
| 3 | A site without any other team counted as 0% for others | Fixed: that site is left out on both sides |
| 4 | Two scrims on one day against the same team became one | Explained on the screen: write "Name 2" |
| 5 | An official match added by hand counts twice | Explained on the screen. The app cannot detect it |
| 6 | "Alex" and "alex" became two players | Fixed |
| 7 | Patch and line-up filters leave own rounds out | The map now says so |
| 8 | A note names a place, but the map shows a square | The map now says so |
| 9 | Row order changed what the bots learned | Fixed |
| 10 | A saved plan can hold a card made from own rounds | The text now says so |
| 11 | A file with two agents for one player was accepted, then ignored | Fixed: a clear message with the line number |
| 12 | Values in quotes with a comma were split | Fixed |
