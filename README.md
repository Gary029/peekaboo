# Peekaboo

![Peekaboo, with its three scouts: Pe knows it, Eka practises it, Boo spots it](docs/images/hero.jpg)

**Peekaboo helps VALORANT coaches and players turn what an opponent usually does into an answer the team can practise.** It is a website with three helpers: Pe finds an opponent's habits, Eka turns them into a match plan and a practice round, and Boo answers questions about both. It is shown on real matches of Cloud9's Game Changers team (2026 season).

**Does a habit come back?** Across 1,223 habits in 472 matches, a habit found this way came back in **57% of the rounds** of the team's next match (the average over all habits). Players of other teams on the same agent did the same thing in 30%, also averaged over all habits ([numbers](public/results/habit-check.json), [how they are counted](pipeline/habit-check.ts)). The weaker results are published too: [all results](docs/RESULTS.md).

[![checks](https://github.com/Gary029/peekaboo/actions/workflows/checks.yml/badge.svg)](https://github.com/Gary029/peekaboo/actions/workflows/checks.yml)
**Try it now:** https://peekaboo-scout.web.app (nothing to install). **Watch the video:** https://youtu.be/48vrwOq2tVg (under 3 minutes).

**Run it yourself:** `npm install`, then `npm run dev`, then open http://localhost:5173. It needs [Node](https://nodejs.org) 22.18 or newer, and no key, database or match data. [What to try first](#try-it). To see the method without any match data: `npm run sample`.

Made for the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026, Category 1 (a scouting tool for VALORANT Game Changers). The online copy is the public version: no match data and no trained model, and plans stay in your browser.
[One-page PDF](docs/one-page/Peekaboo-one-page.pdf) · [How it works](docs/METHOD.md) · [Results](docs/RESULTS.md) · [Words explained](docs/GLOSSARY.md) · [How we used the tools](AI_SHOWCASE.md) · [For AI agents](AGENTS.md)

## The idea in one example

In VALORANT, two teams of five play short rounds. One team attacks and tries to plant a bomb (the spike) at a place called a site; the other defends. Each player has abilities, such as smoke or a trap. A player who always uses the same one in the same place can be read.

![The first screen: one habit, its spot on the map, our answer and a button to practise it](docs/images/first.jpg)

**Know it.** On Haven, Jazzyk1ns of FlyQuest Red puts an Alarmbot (a trap) at B Site in **65 of 76** defending rounds so far. Players of other teams with the same agent do that in 43% (for this one habit; the 30% above is the average over all habits). That gap is what makes it a **habit**: something a player does at the same place in many rounds, and clearly more often than others.

**Practise it.** That becomes a call in the match plan, here call 1: who leads, what we do, and what we do if the trap is not there. Two teammates copy the habit in a custom game and sometimes leave it out, so the team learns to look first.

**Spot it.** Boo, a voice helper, listens in training ("four at A": four of them were seen at site A) and says what usually came next. It also answers a player's questions, such as "who trades me" (who is close enough to hit back if I go down). All such words are in the [glossary](docs/GLOSSARY.md).

**Would we have seen it coming?** Cloud9 GC lost to FlyQuest Red on Haven, 9:13, on 20 July 2026. The matches before it already showed 5 habits, and 4 came back. Not always: on Pearl, another opponent's habit fell from 17 of 30 rounds to fewer than 5 of 8. Knowing a habit does not win a match, but it gives the team something to prepare.

**Can a coach check it?** Yes. Every ability habit has a list of the matches behind it, with the date, the opponent and the count (a count of 1 to 4 is hidden, to protect the licensed data). On a computer with the licensed match data, it also lists every round with the round clock, including the rounds where the habit did not come.

The three scouts turn a habit into work:

| Scout | Job | With a habit |
| --- | --- | --- |
| **Pe** | Know it | Finds abilities, and who holds the Operator (the sniper rifle), and compares them with other teams |
| **Eka** | Practise it | Makes it a call in the match plan: "if we see this, we do that", with a job for each player |
| **Boo** | Spot it | Listens in training, or while you watch their other matches ("four at A"), and says what usually came next. Also lists the rounds where a player broke the pattern |

| | |
| --- | --- |
| ![The match plan with three calls](docs/images/plan.jpg) | ![Boo answers "four at C"](docs/images/live.jpg) |
| ![The 3D map with one ability](docs/one-page/screens/map.jpg) | ![One player's own page](docs/one-page/screens/me.jpg) |

**Not every opponent has a habit:** only 13 of the 36 opponent and map pairs show something clear. The list puts those first. For the others the app says that nothing is clear, and the match plan starts from what all teams do, marked as a first idea.

**Can I use it for my own team?** Yes, without code. The screen *Add your matches* takes a CSV file of your own scrim notes ([example](public/example-rounds.csv)). They stay in your browser, and a new team becomes a new opponent. The opponents that come with the app are the teams Cloud9 GC met in 2026.

**What it is not:** it does not say who will win, it is not for use during an official match, and it is not a Riot product.

There is more: a practice round with bots, playstyles, pistol rounds, retakes, and loading your own scrim notes. See [all features](docs/FEATURES.md).

## Try it

Needs [Node](https://nodejs.org) 22.18 or newer. No key, no database and no match data.

```
npm install
npm run dev
```

Open http://localhost:5173. Everything below works in your copy. Two parts use private match data and are simpler without it: Boo's odds come from counts instead of its trained model (right 76% of the time instead of 78%, [table](#does-it-hold-up)), and a habit lists its matches but not each round.

1. **Know it:** the first card is one habit and our answer. Press **See the match plan**.
2. **Practise it:** read the calls. Each one says how sure it is. Open **Why this call** to see the matches behind it. Press **Change the plan** to change any word, or who leads, and to tap exact smoke spots on a small map.
3. **Talk to Boo:** type `four at A`, then `three at A`. Boo names a site only when the past rounds are clear enough, and says when it is still open.

A message about port 8787 in the terminal is normal: the optional server is not running.

## For the judges

| Criterion | Where to look |
| --- | --- |
| Technological Implementation | A pipeline that reads 857 matches, two small models trained by our own code, tests on later matches, and more than 400 automatic tests. How we used JetBrains tools is below, with [eight mistakes we caught](AI_SHOWCASE.md) |
| Design | One choice of opponent and map drives the plan, the player pages, the practice and Boo. The map follows it too, and has its own filters for a closer look. All 3D art is ours, made in code |
| Potential Impact | Habits are tested on later matches, below. Among Game Changers teams they came back in 58% of rounds, against 31% for other teams |
| Quality of the Idea | One habit goes from a number, to a call, to a drill where teammates copy it and sometimes leave it out |
| Presentation | The [one-page PDF](docs/one-page/Peekaboo-one-page.pdf). The [demo video](https://youtu.be/48vrwOq2tVg), under 3 minutes |

### How we used JetBrains tools

| Tool | What it did | Proof |
| --- | --- | --- |
| **Junie** | Nine tasks: seven coding tasks, such as the code for the maps Split and Pearl, and two recounts of how teams guard each site. Also six reviews, mostly of code by Claude Code. Its two recounts found a fault in our own test and a sentence that claimed too much | [Task files](docs/tasks), [reviews](docs/reviews) |
| **JetBrains Air** | A Claude agent in Air built the first map view and the look-back test | [Task 1](docs/tasks/01-map-view.md), [task 9](docs/tasks/09-look-back.md) |
| **WebStorm** | Run buttons, the list of agent sessions, and the formatter that laid out all the code | [.run](.run), [.idea](.idea) |

We also used Claude Code, which checked what Junie and Air made. Junie checked Claude Code. The [build log](docs/BUILD_LOG.md) says who did what.

![Five Junie tasks in WebStorm, with the cost of each](docs/images/junie-sessions.jpg)

## Does it hold up?

In the tests below, everything learns from earlier matches and is tested on later ones. The pages show all matches up to today. We used 857 official matches. The files are licensed and are not in this repository. It has counts made from them, and short lists of rounds to watch.

**Before** is how often the player did it in earlier matches. **Next match** is how often they did it again. **Other teams** is how often others do the same: a habit is only useful when it stays above that.

| Question | Before | Next match | Other teams |
| --- | --- | --- | --- |
| Do ability habits come back? (1,223 habits, 472 matches) | 67% of rounds | **57%** (95% range 55 to 59%) | 30% |
| The same, only Game Changers teams (962) | 68% | **58%** (55 to 60%) | 31% |
| Does the same player hold the Operator? (530) | 32% | **22%** | 4% |
| Do players keep taking the first fight? (207) | 47% | **31%** | 26%. Barely a habit |

| Which site will they plant on? (14,512 moments in 349 later matches) | Names a site | Right when it does |
| --- | --- | --- |
| Counting past rounds | 24% | 73% |
| Boo's small model (logistic regression) | **40%** | **79%** |
| **The public version**, by counting: abilities, and where their biggest group stands | **50%** | **76%** |
| Boo with its trained model, told the same | **54%** | **78%** |

The last two rows are Boo's real answers, with the same rule as in the app. The trained model stays out of this repository because of the data licence, so a copy you build is the public version.

**How the match data is protected:** as we read the licence, it allows total results, but no match data. The organisers have not reviewed this reading. So the practice bots' files hide every number under 5: a small number in one match can point to a single round. The same goes for a habit in a player's last match. Some short lists do name single rounds, so that people can find and watch them: the date, the opponent, the round number, who won, and the one play it is about (the player, the agent, the ability or gun, the place and the second). Nothing else about the round is there. You can still choose which matches the bots learn from. The gaps are filled with what players of that agent usually do, so the bots are a little less exact. [The rule, the cost and the other files](docs/DATA.md#what-we-hide-in-the-bot-files).

Boo stays quiet when it is not sure, so "names a site" is how often it gives an answer. This test has only rounds with a plant, and every ability and kill was known. We do not claim that it wins rounds, and no Cloud9 coach has used it yet. Boo is for training and for watching other matches: Riot's event rules do not allow such tools in official matches. [All results, including the weak ones](docs/RESULTS.md).

## How it is built

```mermaid
flowchart LR
  G[(GRID match data<br/>private)] --> P["pipeline/<br/>TypeScript scripts"]
  P --> C["public/results/<br/>counts"]
  P --> M["Boo's small model, 14 KB<br/>private"]
  C --> A["src/<br/>React and three.js app"]
  M -.-> A
  C --> S["server/ (optional)<br/>saved plans, MCP, chat"]
  A <--> S
  S <--> T["AI tools<br/>such as Junie and Claude"]
```

| Folder | What is in it |
| --- | --- |
| [`src/`](src) | The app. The rules are in `.ts` files, the screens in `.tsx` files |
| [`pipeline/`](pipeline) | Scripts that read match data, make the counts and test them |
| [`server/`](server/README.md) | Optional: saved plans, and read-only tools for AI (MCP) |
| [`docs/`](docs) | Method, results, task files, reviews and the build log |
| [`scripts/`](scripts) | The match-data guard and the browser checks |
| [`stop/`](stop) | Optional, for hosting on Google Cloud: a small function that turns billing off when a budget is reached |
| `.idea/`, `.run/`, `.junie/` | Settings for WebStorm and Junie. Not needed to run the app |

Check it yourself: `npm test`, then `npm run build`. Working on the code, or an AI agent? Start with [AGENTS.md](AGENTS.md).

## Licence and credits

What was checked for security, and what was not: [docs/security.md](docs/security.md).

The code is under the [MIT licence](LICENSE). It does not cover the match data, which is provided by GRID, is licensed, and is [not in this repository](docs/DATA.md). **Outside sources:** place names, agent types and kinds of abilities were taken from or checked against [valorant-api.com](https://valorant-api.com). Game times, prices and ability limits come from [Riot's VALORANT wiki](https://wiki.playvalorant.com) and patch notes, read on 27 December 2026. No VALORANT pictures or models are used. Boo's voice was recorded with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), an open voice model (Apache-2.0). The characters are our own designs.

Peekaboo isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
