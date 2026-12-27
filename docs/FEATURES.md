# Everything Peekaboo does

The short version is in the [README](../README.md). How the numbers are made is in [METHOD.md](METHOD.md).

## The three scouts

- **Pe** (know it) shows what an opponent's players usually do: who takes the first fight, where they start, who holds the Operator
  and where they use abilities, next to what other teams do. It also shows how the team spends. The same screen shows what Cloud9 GC gives away.
  Each habit also shows the player's last match, so an old habit is easy to spot.
  The first card is one habit from the plan: its spot on a small map, our answer, and a button to train it.
  *Would this have helped?* puts the opponent's latest match next to the habits Peekaboo would have listed the day before, misses included. When the latest match was one we lost, the screen opens with it: the score, what was known the day before, and what came back.
  When there is no clear habit, a *first look* shows weaker signs, each group with its own label: seen so far, the same players on other maps, and what players of their agents often do.
- **Eka** (practise it) writes a match plan: what happened last time, at most three calls, and one job for each Cloud9 GC player. There are two calls for attack and one for defence. Each attack call starts from what the opponent usually does and says how to answer that ability: shoot a trap when it shows up close, wait until a smoke or wall ends, hide from a scan. The answers are in one table (`src/counters.ts`, numbers from patch 13.11); the timing advice is our idea. Site order comes from what happened to all teams there, and the call says when to switch. Each job is two short lines, one for attack and one for defence, with an action, a place and who trades whom. After-plant and retake results are not used, because they did not come back in later matches. A side where nothing about the opponent is clear says "no call yet" and gives what the agent is made for. The practice plan is made from the same calls: in most tries the copying side does the habit, and in some it does not. It starts with the map the coach chose and says when to play a scrim. The plan opens as a finished page to read; *Change the plan* turns it into boxes, so the coach can change every word and who leads each call. On a phone the parts after the calls are folded. Each call card shows the site, one step per line, one short warning and, on the first attack, why it starts there. The counts are behind *Why this call*.
  *Check it* under a call lists the matches behind the habit: date, opponent, count and rounds. With the licensed match data on the computer it also lists each round with the round clock, the misses too, and saves them as a list. When a player had another agent in the latest match on that map, the call says so and that habit is chosen last.
- **Boo** (spot it) lists opponent rounds where a player broke their own pattern: a rare place, a rare time or a rare gun.

## The other tools

My page, Talk to Boo and the map are always in view. Pistol rounds, the spike, the practice round and your own matches are under *More tools*.

A map view, in 2D or 3D with measured ground height, shows where abilities and the Operator are used. The Operator view also lists who holds it, on which agent, how often in each part of the round, and where they were first seen. Filter it by side, player, agent, ability, patch or the exact five agents.

**Talk to Boo:** say what you see ("four at A, 30 seconds in") and Boo answers aloud with what usually followed in past rounds, or says that it is still open. *Watch a match* mode is for watching the opponent's other matches or a recording. Riot's event rules do not allow devices like this in the match area. *Training* mode reads a script of the opponent's round to the teammates who copy them, ten tries, with each ability about as often as in real rounds. Our own players have their side too: they choose their name, hear their job from the match plan, ask questions ("what if I see the Alarmbot?") and say after each try if they did it. 

**How Boo works out the odds:** they come from a small machine-learning model (logistic regression, 14 KB, in the browser). Boo says which signs it leaned on and shows the plain counts beside it. The data licence keeps the trained file out of this repository: `npm run train:site` makes it from the match data, and without it Boo uses the counts. The odds come from all teams and are the same for every opponent, and the page says so. It shows where this opponent planted beside them. Mixing in the opponent's own rounds did not make Boo right more often ([test](METHOD.md)).

