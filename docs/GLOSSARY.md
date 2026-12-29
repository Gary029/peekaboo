# Words used in this project

Short meanings, for readers who do not play VALORANT and for AI tools. The first table is the game. The second is this project's own words.

## The game

| Word | Meaning |
| --- | --- |
| Round | One short game of up to 100 seconds. A match on one map is won with 13 rounds. |
| Attack, defence | One team attacks and tries to plant the spike. The other defends. They change sides after 12 rounds. |
| Spike, plant | The spike is the bomb. To plant is to put it down at a site. |
| Site | A place where the spike can be planted. Maps have two or three, called A, B and C. |
| Agent | The character a player picks for a match. Each agent has its own abilities. |
| Ability | A tool of an agent, such as a smoke, a flash, a wall or a trap (for example Alarmbot, Turret). |
| Operator | The sniper rifle. One shot is enough, so a team plans around the player who holds it. |
| Pistol round | Rounds 1 and 13. Everybody has little money, so only pistols are bought. |
| Eco | A round in which a team saves money and buys little. |
| Trade | A teammate dies and the next player kills that enemy at once. "Who trades me" asks who stands close enough to do that. |
| Rotate | To move from one site to another during a round. |
| Stack | Many players at one site, as in "they are stacking B". In this app a site counts as full from three. |
| Retake | The defenders win a site back after the spike was planted there. |
| Lurk | One attacker walks alone, away from the team. |
| Line-up | The five players of a team in one match, and the agents they picked. |
| Call | What the team agrees to do in a round, said in a few words. |
| Scrim | A practice match against another team. |
| Game Changers | Riot's VALORANT league for women and other marginalised genders. Cloud9 GC is Cloud9's team in it. |
| Patch | A version of the game. Maps change with patches, so old rounds of Lotus and Pearl are kept apart. |

## This project

| Word | Meaning | Where |
| --- | --- | --- |
| Habit | An ability that a player uses at the same place in many rounds, and clearly more often than players of other teams on the same agent. The rule is `isHabit`. | `src/cards.ts` |
| Pe, Eka, Boo | The three mascots. Pe shows habits ("Know it"), Eka makes the match plan and practice ("Practise it"), Boo answers questions and lists unusual rounds ("Spot it"). | `src/Pe.tsx`, `src/Plan.tsx`, `src/Live.tsx`, `src/Boo.tsx` |
| Match plan | At most three calls and one job for each of our five players. | `src/match-plan.ts` |
| Sign | The thing a call waits for, for example "Alarmbot at B Site". Each call also says what to do if it does not come. | `src/plan-signs.ts` |
| Way in | The route onto a site that a call names, with what waits on it. | `src/way-in.ts` |
| Usual | What a player does often apart from abilities: where they start, who holds the Operator, who fights first. | `public/results/usual.json` |
| Stand | How many opponents were reported near each site in the round Boo follows. | `src/live-logic.ts` |
| Near | How many of their abilities were reported near each site in that round. | `src/live-logic.ts` |
| Later | Abilities that usually come 20 seconds or more into a round. | `src/later.ts` |
| Thin | What the app shows when it has few rounds of an opponent. | `src/thin.ts` |
| Bots | Stand-ins that walk the map like an opponent's players did. They move, but they do not shoot. | `src/bots.ts`, `src/round.ts` |
| Slices | The map counts for one team on one map, loaded when a screen needs them. | `public/results/slices/` |
| Check files | Results of our own tests on later matches. Their names end in `-check.json`. | `public/results/` |
| Hidden count | A count from 1 to 4 in one match is not published, to protect the licensed data. The app says "1 to 4". | `docs/DATA.md` |
