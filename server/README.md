# Peekaboo server

Saves coaches' notes and practice plans in PostgreSQL. The map, Boo and Pe do not need it, so the demo still works if it is down. **Never store GRID match data here.** A card stores which habit it is about, and the app looks up the numbers.

## On this PC
1. Start Docker Desktop.
2. Add `POSTGRES_PASSWORD=<any long random text>` to `.env` in the project folder.
3. In the project folder: `docker compose up -d --wait`
4. In `server/`: `npm install`. Then, in the project folder: `npm run dev:plans`. It runs at http://localhost:8787/api/health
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

## On Google Cloud (not done yet)
The server runs on Cloud Run and the database on Cloud SQL for PostgreSQL 18. Checked against Google's documentation on 24 December 2026; these commands have not been run.

1. Set a budget alert first. Cloud SQL has no always-free tier. The smallest machine in `us-central1` is about $8 a month plus storage, and it charges while it is on.
2. Create the database. Without `--edition=enterprise` the more expensive Enterprise Plus is used:
   `gcloud sql instances create peekaboo-db --database-version=POSTGRES_18 --edition=enterprise --tier=db-f1-micro --region=us-central1 --storage-type=SSD --storage-size=10`
3. Create the `peekaboo` database and user, and keep its password in Secret Manager as `peekaboo-db-password`.
4. Give the Cloud Run service account the roles **Cloud SQL Client** and **Secret Manager Secret Accessor**.
5. From `server/`, with `PROJECT` and the site address filled in:
   `gcloud run deploy peekaboo --source . --region=us-central1 --allow-unauthenticated --max-instances=2 --add-cloudsql-instances=PROJECT:us-central1:peekaboo-db --set-env-vars=PGHOST=/cloudsql/PROJECT:us-central1:peekaboo-db,PGUSER=peekaboo,PGDATABASE=peekaboo,ALLOWED_ORIGINS=https://SITE --update-secrets=PGPASSWORD=peekaboo-db-password:1`
6. Open `/api/health` on the new address. It should answer `{"ok":true}`.

Sources: [Cloud Run to Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/connect-run), [editions and machine types](https://docs.cloud.google.com/sql/docs/postgres/instance-settings), [prices](https://cloud.google.com/sql/pricing), [secrets](https://docs.cloud.google.com/run/docs/configuring/secrets).
