---
description: Run every check Peekaboo has before results or code go public
---

Run these from the project folder and stop at the first one that fails: `npm run build`, `npm test`, `npm run check:data`. Then use the data-reviewer agent on the files that changed since the last commit.

Answer with a table: check, passed or failed, and the first error line if it failed. Do not fix anything. Say which checks need the private match files and were not run.
