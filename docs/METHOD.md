# Method: how Peekaboo works and what it solves

## The problem
Before a match, coaches look through old rounds to find where an opponent puts traps, who holds the Operator and what to practise. The numbers exist. The slow part is finding the few that matter and turning them into a plan players will use.

## The approach
1. **Read every round.** The official GRID files (857 VALORANT matches) become short round records: who played, abilities with time and position, the guns each player had, how much the team's gear was worth, kills, plants and results.
2. **Turn positions into places.** Each map is cut into squares of about 4 m, and each square gets the nearest place name, such as "Mid Shops". Maps that Riot rebuilt (Lotus in 12.05, Pearl in 11.08) are counted as separate maps.
3. **Compare with others.** "He uses it here in 60% of rounds" means little if every team does. A habit must be common for the player and clearly less common for other teams on the same agent, map and side. It needs at least 15 rounds and 2 matches, and small samples are pulled towards the usual rate.
4. **Give each scout one job.** Pe shows what they usually do and how the team spends. Eka turns it into a match plan: the last meeting, at most three calls and one job for each player, then a practice plan. Boo shows the rounds where a player broke their own pattern: a rare place, a rare time or a rare gun.
5. **Show the evidence.** Every number says how many rounds and matches it comes from. Below 15 rounds the app says "not enough data".

6. **Say what to do with it.** Each screen starts with one line for the coach and one for the players. They are built from the counts on that screen.
7. **After the plant.** 10,776 plants show how often teams won with more, even or fewer players alive, and what this opponent uses once the spike is down. See [SPIKE.md](SPIKE.md).

8. **Name the playstyle.** A player's share of first fights, Operator rounds and abilities is compared with other teams on the same agent, map and side. A label needs 60 rounds in 4 matches. A team's early abilities are compared agent by agent, so its picks alone do not make it look different.

9. **Read the pistol rounds.** A pistol habit is an ability used at the same place in at least 60% of a player's pistol rounds (three or more) and at least 25 points more often than others on the same agent, map and side. The two rounds after a lost pistol are split by gear: more than 8,000 credits for the team is called a buy.

## How it was tested
Each check learns from earlier matches and is counted on later ones. The results are in the [README](../README.md#does-it-hold-up), including the weak ones. What did not pass changed the app:
- Attack site and speed did not repeat, so past plants are marked "for background only".
- A player's own past walks did not describe their next match better than a typical player of the agent, so the practice bots walk like a mix of both. Their abilities are the player's own.
- First fights looked like a strong habit until we compared players on the same agent. Then 207 habits were left, and they went from 47% to 31% in the next match (others 26%). Most of the old ones only said that somebody plays a fast agent.
- Early signs point to a site: 74% right in 3,272 answers on later matches, against 56% for the most common site. Our first test said 77% against 47%, but it stopped 8 seconds before each plant, and nobody knows that moment during a round. Junie's review found this. Now each later round is asked at fixed seconds, and each second has its own table, so "74%" on the screen came true 73% of the time. Most signs are obvious to a professional, so the useful part is knowing when it is still open.
- A small model does better than counting. It adds up four kinds of signs near each site: abilities so far, abilities in the last 10 seconds, and players killed on each side. We chose it on older matches from five settings with and without defenders' abilities; a decision-tree model and a team's past sites did not help. Then we tested it on newer matches: it named a site in 40% of moments (right 79%), against 24% (right 73%) for the counts, and its odds matched what happened (said 79%, right 79%). Lotus has a new layout, so it is split at its own middle date. The counts had been tuned on some of the same newer matches, which favours the counts. The test assumes that every sign was reported. A person who misses some will get worse answers.
- Where the attackers stand helps, but only while it is fresh. The first try learned from all five positions, and was too sure of itself when a person told only one group. So the model now learns from three reports of each moment: everybody, only the biggest group, and that group ten seconds ago. This mix was chosen on older matches from four. A quick first look at newer matches had already shown that positions help, so that part of the test is a little friendly. On the newer matches (14,512 moments): 40% named and 79% right without positions, 54% and 79% with the biggest group, 50% and 81% with everybody. GRID gives a player's place about every two seconds, sometimes ten.
- The "best" past answer to a set-up won 23 points more often in earlier matches, but 1 point less often in later ones (67 answers checked). So Eka shows what happened, sorted by how often it was used, and does not call it advice.
- Rare times and guns do not always come back: 36% of 1,416 unusual times and 21% of 494 unusual guns were seen again in the player's next match. Boo shows this under the list.
- Pistol habits were looked for in the next pistol round, using only earlier rounds: 77% before, 40% next, 24% for other teams. Most rest on three to seven rounds, so the screen calls them hints. Save and buy results are not proof of the better choice, because teams with more money buy more often.
- Playstyle labels were built from matches before 1 September 2025 and looked for in later ones. We tried more labels than we show: survival, trades, early fights and fast plants came back too little, so they are out. The same check chose the labels, so its result is a little friendly.
- We wanted to show how a player's timing changes with the Operator. Only 2 cases had enough rounds, so it is left out.

## What it does not claim
Unusual does not mean good. The calls name a real habit, but what we do about it is a suggestion from how the ability works. The minutes and the "7 of 10" in the practice plan are ours too. Nothing here shows that using Peekaboo wins rounds, and no Cloud9 coach has tested it yet. GRID gives the place where an ability was used, not where it landed, and the guns a player had, not the one in their hands.
