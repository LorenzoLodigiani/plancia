# Roadmap

> Last updated: **2026-12-01**. This is the index: where each phase stands and what is needed from the maintainer. The detail of a phase is in `roadmap/phase-N.md`: open only the one you work on, and look for a step by its ID with `grep` or `npm run plancia -- show <ID>`. Done steps are in [roadmap/archive/done.md](roadmap/archive/done.md). Decisions are in [decisions.md](decisions.md).
> Status: ⬜ to do · 🟡 in progress · ✅ done · ⛔ blocked.

## Where we stand

| Phase | What | Status | In one line |
|---|---|---|---|
| [0](roadmap/phase-0.md) | Read-only web app | 🟡 | Everything built and in production, this repo included; what is left is users for everyone on a linked project (0.28); visits are counted since 2026-11-27 |
| [1](roadmap/phase-1.md) | Agent side: CLI, hooks, method | 🟡 | The method's conventions are rules of core (D25), the plugin runs on them (D26) and moves nothing the schema does not ask for (1.23, D43); the agent is warned when an edit rests on what someone else changed (1.17); an orphan ID stops the push (1.18); `init` proposes a schema (1.9); the same hooks in Codex and Cursor (1.19); wikilinks are links (1.20); `plancia source` for `/source` (1.15); an ID taken twice in parallel stops the push (1.21); parallel worktrees close items without conflicts (1.22) |
| [2](roadmap/phase-2.md) | Open source release | 🟡 | Every linked repo is indexed by the GitHub App (2.14–2.16); plugin and template are in this repo (2.6); the site says self-hosted everywhere (2.29); Linear and Notion come in as mirrors (2.21); the repo is public with a clean history (2.7) and released as v0.4.0 (2.8), the plugin installs from GitHub (2.19); the web app runs from a Docker image too (2.31); the pre-launch review is fixed (2.32–2.35) |
| [3](roadmap/phase-3.md) | Editing from the web | ⬜ | The GitHub App is installed everywhere; next it asks for write access (3.2) |
| [4](roadmap/phase-4.md) | Dashboard and integrations | 🟡 | The history of an item is done (4.7); the rest after editing |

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

## When to stop

- If the work takes time away from the projects it serves, it pauses.
- If writing through git produces frequent conflicts in real use, where the truth of structured data lives is decided again.

## Documents

- [architecture.md](architecture.md): how the packages, the database, the GitHub App, the plugin and the CLI work.
- [decisions.md](decisions.md): what was decided, and what is open.
- The maintainer's own notes (the daily log, how their instance is run) are not in this repo (D31): everything needed to work on Plancia is in the documents above.
