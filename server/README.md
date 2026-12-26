# Peekaboo server

Saves coaches' notes and practice plans in PostgreSQL. The map, Boo and Pe do not need it, so the demo still works if it is down. **Never store GRID match data here.** A card stores which habit it is about, and the app looks up the numbers.

## On this PC
1. Start Docker Desktop.
2. Add `POSTGRES_PASSWORD=<any long random text>` to `.env` in the project folder.
3. In the project folder: `docker compose up -d --wait`
4. In `server/`: `npm install`. Then, in the project folder: `npm run dev:plans`. It runs at http://localhost:8787/api/health. The app must run on its normal port, 5173. For another port, set `ALLOWED_ORIGINS`, or plans stay in the browser
5. Tests, in `server/`: `npm test`. They use a separate database.

`docker compose down` stops it and keeps saved plans. Adding `-v` deletes them.

## API
| Call | Does |
| --- | --- |
| `POST /api/plans` | Saves a plan. Returns its `id` and, once only, its `editKey` |
| `GET /api/plans/:id` | Reads a plan. Anyone with the id can read it |
| `PUT /api/plans/:id` | Changes it. Needs `Authorization: Bearer <editKey>` and the `version` that was edited |
| `DELETE /api/plans/:id` | Deletes it. Needs the edit key |

There are no accounts, so a lost edit key cannot be recovered.

## MCP: ask Peekaboo from an AI tool
The server answers at `/mcp` (Streamable HTTP). It is read-only, needs no key and saves nothing. Tools: `list_teams`, `rare_plays`, `practice_round`, `try_100_rounds`, `after_the_plant`, `what_usually_follows`. A round has a number, so the same number and choices give the same round here and on the website.

- Claude Code: `claude mcp add --transport http peekaboo http://localhost:8787/mcp`
- Tools that use a settings file: `{ "mcpServers": { "peekaboo": { "url": "http://localhost:8787/mcp" } } }`

Limit: 60 requests a minute for everyone together. Web pages cannot call it.

## Chat about a round (off by default)
`/api/ask` sends the question and one bot round to Claude. It needs an Anthropic API key, and every question costs money, so it only runs when it is switched on:

| Setting | Meaning |
| --- | --- |
| `CHAT=on` | Turns it on, also for Boo (`/api/live`): when Boo's own rules do not understand a sentence, Claude reads it and looks up the same counts with a tool |
| `ANTHROPIC_API_KEY` | The key. Online, keep it in Secret Manager |
| `CHAT_PER_DAY` | Questions a day for everyone, normally 100. One person gets 10 an hour |
| `CHAT_MODEL` | Normally `claude-opus-5-6` |

The counters are in memory and start again when the server restarts, so also set a spending limit in the Claude Console. Rounds a coach loads from a CSV file are never sent. Claude Opus 5.6 needs 30-day data retention.

## Put it online
See [docs/HOSTING.md](../docs/HOSTING.md).
