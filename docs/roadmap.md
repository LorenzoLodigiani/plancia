# Roadmap

> Last updated: **2026-11-30**. This is the index: where each phase stands and what is needed from the maintainer. The detail of a phase is in `roadmap/phase-N.md`: open only the one you work on, and look for a step by its ID with `grep` or `npm run plancia -- show <ID>`. Done steps are in [roadmap/archive/done.md](roadmap/archive/done.md). Decisions are in [decisions.md](decisions.md).
> Status: ⬜ to do · 🟡 in progress · ✅ done · ⛔ blocked.

## Where we stand

| Phase | What | Status | In one line |
|---|---|---|---|
| [0](roadmap/phase-0.md) | Read-only web app | 🟡 | Everything built and in production, this repo included; what is left is to use it for two weeks: visits are counted since 2026-11-27 |
| [1](roadmap/phase-1.md) | Agent side: CLI, hooks, method | 🟡 | The archive and the method's conventions are rules of core, declared in the schema (1.11, D25); the hooks share a cached index (1.14); the plugin moves onto them with 2.6 |
| [2](roadmap/phase-2.md) | Open source release | 🟡 | Plugin and template are in this repo, in English (2.6); linking a repo becomes installing the GitHub App (D24, waits for B1); the launch list is in steps |
| [3](roadmap/phase-3.md) | Editing from the web | ⬜ | Waits for the GitHub App (B1) |
| [4](roadmap/phase-4.md) | Dashboard and integrations | 🟡 | The history of an item is done (4.7); the rest after editing |

## Needs you

| ID | What | Why it blocks |
|---|---|---|
| B1 | After the push of `main` and `supabase db push`: open `/setup/github` on the instance, create the App, install it on one repo, "Index now" | Only the owner of the account can; without it there is no indexing without the Action (2.14) and no editing from the web (phase 3) |
| B2 | Choose and buy the domain of the site | The landing, `setup.md` and `llms.txt` need a real address (2.13) |
| B3 | The GitHub account or organisation of the public repo, and the `@plancia` scope on npm | The new history and the release go there (2.7, 2.8) |
| B4 | Launch date and channels | The posts and the video are written for them (2.24) |

## When to stop

- If after two weeks of real use `admin usage` shows that Plancia is not opened at least a few days a week, the web app stops here: the value was in the method, and the method stays.
- If the work takes time away from the projects it serves, it pauses.
- If writing through git produces frequent conflicts in real use, where the truth of structured data lives is decided again.

## Documents

- [architecture.md](architecture.md): how the packages, the database, the Action and the CLI work.
- [operations.md](operations.md): where our instance runs and how a change is deployed.
- [decisions.md](decisions.md): what was decided, and what is open.
- [review/2026-11-27-review.md](review/2026-11-27-review.md): the review this version of the roadmap comes from (in Italian).
- [project-context.md](project-context.md): the context the project started from, written on 2026-11-13 (in Italian).
