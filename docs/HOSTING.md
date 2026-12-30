# Put it online on Google Cloud

**Online since 30 December 2026: https://peekaboo-scout.web.app** (Firebase Hosting, project `peekaboo-scout`, free plan, no billing linked).

That copy is the website alone, built with `npm run build`. It has no server, so plans stay in the visitor's browser, the AI chat is off and AI tools cannot connect to it. To put a new version there: `npm run build`, then `python scripts/upload-site.py peekaboo-scout` (it uses the Google login of `gcloud`; `firebase deploy --only hosting` does the same from `firebase.json`). The upload stops if the built site holds the trained model.

## The full version on Cloud Run (not online now)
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

## Stop switch (`stop/`)
Before you rely on it, try one real disconnect on a spare project. Its account needs Project Billing Manager and Browser on the project.

A small private service that turns off this project's billing when its own Rp100,000 monthly budget is used up. The website then goes offline. Install it before the website, in this order: a Pub/Sub topic; a budget for this project only that sends to the topic; an identity that can only unlink this project's billing (Project Billing Manager on the project; test whether it also needs Project Browser and Billing Account Viewer); the service, private and with `DRY_RUN=true`; a push subscription that signs in. Send a pretend over-budget message, check that the log says `would turn off`, then remove `DRY_RUN`.

Google's cost data can be hours late, so the bill can pass the limit a little. To bring the site back, link billing again. The switch will turn it off again in the same month unless the budget is raised. Turning billing off can delete resources, so keep nothing there that is not also in this repository. [Google's guide](https://docs.cloud.google.com/billing/docs/how-to/disable-billing-with-notifications)

After judging ends on 3 February 2027 (Pacific time), delete the database, or the whole project, to stop the cost.

Sources: [Cloud Run to Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/connect-run), [editions and machine types](https://docs.cloud.google.com/sql/docs/postgres/instance-settings), [database prices](https://cloud.google.com/sql/pricing), [Cloud Run prices](https://cloud.google.com/run/pricing), [secrets](https://docs.cloud.google.com/run/docs/configuring/secrets).
