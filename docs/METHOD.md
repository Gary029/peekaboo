# Method: how Peekaboo works and what it solves

## The problem
Before a match, coaches look through old rounds to find where an opponent puts traps, who holds the Operator and what to practise. The numbers exist. The slow part is finding the few that matter and turning them into a plan players will use.

## The approach
1. **Read every round.** The official GRID files (857 VALORANT matches) become short round records: who played, abilities with time and position, the guns each player had, how much the team's gear was worth, kills, plants and results.
2. **Turn positions into places.** Each map is cut into squares of about 4 m, and each square gets the nearest place name, such as "Mid Shops". Maps that Riot rebuilt (Lotus in 12.05, Pearl in 11.08) are counted as separate maps.
3. **Compare with others.** "He uses it here in 60% of rounds" means little if every team does. A habit must be common for the player and clearly less common for other teams on the same agent, map and side. It needs at least 15 rounds and 2 matches, and small samples are pulled towards the usual rate.
4. **Give each scout one job.** Pe shows what they usually do and how the team spends. Eka turns it into three practice cards and one page, with what other teams did against each habit. Boo shows the rounds where a player broke their own pattern: a rare place, a rare time or a rare gun.
5. **Show the evidence.** Every number says how many rounds and matches it comes from. Below 15 rounds the app says "not enough data".

6. **Say what to do with it.** Each screen starts with one line for the coach and one for the players. They are built from the counts on that screen.
7. **After the plant.** 10,776 plants show how often teams won with more, even or fewer players alive, and what this opponent uses once the spike is down. See [SPIKE.md](SPIKE.md).

## How it was tested
Each check learns from earlier matches and is counted on later ones. The results are in the [README](../README.md#does-it-hold-up), including the weak ones. What did not pass changed the app:
- Attack site and speed did not repeat, so past plants are marked "for background only".
- A player's own past walks did not describe their next match better than a typical player of the agent, so the practice bots walk like a mix of both. Their abilities are the player's own.
- The "best" past answer to a set-up won 23 points more often in earlier matches, but 1 point less often in later ones (67 answers checked). So Eka shows what happened, sorted by how often it was used, and does not call it advice.
- Rare times and guns do not always come back: 36% of 1,416 unusual times and 21% of 494 unusual guns were seen again in the player's next match. Boo shows this under the list.
- We wanted to show how a player's timing changes with the Operator. Only 2 cases had enough rounds, so it is left out.

## What it does not claim
Unusual does not mean good. Nothing here shows that using Peekaboo wins rounds, and no Cloud9 coach has tested it yet. GRID gives the place where an ability was used, not where it landed, and the guns a player had, not the one in their hands.
