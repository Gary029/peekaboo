# Rules for coding agents (Claude Code, Junie, Codex)

New to the project? If you have `docs/TEAM.md` (sent to teammates, not in this repository), read it first. Setup is in `README.md`.

- Never commit GRID match data, or any extract, cache or database built from it. Extracts go to `PEEKABOO_DERIVED_DIR`, outside this repository.
- Never bypass the git hooks with `--no-verify`.
- Read match data from `STL_DATA_DIR`. Stream the `.zst` files; do not unpack them to disk.
- Published result files hold counts, scores, sample sizes and Boo's short round lists (Cloud9 allows showing data points, never GRID files: forum topic 46045). The rounds behind a count (`evidence.json`) stay in `PEEKABOO_DERIVED_DIR`; only the local dev server shows them.
- Lotus before patch 12.05 and Pearl before patch 11.08 are separate maps. Never add their rounds to the current ones.
- Every number on screen shows its sample size. Below the minimum, show "not enough data".
- Test on matches played later than the ones learned from.
- Log each task in `docs/BUILD_LOG.md`: tool, what it did, what a person changed.
