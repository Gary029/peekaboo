# How AI tools built Peekaboo, and how we caught their mistakes

Peekaboo is a VALORANT scouting app for Cloud9 GC. Gary chose the idea, the features and the look. AI agents wrote the code. A coach may act on these numbers, so the main question was not "can AI write this?" but "how do we know it is right?"

Our answer: **one agent builds, another one checks, and a sample of the numbers is counted again with separate code.**

## Who did what

| Tool | What it did here | Proof |
| --- | --- | --- |
| **JetBrains Air** | The first map of ability and Operator positions, and "Would this have helped?", which puts a past match next to what Peekaboo would have said the day before. Both by a Claude agent working in Air from a written task | [Task 1](docs/tasks/01-map-view.md), [task 9](docs/tasks/09-look-back.md) |
| **Junie** (JetBrains, command line) | The code for two of the four maps, Boo's unusual times and guns, Pe's team spending, what other teams did against a habit in Eka, the counts behind the spike screen, own rounds in every habit, the patch and line-up filters on the map, and a separate recount of how teams guard each site. After most tasks it recounted a sample of its numbers with separate code | [Task 2](docs/tasks/02-split-and-pearl.md), [task 3](docs/tasks/03-four-maps-on-screen.md), [task 4](docs/tasks/04-guns-timing-spending.md), [task 5](docs/tasks/05-what-worked-against-it.md), [task 6](docs/tasks/06-patch-and-line-up-filters.md), [task 7](docs/tasks/07-spike.md), [task 8](docs/tasks/08-own-rounds-everywhere.md), [task 10](docs/tasks/10-open-sites.md) |
| **WebStorm** | The project home: shared run buttons for the app, tests, build and data server, and one list of Junie's sessions with their cost. Its formatter laid out all 183 code files, and a comparison of the compiled code showed that only the layout changed | [.run](.run), [.idea](.idea) |
| **Claude Code** | Most of the other code, the task files, and the review of what Air and Junie made | [Build log](docs/BUILD_LOG.md) |

## What made it work

**1. A task file, not a chat.** Each JetBrains task is a short file: the goal, the rules, the traps we already knew, and a "Done when" list. Junie got the place names, the patch in which Pearl changed and the files it could touch.

**2. The project explains itself.** [AGENTS.md](AGENTS.md) holds the rules for every agent: never commit match data, never mix the old and new Lotus, show the sample size with every number. Git hooks stop a commit with match-data files in it, whoever makes it.

**3. Junie can ask the app.** Peekaboo has a small MCP server. [Junie's settings](.junie/mcp/mcp.json) connect to it, so in task 3 Junie compared its own round counts with the ones the app gives. They matched.

**4. Numbers are counted again.** After a task, a sample of its numbers is counted a second time. The [recount skill](.junie/skills/recount/SKILL.md) asks for a throwaway script that shares no code with the app, because a shared mistake would hide.

**5. Junie reviews Claude too.** A read-only [Junie agent](.junie/agents/data-reviewer.md) read code that Claude Code wrote and could not change it. The findings and our answers are in [docs/reviews](docs/reviews).

## One review, from finding to test

Claude Code wrote the pistol-round screen. Junie's read-only reviewer then read the code and reported ten points ([the review](docs/reviews/04-junie-reviews-pistol.md)). The first one:

| Step | What happened |
| --- | --- |
| **Finding** | A match that ends 13-0 stops right after round 13. The code needed rounds 14 and 15 to exist, so the second pistol round of such a match was dropped without a word. |
| **Fix** | [`halvesOf` in `pipeline/pistol.ts`](pipeline/pistol.ts) keeps the pistol round and stores "unknown" for the two rounds that were never played. |
| **Test** | [`pipeline/pistol.test.ts`](pipeline/pistol.test.ts): "a match that ends 13-0 keeps its second pistol". It builds such a match and expects four lines, two for each team. |
| **Effect** | No published number changed. The fault would have shown only in a match that ends 13-0. |

## Eight mistakes we caught

- **A player compared with themselves.** After a change of team, a player's old rounds counted as "others". Junie found this in the new playstyle numbers, and also that our first test could see later matches. After both fixes, two kinds of label no longer held up, so we removed them.
- **A comparison that left out zeros.** Claude Code's spike screen compared a player over all sites with other teams on only some of them. A normal play could look like a habit. Junie's review found it. Zeros are now stored and a test covers it.
- **The map missed almost a third of ability uses.** The map made in Air counted only the first use in each round, but 31% of uses were spread over several squares. The review found it, and all 17,165 square counts then matched a separate recount.
- **A tidy change that would have moved old numbers.** Junie left old Pearl rounds out of everything, as asked. That also took them out of a general table of win chances that Lotus and Haven use. The review put them back, and every Lotus and Haven result stayed the same.
- **A button that opened the wrong map.** "Open the map" always showed the same team. Junie fixed it, and the review then found two cases it had missed.
- **A pause that looked like a surprise.** Boo said a player used a smoke "194 seconds before the round". The match was paused. Boo no longer lists uses from before the round starts, and the next task file warned Junie to look for values that cannot be real play.
- **A test that could learn from its own match.** Claude Code tested whether teams leave the same site open again. Junie's [review](docs/reviews/07-junie-recounts-open-sites.md) found that an earlier round of the same match could count as the past. We fixed it, a test now holds the rule (`pipeline/earlier.test.ts`), and the result stayed the same. Junie also counted all 15 rows again, and they matched.
- **A sentence that claimed too much.** Claude Code compared where a team stands with and without its wall, and wrote "it moves nobody". Junie [counted it again](docs/reviews/08-junie-recounts-the-wall.md), started from a run button in WebStorm. The counts were equal, but equal averages do not prove that nobody moved, and late uses were counted wrongly. We changed the sentence and removed 8 of 17 comparisons.

It worked the other way too. One of our tests makes commits with the hooks turned off, in a throwaway folder, and our rules forbid that. Junie noticed, ran the other tests and said so. In its last task a helper agent did run that test, and Junie reported that as well.

## Did AI make it faster?
We can say what it cost: Junie's first five tasks came to $8.03 in WebStorm's session list. The spike counts cost $1.81, own rounds and the data command $0.63, and the first four of its six reviews $0.59, from Junie's own session files. The first five added two maps, two kinds of surprise, team spending, past answers and two filters. The two new maps took the opponent and map choices with a clear habit from 6 of 18 to 13 of 36. We did not time the same work without AI, so we make no claim about hours saved.

## What we would tell another team
Write down what "done" means before the agent starts. Let a second agent look for what the first one missed. When a number matters, count it again with code that has never seen the first answer.
