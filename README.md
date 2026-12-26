# Peekaboo

![Peekaboo, with its three scouts: Pe knows it, Eka practises it, Boo spots it](docs/images/hero.jpg)

**Peekaboo is a VALORANT scouting app for Cloud9 GC. It finds what an opponent usually does and turns it into a match plan the team can practise.**

[![checks](https://github.com/Gary029/peekaboo/actions/workflows/checks.yml/badge.svg)](https://github.com/Gary029/peekaboo/actions/workflows/checks.yml)
Made for the Cloud9 x JetBrains: Sky's The Limit Hackathon 2026, Category 1. It works on your computer today; an online version is coming.
[One-page PDF](docs/one-page/Peekaboo-one-page.pdf) · [How it works](docs/METHOD.md) · [How AI tools built it](AI_SHOWCASE.md)

## The idea in one example

One :3 player used the same ability from the same place in **32 of 40** attacking rounds on Pearl. Other teams did that in 34% of rounds. The three scouts turn that into work:

| Scout | Job | With this habit |
| --- | --- | --- |
| **Pe** | Know it | Finds the habit and compares it with other teams |
| **Eka** | Practise it | Makes it Call 1 of the match plan: "if we see this, we do that", with a job for each player |
| **Boo** | Spot it | Listens in training ("three at A, 30 seconds in") and says what usually came next. Also lists the rounds where a player broke the pattern |

| | |
| --- | --- |
| ![The match plan with three calls](docs/one-page/screens/plan.jpg) | ![Boo answers "three at B"](docs/one-page/screens/live.jpg) |
| ![The 3D map with one ability](docs/one-page/screens/map.jpg) | ![One player's own page](docs/one-page/screens/me.jpg) |

There is more: a practice round with bots, playstyles, pistol rounds, retakes, and loading your own scrim notes. See [all features](docs/FEATURES.md).

## Try it

Needs [Node](https://nodejs.org) 22.18 or newer. No key, no database and no match data.

```
npm install
npm run dev
```

Open http://localhost:5173, choose **:3** and **Pearl**, and follow the example above:

1. **Know it:** the habit is in the list. Press it to see the count behind it.
2. **Practise it:** the match plan is already filled in. Change any word.
3. **Spot it:** open the live match and type `three at A, 30 seconds in`.

## For the judges

| Criterion | Where to look |
| --- | --- |
| Technological Implementation | Junie, JetBrains Air and WebStorm each did a real job, with [task files](docs/tasks), [code reviews by Junie](docs/reviews) and [six mistakes we caught](AI_SHOWCASE.md) |
| Design | One choice of opponent and map drives every screen. All 3D art is ours, made in code |
| Potential Impact | Habits are tested on later matches, below |
| Quality of the Idea | The usual, the practice and the surprise in one place, and bots built from the real opponent |
| Presentation | The [one-page PDF](docs/one-page/Peekaboo-one-page.pdf). The video is on its way |

## Does it hold up?

Everything learns from earlier matches and is tested on later ones. The match files cover 857 official matches.

| Question | Before | Next match | Other teams |
| --- | --- | --- | --- |
| Do ability habits come back? (1,223 habits) | 67% of rounds | **57%** | 30% |
| Does the same player hold the Operator? (530) | 32% | **22%** | 4% |
| Do players keep taking the first fight? (207) | 47% | **31%** | 26%, so barely |

| Which site will they plant on? (349 later matches) | Names a site | Right when it does |
| --- | --- | --- |
| Counting only | 24% | 73% |
| Boo's small AI model | 40% | 79% |
| The model, told where their biggest group stands | **54%** | **79%** |

The site test has only rounds with a plant, and every ability and kill was known. **What we cannot say:** that this wins rounds, or that a coach likes it. No Cloud9 coach has tried it yet. Riot's event rules do not allow Boo in official matches; it is for training and for watching. [All results, including the weak ones](docs/RESULTS.md).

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

The code is under the [MIT licence](LICENSE). It does not cover the match data, which is provided by GRID, is licensed, and is [not in this repository](docs/DATA.md). Place names come from [valorant-api.com](https://valorant-api.com). No VALORANT pictures or models are used. This project is not endorsed by Riot Games.
