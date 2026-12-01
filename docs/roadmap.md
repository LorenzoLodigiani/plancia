# Roadmap

> Last updated: **2026-12-01**. This is the index: where each phase stands (written by `plancia rollup` from the steps, never by hand) and what is needed from the maintainer. The detail of a phase is in `roadmap/phase-N.md`: open only the one you work on, and look for a step by its ID with `grep` or `npm run plancia -- show <ID>`. Done steps are in [roadmap/archive/done.md](roadmap/archive/done.md). Decisions are in [decisions.md](decisions.md).
> Status: ⬜ to do · 🟡 in progress · ✅ done · ⛔ blocked.

## Where we stand

<!-- plancia:rollup step columns="Phase,Status,Done,Next" -->
| Phase | Status | Done | Next |
|---|---|---|---|
| [Phase 0 · Read-only web app](roadmap/phase-0.md) | 🟡 | 33/34 | 0.28 Users for everyone who works on a linked project |
| [Phase 1 · Agent side: CLI, hooks, method](roadmap/phase-1.md) | 🟡 | 26/31 | 1.7 Start-of-day brief from `plancia today`, with the tokens measured… |
| [Phase 2 · Open source release](roadmap/phase-2.md) | 🟡 | 32/41 | 2.9 README: what it is in one line, the video, the quickstart with the… |
| [Phase 4 · Dashboard and integrations](roadmap/phase-4.md) | 🟡 | 1/7 | 4.1 Contributions calendar: one square per day, closed work rebuilt… |
<!-- /plancia:rollup -->

## Needs you

| ID | What | Why it blocks |
|---|---|---|
| B4 | Launch date and channels | The posts and the video are written for them (2.24) |

## Answered

What waited for the maintainer and is done; kept so that the older citations lead somewhere.

| ID | What | How it ended |
|---|---|---|
| B1 | Create the GitHub App and install it on one repo | Done: every linked repo is indexed by the App (2.14–2.16) |
| B2 | Choose and buy the domain of the site | plancia.xyz |
| B3 | The account of the public repo and the npm package | `LorenzoLodigiani/plancia` (D30), `plancia-cli` on npm (D35) |
| B5 | How agents in parallel worktrees close items | Closing files per branch (D40) |

## Documents

- [architecture.md](architecture.md): how the packages, the database, the GitHub App, the plugin and the CLI work.
- [decisions.md](decisions.md): what was decided, and what is open.
- The maintainer's own notes (the daily log, how their instance is run) are not in this repo (D31): everything needed to work on Plancia is in the documents above.
