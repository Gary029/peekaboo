# Team guide

For people joining the project, and for their Claude Code, Junie or other coding agent. State on 25 December 2026.

## What we are making
Peekaboo is a VALORANT scouting app for Cloud9 GC, for the Cloud9 x JetBrains hackathon (Category 1). It finds what an opponent usually does and turns it into things to practise.

- **Deadline: 13 January 2027, 02:00 Jakarta time.** New features stop on 4 January. We want to submit on 9 January.
- Five judging criteria count the same. Technological Implementation breaks a tie first.
- What it does: [README](../README.md). How the numbers are made: [METHOD](METHOD.md). What was done and by which tool: [BUILD_LOG](BUILD_LOG.md).

## Start
Needs Node 22.18 or newer. No match data is needed.

```
git clone https://github.com/Gary029/peekaboo
cd peekaboo
npm install
npm test
npm run dev
```

Open http://localhost:5173 in Chrome or Edge. Boo is at `/#live`. Without the private model file, Boo answers from plain counts. That is normal.

## Work without breaking each other
1. Pick one task below and tell the team, so two people do not change the same files.
2. Make a branch: `git switch -c your-name/short-task`. Do not push to `main`.
3. Before a pull request, run `npm test`, `npm run build` and `npm run check:data`.
4. For a screen change, look at it at computer width (1280) and phone width (375).
5. Add one line to `docs/BUILD_LOG.md`: the tool, what it did, what a person changed. The judges read this.
6. Gary merges, puts things online and submits.

## Tasks
Put your name in the owner column.

| # | Task | Done when | Owner |
| --- | --- | --- | --- |
| 1 | Show the app to a real coach, analyst or serious player for 15 minutes | We have their words: what was useful, what was confusing, what was missing. Ask before using their name | |
| 2 | Try Boo with a real voice, in Chrome and Edge, with game sound on | A list of sentences Boo got wrong, then fixes in `src/listen.ts` or `src/player-side.ts`, each with a test | |
| 3 | Try the app as a new user, on a computer and a phone | Five things that were hard to understand, then clearer words or layout | |
| 4 | Update the video: under 3 minutes, public on YouTube, with the newest screens | A link that opens without signing in. The files are not in this repository: ask Gary | |
| 5 | Devpost page: text, pictures and links | Every link works without signing in. The draft is not in this repository: ask Gary | |
| 6 | Put the website online | Waits for Gary's decision. It must stay online until judging ends on 3 February | |
| 7 | Let a coach's changes reach each player's phone | Only after task 6. Uses saved plans in `server/` | |

Tasks 1 and 2 matter most: no real coach, player or voice has tested the app yet.

## Where things are
| Part | Files |
| --- | --- |
| Pe: habits | `src/Pe.tsx`, `src/usual.ts`, `src/cards.ts` |
| Eka: match and practice plan | `src/Plan.tsx`, `src/MatchPlan.tsx`, `src/match-plan.ts`, `src/PracticePlan.tsx`, `src/practice-plan.ts` |
| Boo: unusual rounds | `src/Boo.tsx`, `pipeline/watch.ts` |
| Boo: voice, live match | `src/Live.tsx`, `src/listen.ts`, `src/live-logic.ts`, `src/voice-in.ts`, `src/site-model.ts` |
| Boo: training | `src/training.ts`, `src/PlayerSide.tsx`, `src/player-side.ts`, `src/Mic.tsx` |
| Map and practice round | `src/Map3D.tsx`, `src/Practice.tsx`, `src/bots.ts`, `src/round.ts` |
| Scripts that make the numbers | `pipeline/` (results in `public/results/`) |
| Optional server: saved plans, MCP, AI chat | `server/` |

## Rules that can lose us the contest
The short list for agents is in [AGENTS.md](../AGENTS.md). In plain words:

- **Never commit GRID match data**, or any file made from it, except the counts in `public/results/`. Never skip the git hooks.
- **Never commit or publish the trained model** (`public/model/`). The data licence limits it. We still have to ask the organisers.
- **Do not download the match data** unless you are registered for this hackathon and have accepted its data licence.
- **No scraping** of vlr.gg or similar sites, and no Riot player API for scouting. Ask the team before adding any new data.
- **Keep AI training off** in your AI tool's privacy settings before it reads match data.
- **Do not turn on anything that costs money**, such as the AI chat, the database or hosting, without Gary.
- **Never put passwords or keys** in code, chat or a prompt.

## What we may say
Say: "they usually do this", with the number of rounds. Say what we have not tested.

Do not say: first, best, more accurate than others, "predicts the match", "wins more rounds", or that coaches asked for it. Boo is for training and for watching, not for a team during an official match. Use "they" for players. Riot Games does not endorse this project.

## Give this to your coding agent
```
Read AGENTS.md and docs/TEAM.md first. I am working on task number __.
Explain in simple words what you will change and which files, then wait for my OK.
Keep the change small, add a test, and run npm test, npm run build and npm run check:data.
Do not commit, push, publish or spend money unless I say so.
```
