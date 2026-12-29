# Does it hold up? All test results

Each test learns from earlier matches and is checked on later ones. The numbers are in `public/results/*-check.json`, except the two marked "printed only": those scripts print their result and do not save it.

| Question | Result |
| --- | --- |
| Can we tell where a player will use an ability? | 7.9% lower error (log loss) than the league average, on 44,364 plays (printed only) |
| Do ability habits come back? | 1,223 habits in 472 matches: 67% of rounds before, 57% in the next match (95% range 55 to 59%), 30% for other teams. That is 25 to 28 points above other teams. The ranges draw whole matches again, because habits of one match are not independent |
| Is it the same for Game Changers teams? | Yes. 962 habits in 387 matches: 68% before, 58% in the next match (55 to 60%), 31% for other teams |
| Does the last match say more? | Yes. Habits seen in the last match (1,051): 68% before, 59% in the next one, 31% for other teams. Habits missing from it (172): 58%, then 42%, others 27%. The match plan ranks them lower |
| Would the list have helped in the last match? | 19 habits listed the day before, in 24 pairs of opponent and map: 9 came back, 3 did not, and 7 could not be tested, because the player had under 5 such rounds in that match. A small test, shown in the app for each opponent |
| Do players keep taking the first fight? | Barely. 207 habits: 47% of rounds before, 31% in the next match, 26% for others on the same agent |
| Is Boo's small model better than counting? | Yes, on all four maps. In 349 later matches it named a site in 40% of moments and was right 79% of the time. Counting alone: 24% and 73%. Only rounds with a plant are in this test, and every ability and kill was known |
| Does it help to tell Boo where they stand? | Yes. With only their biggest group told ("three at A"), Boo named a site in 54% of the same moments and was right 79% of the time; with all attackers told, 50% and 81%. Told five seconds late: 53% and 77%. Ten seconds late it helped no more than nothing, so Boo forgets positions after five seconds. Boo now says the average of the model and the counts of the group, so the answer and the count under it cannot be far apart. With the app's own rule for signs that do not agree, that is 54% and 78%. It is about as good as the model alone, not better. The public version has no trained model. It counts the group, or the abilities when the group is too rare: 51% and 76% |
| Does Boo understand short reports typed in a hurry? | About half of them, on words it never saw. People who had not seen the code wrote rounds of five short inputs ("3 b", "got won back", "fifty five on the clock") with the state a perfect listener would hold. On three such sets of 80, the whole state was right after 64%, 49% and 54% of the inputs. Before the reader in `src/round-read.ts` it was 53%, 38% and 33%. One wrong input spoils the rest of its round, so single facts are right more often: the clock 95% to 100%, who is alive 74% to 95%. |
| Do the plain counts hold up? | Asked at 15, 25, 35 and 45 seconds in later matches: when they named a site and the spike went down, it was that site 74% of the time (3,272 answers). Always saying the most common site: 56%. In 39% of those answers there was no plant |
| Do they start in the same place? | 1,789 habits: 41% before, 29% next, 17% for others |
| Does the same player hold the Operator? | 530 habits: 32% before, 22% next, 4% for others |
| Do rare plays come back? | At least once in the player's next match in 27% of 2,611 cases (printed only) |
| Do unusual times and guns come back? | At least once in the player's next match: 36% of 1,416 times, 21% of 494 guns |
| Do playstyle labels come back? | 84 player labels: 80% still leaned the same way in later matches, 35% were strong enough for the same label (about 9% by chance). Only 8 team labels, too few to test well |
| Do pistol habits come back? | 1,807 tests: seen in 77% of pistol rounds before, 40% in the next one, 24% for other teams. The last pistol plant site told us nothing (42%, others 42%) |
| Do plant sites come back? | Partly: 0.71 correlation between earlier and later matches, on 19 team and map pairs. Plant time (0.01), attack wins (0.23) and retake wins (-0.15) do not |
| Do after-plant abilities come back? | Not known. No habit had enough later rounds to test, and the screen says so |
| Do the best past answers to a habit keep working? | No. 67 answers: 23 points more wins earlier, 1 point fewer later (between 5 fewer and 3 more). So the app does not call them advice |

## Why Boo can name a site during a round, but not before it

Before a round starts, a team's past plants said little about where it goes next, so the app shows them as background only. During a round there are signs, such as abilities and players near a site. Those signs do point to a site, and that is what Boo reads.

The same is true for set-ups such as traps. Seen in the round, each kind costs the attackers there about 2.7 points (9,316 rounds, standard error 0.5). Counted in earlier matches, they do not tell which site is better (4,032 rounds, 0.4 points, standard error 1.2). So the match plan says "look first, then decide".

## Limits

- Only Lotus, Haven, Split and Pearl. The two Lotus layouts are counted apart, and Pearl before patch 11.08 is left out.
- Unusual does not mean good, and we have not shown that any of this wins rounds.
- An earlier version of the surprise score had already been checked on 2026 matches, so that year was not fully unseen.
- No Cloud9 coach or player has used it yet.
- Boo misses or misreads many unusual questions. It then says that it is not sure, or shows buttons. For short reports during a round it shows what it understood after every input, so a wrong number can be seen and said again.

## Notes on some checks

- **Guns** are what a player had, not what was in their hands. Pistol rounds are left out, and old Lotus and old Pearl are not used.
- **Unusual times** never include uses before the round starts. 704 timing habits were seen in 78% of rounds before, 66% in the next match and 44% for other teams.
- **Timing with and without the Operator** is left out: only 2 cases had enough rounds.
- **Past answers** use 10,802 rounds in which both teams had full gear, with whole matches kept apart. An answer needs 10 rounds with it and 10 without.
