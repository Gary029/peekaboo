# Security: what was checked

Checked on 29 December 2026, on the code of that day. This page lists what was looked at and what was not. It does not say that the app is free of faults.

## What the app holds

- The website is static files. A visitor's plans, tries and own match rows stay in that visitor's browser.
- The optional server (`server/`) saves shared plans in PostgreSQL, answers AI tools at `/mcp`, and can run a chat with Claude. The chat is off unless `CHAT=on` and a key are set on the server.
- No accounts, no passwords, no payment.

## What protects it

| Risk | Protection | Where |
| --- | --- | --- |
| Somebody changes another person's plan | Only the browser that made a plan holds its edit key. The server stores a hash and compares in constant time. There is no list of all plans. | `server/src/app.ts` |
| Somebody spends the chat budget | The key stays on the server. 10 questions per visitor per hour, 100 per day for everyone (`CHAT_PER_DAY`), 300 characters per question, counted before the call. | `server/src/ask.ts` |
| A visitor tells the chat to ignore its rules | The chat reads counts only. In Talk to Boo the model may only call one look-up tool, and the words and numbers on the page come from the counts. | `server/src/ask.ts` |
| Script in a plan title or note | Stored and shown as plain text. When the server serves the built site, it sends a content security policy that allows only its own scripts. A copy started with `npm run dev` does not send it. | `src/`, `server/src/site.ts` |
| Huge or broken input | 32 KB per request, fixed lengths per field, at most 25 cards, a clear 400 for a wrong shape. | `server/src/plan.ts` |
| A flood of requests | 300 new plans per hour, 60 AI-tool calls per minute. | `server/src/app.ts` |
| Another website calls the server from a browser | Only the listed origins get permission. `/mcp` refuses every web page that is not listed. | `server/src/app.ts` |
| A formula in a saved spreadsheet | Cells that start with `=`, `+`, `-` or `@` get a leading quote. | `src/exports.ts` |
| Licensed match data in the repository or the built site | Ignored by git, never copied into the image, and checked on every push. | `.gitignore`, `.dockerignore`, `npm run check:data` |

## What was tested

- Every file that git knows and 6,656 saved versions in the history were searched for keys, tokens, passwords and private files: none found. The email addresses in the commits are GitHub's no-reply addresses.
- The built site (3,597 files) was searched the same way: none found. It holds no match files, no trained model and no `.env`.
- `npm audit --omit=dev` for the website and the server: 0 known problems.
- The server tests (`server/test/`) and the `security` group of `scripts/e2e-check.py` try, on a local copy: a wrong key, the key of another plan, SQL and script text as input, odd addresses such as `/.env`, a huge body, eight saves at once, and a call from another website.

## What was not tested

- The server on a host. The online copy (https://peekaboo-scout.web.app) is the website alone on Firebase Hosting: no server, no database, no chat key and no billing linked, so there is nothing to spend. It sends the content security policy from `firebase.json`. On 30 December 2026 we opened it from outside: the private paths (`/.env`, `/model/site.json`, `/results/evidence.json`) answer "not found", and every screen opened without an error. If the server goes online later, limits at the cloud provider, a budget alert and the spending limit for the chat key must be set first.
- An attack by somebody who controls the hosting account or a developer's computer.
- Many visitors at once.

## Known limits

- The limits are counted in the server's memory. With more than one copy of the server, each copy counts for itself.
- Anyone who has the link to a shared plan can read it. Do not put private notes in a shared plan.
- The table of shared plans has no clean-up. On a public server, old plans should be removed by hand or by a scheduled job.
