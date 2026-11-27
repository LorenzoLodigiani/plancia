# Roadmap

> Last updated: **2026-11-27**. This is the index: where each phase stands and what is needed from the maintainer. The detail of a phase is in `roadmap/phase-N.md`: open only the one you work on, and look for a step by its ID with `grep` or `npm run plancia -- show <ID>`. Done steps are in [roadmap/archive/done.md](roadmap/archive/done.md). Decisions are in [decisions.md](decisions.md).
> Status: ⬜ to do · 🟡 in progress · ✅ done · ⛔ blocked.

## Where we stand

| Phase | What | Status | In one line |
|---|---|---|---|
| [0](roadmap/phase-0.md) | Read-only web app | 🟡 | Everything built; what is left is to use it for two weeks and count the visits, which starts with the deploy (B4) |
| [1](roadmap/phase-1.md) | Agent side: CLI, hooks, method | 🟡 | The `plancia` command exists and the radius hook is written; the plugin's checks still run on their own Python reader |
| [2](roadmap/phase-2.md) | Open source release | 🟡 | Code, database and interface are in English on the `english` branch, CI is green; production still runs the Italian version (B4) |
| [3](roadmap/phase-3.md) | Editing from the web | ⬜ | Waits for the GitHub App (B1) |
| [4](roadmap/phase-4.md) | Dashboard and integrations | ⬜ | After editing |

## Needs you

| ID | What | Why it blocks |
|---|---|---|
| B1 | Create the GitHub App (contents read and write) and install it on one repo | Only the owner of the account can; without it nothing can be written from the web (phase 3) |
| B2 | Try the `plancia-cli` branch of the plugin with `claude --plugin-dir` and merge it | On `main` the plugin reaches every linked repo by itself: the radius hook and the schema-driven deadlines wait for a yes |
| B3 | Decide whether the hooks may need Node (D19) | Until then the plugin keeps its Python reader next to the CLI, and the conformance test keeps them equal |
| B4 | Run the coordinated deploy of the English version, as in [operations.md](operations.md#deploying-a-change-that-touches-the-index-format-or-the-database) | The agent is not allowed to push migrations to the production database; until then `main` and production stay on the Italian version, and nothing new can be merged |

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
