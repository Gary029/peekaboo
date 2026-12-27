# Peekaboo

![Peekaboo, with its three scouts: Pe knows it, Eka practises it, Boo spots it](docs/images/hero.jpg)

**Peekaboo is a scouting app for Cloud9's VALORANT coaches and players, shown on the 2026 matches of its Game Changers team (Cloud9 GC). It finds what an opponent usually does and turns it into a match plan the team can practise.**

[![checks](https://github.com/Gary029/peekaboo/actions/workflows/checks.yml/badge.svg)](https://github.com/Gary029/peekaboo/actions/workflows/checks.yml)
Made for the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026, Category 1. It works on your computer today; an online version is coming.
[One-page PDF](docs/one-page/Peekaboo-one-page.pdf) · [How it works](docs/METHOD.md) · [How AI tools built it](AI_SHOWCASE.md)

## The idea in one example

In VALORANT, two teams of five play short rounds. One team attacks and tries to plant a bomb (the spike) at a place called a site; the other defends. Each player has abilities, such as smoke or a trap. A player who always uses the same one in the same place can be read.

Elab0rate, who plays for a team named ":3", used the ability Shear from the place Mid Shops in **32 of 40** attacking rounds on the map Pearl. Players of other teams with the same agent did that in 53 of 155 rounds (34%).

**Would we have seen it coming?** This one, yes: 23 of 28 rounds before the match of 31 May, and 9 of 12 in it. Not always: the same player's Razorvine at B Link fell from 17 of 30 to fewer than 5 of 8. The app shows this for each opponent, and [the results page](docs/RESULTS.md) has the total.

**A match Cloud9 GC lost:** 9:13 against FlyQuest Red on Haven, 20 July 2026. The day before, the earlier matches already showed 5 habits, and 4 came back in that match. The app opens on this match. Knowing a habit does not win a match, but it gives the team something to prepare.

![The lost match: what was known the day before, and what came back](docs/images/loss.jpg)

The three scouts turn a habit into work:

| Scout | Job | With a habit |
| --- | --- | --- |
| **Pe** | Know it | Finds the habit and compares it with other teams |
| **Eka** | Practise it | Makes it Call 1 of the match plan: "if we see this, we do that", with a job for each player |
| **Boo** | Spot it | Listens in training, or while you watch their other matches ("four at A"), and says what usually came next. Also lists the rounds where a player broke the pattern |

| | |
| --- | --- |
| ![The match plan with three calls](docs/images/plan.jpg) | ![Boo answers "three at B"](docs/images/live.jpg) |
| ![The 3D map with one ability](docs/one-page/screens/map.jpg) | ![One player's own page](docs/one-page/screens/me.jpg) |

The pictures are from our own copy. Two things need private files and look a little different in yours: Boo's odds come from its model (yours uses counts), and the map lists the rounds behind each number.

**Not every opponent has a habit:** only 13 of the 36 opponent and map pairs show something clear. The list puts those first. For the others the app says that nothing is clear, and the match plan falls back on what works for all teams.

There is more: a practice round with bots, playstyles, pistol rounds, retakes, and loading your own scrim notes. See [all features](docs/FEATURES.md).

## Try it

Needs [Node](https://nodejs.org) 22.18 or newer. No key, no database and no match data.

```
npm install
npm run dev
```

Open http://localhost:5173 and follow the lost match:

1. **Know it:** read what was known the day before, then press **See our answer for next time**.
2. **Practise it:** the match plan is already filled in, with a place and a job for each player. Change any word, or change who leads.
3. **Talk to Boo:** type `four at A`, then `three at A`. Boo names a site only when the past rounds are clear enough, and says when it is still open. This copy has no trained model, so Boo answers from the counts.

Pearl was not in the map pool in December 2026. Haven was: the app opens on **FlyQuest Red** and **Haven**.

A message about port 8787 in the terminal is normal: the optional server is not running.

## For the judges

| Criterion | Where to look |
| --- | --- |
| Technological Implementation | How we used JetBrains tools, below, and [six mistakes we caught](AI_SHOWCASE.md) |
| Design | One choice of opponent and map drives every screen. All 3D art is ours, made in code |
| Potential Impact | Habits are tested on later matches, below |
| Quality of the Idea | One habit goes from a number, to a plan, to a practice round against bots based on the real opponent |
| Presentation | The [one-page PDF](docs/one-page/Peekaboo-one-page.pdf). The video is on its way |

### How we used JetBrains tools

| Tool | What it did | Proof |
| --- | --- | --- |
| **Junie** | Seven coding tasks, such as the code for the maps Split and Pearl. Also six reviews, mostly of code by Claude Code | [Task files](docs/tasks), [reviews](docs/reviews) |
| **JetBrains Air** | A Claude agent in Air built the first map view and the look-back test | [Task 1](docs/tasks/01-map-view.md), [task 9](docs/tasks/09-look-back.md) |
| **WebStorm** | Run buttons, the list of agent sessions, and the formatter that laid out all the code | [.run](.run), [.idea](.idea) |

Claude Code wrote most of the other code and checked what Junie and Air made. Junie checked Claude Code. The [build log](docs/BUILD_LOG.md) says who did what.

![Five Junie tasks in WebStorm, with the cost of each](docs/images/junie-sessions.jpg)

## Does it hold up?

Everything learns from earlier matches and is tested on later ones. We used 857 official matches. The files are licensed and are not in this repository. It has counts made from them, and short lists of rounds to watch.

**Before** is how often the player did it in earlier matches. **Next match** is how often they did it again. **Other teams** is how often others do the same: a habit is only useful when it stays above that.

| Question | Before | Next match | Other teams |
| --- | --- | --- | --- |
| Do ability habits come back? (1,223 habits) | 67% of rounds | **57%** | 30% |
| Does the same player hold the Operator? (530) | 32% | **22%** | 4% |
| Do players keep taking the first fight? (207) | 47% | **31%** | 26%. Barely a habit |

| Which site will they plant on? (349 later matches) | Names a site | Right when it does |
| --- | --- | --- |
| Counting past rounds | 24% | 73% |
| Boo's small model (logistic regression) | **40%** | **79%** |
| Counting, also told where their biggest group stands | 45% | 76% |
| The model and the counts together, told the same (this is what Boo says) | **56%** | **78%** |

**How the match data is protected:** the licence allows total results, but no match data. So the practice bots' files hide every number under 5: a small number in one match can point to a single round. The same goes for a habit in a player's last match. Boo's lists do name single rounds, with the date and the opponent so people can find them, but nothing about how the round went on except who won it. You can still choose which matches the bots learn from. The gaps are filled with what players of that agent usually do, so the bots are a little less exact. [The rule, the cost and the other files](docs/DATA.md#what-we-hide-in-the-bot-files). The organisers have not reviewed this.

Boo stays quiet when it is not sure, so "names a site" is how often it gives an answer. This test has only rounds with a plant, and every ability and kill was known. **What we cannot say:** that this wins rounds, or that a coach likes it. No Cloud9 coach has tried it yet. Riot's event rules do not allow Boo in official matches; it is for training and for watching. [All results, including the weak ones](docs/RESULTS.md).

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

Check it yourself: `npm test`, then `npm run build`. Working on the code, or an AI agent? Start with [AGENTS.md](AGENTS.md).

## Licence and credits

The code is under the [MIT licence](LICENSE). It does not cover the match data, which is provided by GRID, is licensed, and is [not in this repository](docs/DATA.md). Place names come from [valorant-api.com](https://valorant-api.com). No VALORANT pictures or models are used. Boo's voice was recorded with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), an open voice model (Apache-2.0). The characters are our own designs.

Peekaboo isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
