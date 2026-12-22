# Plancia

Instructions for Claude Code on this repo. How things work in detail: [docs/architecture.md](docs/architecture.md). Where the work stands and what was decided are the maintainer's, in `private/` (below).

Everything written in the repo (code, messages, documents) is in English; talk to people in the language they write in. What only the maintainer needs (their language, how their instance runs) is in `CLAUDE.local.md`, ignored by git.

## What it is

An operating system for working together with an AI agent. A project's git repo is the memory, Claude Code works on it, and a web app shows everything to people, read-only: every write goes through the agents. Three parts read the same repo with the same code: the web app (which indexes every push through its GitHub App), the `plancia` command (to the agent) and the hooks of the plugin.

## Rules that do not change

1. **The linked repo is the truth, the database is only an index** that can be rebuilt from scratch at any time.
2. **Agnostic.** Nothing of a real project in code, tests, examples or defaults. What is specific to a project lives in its `.plancia/schema.yaml`. Fixtures are invented and live in [examples/demo/](examples/demo/).
3. **One implementation.** Reading the formats, indexing and editing live only in `packages/core`. Web app and CLI import it; never a second version of a rule. `core` does not read the disk: it goes through a `Source`.
4. **The web app reads only**: documents and fields alike; every write goes through the agents in the repo.
5. **Light for the agent:** compact answers, mechanical work in scripts.
6. **A linked repo stays as it is:** only its schema and workflow are ours. Any other write there is declared and approved first.

## Commands

```bash
scripts/check.sh               # everything CI runs, in parallel (about 15 seconds)
npm test                      # every package (the database runs on PGlite, no Docker)
npm run typecheck
npm run plancia -- today      # this repo as Plancia reads it; also show <ID>, radius <ID>, find, check, map
npm run inspect -- <folder> [--schema <file>] [--json <file>]   # the indexer on any folder, read-only
npm run build:cli             # packages/cli/dist/plancia.mjs, plugin/bin/plancia.mjs and plugin/THIRD-PARTY-NOTICES.md: after every change to core or to the CLI, commit the plugin's copies
                              # a release bumps packages/cli/package.json and plugin/.claude-plugin/plugin.json together: the plugin updates only when its version changes
npm run admin -w @plancia/web -- <command>   # link, create-user, grant-access, create-token (for POST /api/index, used by `plancia publish`), revoke-token, create-personal-token (for GET /api/overview, used by `plancia overview` and `today`), revoke-personal-token, list, usage
```

Local preview, no network and no sign-in: `npm run inspect -- examples/demo --json /tmp/index.json`, then `cd apps/web && PLANCIA_PREVIEW=/tmp/index.json npx next dev -H 127.0.0.1` and open `/w/preview`. Several files separated by commas become several projects.

## Conventions

- **Imports** are relative with the `.ts` extension inside the packages; `core` is consumed as TypeScript source, with no build. Client components import from `@plancia/core/conventions`, never from `@plancia/core` (it brings in `node:path`).
- **Tests** with vitest next to every new rule of `core`. A new format or relation also goes into `examples/demo/`.
- **Web app:** data only through `dataSource()` (`lib/data.ts`); pure calculations in `lib/*.ts`, with tests; addresses in `lib/paths.ts`. What a status means comes from the item (`kind`), not from its name: use `isClosed(item)`, `category(item)`.
- **Design:** technical and minimal, light theme only. Small radii, cool neutrals, black accent, **no purple**. Statuses in four colours everywhere: green done, yellow in progress and open, red blocked, grey to do. Labels in small uppercase Geist Mono; square badges, no pills. Lists with truncated content use `grid grid-cols-1`, never `grid` alone.
- **Texts on screen** in English and Italian: every string goes in `apps/web/lib/i18n/en.ts` and `it.ts`, read with `getText()` on the server and `useText()` in client components; dates with the `locale` they return. The CLI's texts are in `packages/cli/src/text.ts`.
- **Interface** on shadcn/ui (Base UI, Tailwind 4, lucide icons). Components are in `apps/web/components/ui/`; add one with `npx shadcn@latest add <name>` from `apps/web`. To render a link as a button use `buttonVariants()`, not `asChild`.
- **Database:** every table needs its `grant` in the migration (new Supabase projects give none); `security definer` functions go in the `internal` schema. No write policy for users: only the server writes. After a migration, `supabase db advisors --linked` must report nothing about tables, policies or functions.
- **A real repo** is tried without writing into it: `npm run inspect -- <folder> --schema <file>`. The trial schema of a real project is never committed here.

## How a change gets in

- **Everything goes by pull request**, documents too: a merge to `main` deploys the web app and the site. From its own branch, small, with how it was tried.
- Before opening it: `scripts/check.sh` passes and the `verify` skill has been followed. The maintainer, or the session that coordinates, runs `scripts/review.sh <PR>`: a Claude that did not write the change reads it with the rules of [REVIEW.md](REVIEW.md), and leaves a comment and the status "review" on the commit. An Important finding is fixed or answered in the pull request; after a push the review runs again.
- **A merge asks the maintainer, one pull request at a time**: `gh pr merge <number> --squash --match-head-commit <commit>`. The guard (`.claude/hooks/`, rules in `guard.json`) refuses it unless the status "review" of that commit and every check on GitHub are green, then shows a question with the number; in the cloud it is denied. It also stops pushes to `main` and commands that cannot be undone, and asks before anything that touches production or npm. The same guard ships in `template/`, where merging is denied until `guard.json` says `"merge": "ask"`: change both copies together, `check.sh` compares them. `scripts/review.sh` ships there too: the two copies differ only in the three lines that say what to review.

## How the work is tracked

The roadmap, the decisions and the log are the maintainer's and are not public: they live in `private/`, a git repo of its own that this one ignores, with its own `.plancia/schema.yaml`. Nothing in this repo cites them: no decision or step ID in code, comments, documents or commit messages.

- **For the maintainer**, in `private/`: steps in `roadmap/phase-N.md` as `- ⬜ 1.6 Title` (⬜ to do, 🟡 in progress, ✅ done, ⛔ blocked), done ones in `roadmap/archive/done.md` under the title of their phase; the index `roadmap.md` (its rows are a rollup, rewritten by the hook) with "Needs you" (`B1`, `B2`…); decisions in `decisions.md` with the next free ID; the log in `log/YYYY-MM-DD.md`. `npm run plancia -- today --root private` and `check --root private`. Commit and push that repo with the work it records.
- After a step is closed: it moves to the archive, the "Status" section of its phase is rewritten (not lengthened). The story goes in the log; the public commit says what changed and why, without IDs.
- **For a contributor**: say in the pull request what the change does and why; the maintainer records it.
- Decisions and the state of the project live in a repo, not in Claude's memory.
