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

## On Google Cloud (not online now)
The site ran on Cloud Run on 24 December 2026. That project was deleted on 25 December, so the old address no longer works. The steps below create it again.

One Cloud Run service serves the website and saved plans from one address. The website also works with the database off; plans then stay in the browser. The website and the stop switch were tried on 24 December; the database steps have not been run.

**Cost:** the website should stay in Cloud Run's free amount. The database is about $10 a month (db-f1-micro $0.0105 an hour, plus 10 GB of storage), charged while it is on. Set the budget alert first. It sends an email; it does not stop spending.

Use a project of its own, and name it in every command (`--project=PROJECT`), so other projects are never touched.

1. Project and billing: `gcloud projects create PROJECT --name=Peekaboo`, then link billing in the Google Cloud console and add a budget alert there.
2. Services: `gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com sqladmin.googleapis.com secretmanager.googleapis.com --project=PROJECT`
3. Two identities with few rights: one that runs the app (`peekaboo-run`) and one that builds it (`peekaboo-build`, role Cloud Run Builder).
4. Website, from the project folder:
   `gcloud run deploy peekaboo --source . --region=us-central1 --allow-unauthenticated --max-instances=1 --memory=512Mi --service-account=peekaboo-run@PROJECT.iam.gserviceaccount.com --build-service-account=projects/PROJECT/serviceAccounts/peekaboo-build@PROJECT.iam.gserviceaccount.com --project=PROJECT`
5. Database. Without `--edition=enterprise` the more expensive Enterprise Plus is used:
   `gcloud sql instances create peekaboo-db --database-version=POSTGRES_18 --edition=enterprise --tier=db-f1-micro --region=us-central1 --storage-type=SSD --storage-size=10 --no-storage-auto-increase --project=PROJECT`
6. Create the `peekaboo` database and user. Keep the password in Secret Manager as `peekaboo-db-password`. Give `peekaboo-run` **Cloud SQL Client** on the project and **Secret Manager Secret Accessor** on that one secret.
7. Connect them:
   `gcloud run services update peekaboo --region=us-central1 --add-cloudsql-instances=PROJECT:us-central1:peekaboo-db --set-env-vars=PGHOST=/cloudsql/PROJECT:us-central1:peekaboo-db,PGUSER=peekaboo,PGDATABASE=peekaboo --update-secrets=PGPASSWORD=peekaboo-db-password:1 --project=PROJECT`
8. Open the site and `/api/health`, which should answer `{"ok":true}`.

### Stop switch (`stop/`)
Tested on 24 December 2026 with a pretend over-limit message in test mode; a real disconnect has not been tried. Its account needs Project Billing Manager and Browser on the project.

A small private service that turns off this project's billing when its own Rp100,000 monthly budget is used up. The website then goes offline. Install it before the website, in this order: a Pub/Sub topic; a budget for this project only that sends to the topic; an identity that can only unlink this project's billing (Project Billing Manager on the project; test whether it also needs Project Browser and Billing Account Viewer); the service, private and with `DRY_RUN=true`; a push subscription that signs in. Send a pretend over-budget message, check that the log says `would turn off`, then remove `DRY_RUN`.

Google's cost data can be hours late, so the bill can pass the limit a little. To bring the site back, link billing again. The switch will turn it off again in the same month unless the budget is raised. Turning billing off can delete resources, so keep nothing there that is not also in this repository. [Google's guide](https://docs.cloud.google.com/billing/docs/how-to/disable-billing-with-notifications)

After judging ends on 3 February 2027 (Pacific time), delete the database, or the whole project, to stop the cost.

Sources: [Cloud Run to Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/connect-run), [editions and machine types](https://docs.cloud.google.com/sql/docs/postgres/instance-settings), [database prices](https://cloud.google.com/sql/pricing), [Cloud Run prices](https://cloud.google.com/run/pricing), [secrets](https://docs.cloud.google.com/run/docs/configuring/secrets).