**How Boo understands a question:** it marks the names in the sentence (a teammate, their player, an ability, a site), and a second small model, trained on about 17,000 example questions, picks one of 118 topics. Plain checks on who asks, whose ability it is and what is asked (when, where, how often) then rule out topics that do not fit (`src/boo-facts.ts`). It runs in the browser (`src/understand.ts`, `npm run train:boo`). AI wrote the examples, most of the newer ones as different players or as a coach. The model never writes an answer: each topic has one fixed answer, filled in from the match plan and the counts (`src/boo-answers.ts`). When Boo is not sure, it offers up to two questions that it can answer. How to use an ability at each moment of a round (going in, after the plant, in a retake, on defence) is general advice that we wrote, so Boo says "our idea" (`src/ability-use.ts`). It says so when it cannot know something, such as the live money or their ultimates. When it knows only a part, it says that first: "We count where they use it, not when." (`src/boo-gap.ts`).

**Playstyle:** a short label for each player and team, such as "First fighter" or "Operator team", next to others on the same agent, map and side. Agents also show their type (Duelist, Initiator, Controller, Sentinel), with the team's usual mix and a type filter on the map.

**Pistol rounds:** what each player repeats in rounds 1 and 13, what the team does after a lost pistol, and how often saving or buying won the next two rounds. A habit can become an extra drill.

**When the spike goes down:** what teams won with more, even or fewer players alive, where and when this opponent plants, and which abilities they use after it.

**To take away:** a coach page, player jobs, a practice sheet, text for Discord, and a list of rounds to watch as CSV. VALORANT cannot load any of these as bots or settings, so people follow them by hand.

**Practice round:** bots built from the opponent's real players walk the map against a plan you draw, or against Cloud9 GC's own bots.
Choose the matches they learn from, change a bot's agent or play style, choose a site they lean to, repeat the same round by its number, and turn on a voice that reads the calls. The voice plays recordings made with Kokoro, an open voice model. It rounds chances to 5%; the page shows the exact number. A call in a coach's own words uses the voice of the device.
Bots do not shoot and nobody wins. Numbers under 5 in a match are hidden to protect the match data, so a bot from one match alone is mostly like any player of that agent.

**Exact spots:** under *Change the plan*, the coach picks a player and an ability (smokes come first), then taps a small map where it should land and says when. Up to four spots for each call. They are saved with the plan, printed, copied for Discord, shown to that player on My page, and Boo reads them out. The coach chooses them, because the match data shows where a player stood, not where a smoke landed (`src/spots.ts`, `src/Spots.tsx`).

**The way in:** each attack call names the way onto the site, such as "C Lobby, then C Long, onto C Site", with a line on the small map. It starts with the way that most groups of three or more used in past rounds of all teams, and the coach can choose another one or none. Under it, *Careful* says what waits there: one of them at the last place early in half of the rounds or more, their Operator, or an ability they use there in half of the rounds. It changes when the coach picks another way, and names a way that was emptier early when there is one. To smoke or flash it first is our idea. The most used way is not always the best way (`src/way-in.ts`, `npm run export:ways`). It names the player who smokes or flashes that place first, chosen from the abilities each of them has used on this map, and that player's job says the same. When a call goes to the site where they stand most often early, *Careful* says that too, with the count and what to do when it is full.

**Ask Boo about the plan:** a player can ask "who trades me?", "where do I smoke?", "what if it does not come?", "who has the operator?", "what do I do on defence?", "where do they plant?", "who goes in first?", "what if they stack A?" "they rush B, what do I do?", "which way do I go in?", "which way do they come?", "do they push garage?" or "how long does a defuse take?". A rush answer depends on the site and on where the plan has that player. The answers come from the match plan, the counts and a short list of game times and prices from Riot's wiki. General advice starts with "Our idea".

**My page:** a Cloud9 GC player picks their name and sees their job, who to watch with a small map, and a box to ask Boo. Below, folded: what opponents can read about them, one thing to practise, and their past rounds.

**Add your matches:** load a CSV file with notes from scrims. They count for the bots, ability habits, Eka's calls and the map, and stay in your browser. Peekaboo then checks itself on them: did Boo name the right site, and did the habits come back? A new team becomes a new opponent. New match files: `npm run add:data` (`-- --dry-run` shows the steps).

**For AI tools:** the server has a read-only MCP address with teams, rare plays, practice rounds, what happens after the plant and what usually follows a sign, for Claude or for WebStorm's AI tools. See [server/README.md](../server/README.md).
