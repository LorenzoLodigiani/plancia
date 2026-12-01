# Roadmap

> Last updated: **2026-12-01**. This is the index: where each phase stands and what is needed from the maintainer. The detail of a phase is in `roadmap/phase-N.md`: open only the one you work on, and look for a step by its ID with `grep` or `npm run plancia -- show <ID>`. Done steps are in [roadmap/archive/done.md](roadmap/archive/done.md). Decisions are in [decisions.md](decisions.md).
> Status: ⬜ to do · 🟡 in progress · ✅ done · ⛔ blocked.

## Where we stand

| Phase | What | Status | In one line |
|---|---|---|---|
| [0](roadmap/phase-0.md) | Read-only web app | 🟡 | Everything built and in production, this repo included; what is left is to use it for two weeks: visits are counted since 2026-11-27 |
| [1](roadmap/phase-1.md) | Agent side: CLI, hooks, method | 🟡 | The method's conventions are rules of core (D25), the plugin runs on them (D26); the agent is warned when an edit rests on what someone else changed (1.17); an orphan ID stops the push (1.18); `init` proposes a schema (1.9); still to build for the site: Cursor and Codex (1.19) |
| [2](roadmap/phase-2.md) | Open source release | 🟡 | Every linked repo is indexed by the GitHub App, the Action is gone (2.14–2.16); plugin and template are in this repo (2.6); the launch list is in steps |
| [3](roadmap/phase-3.md) | Editing from the web | ⬜ | The GitHub App is installed everywhere; next it asks for write access (3.2) |
| [4](roadmap/phase-4.md) | Dashboard and integrations | 🟡 | The history of an item is done (4.7); the rest after editing |

## Needs you

| ID | What | Why it blocks |
|---|---|---|
| B3 | Publish `plancia-cli` (D35): `npm publish -w plancia-cli` from your own terminal, which opens the browser for the passkey | `npx plancia-cli init` on the site, the README and the guide works only once it is on npm (2.8) |
| B4 | Launch date and channels | The posts and the video are written for them (2.24) |

## When to stop

- If after two weeks of real use `admin usage` shows that Plancia is not opened at least a few days a week, the web app stops here: the value was in the method, and the method stays.
- If the work takes time away from the projects it serves, it pauses.
- If writing through git produces frequent conflicts in real use, where the truth of structured data lives is decided again.

## Documents

- [architecture.md](architecture.md): how the packages, the database, the Action and the CLI work.
- [decisions.md](decisions.md): what was decided, and what is open.
- Private, in `private/` (D31): `operations.md` (where our instance runs and how a change is deployed), the daily log, the review of 2026-11-27 and the context the project started from.
