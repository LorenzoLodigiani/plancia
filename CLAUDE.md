# Plancia

Instructions for Claude Code on this repo. How things work in detail: [docs/architecture.md](docs/architecture.md). Where the work stands: [docs/roadmap.md](docs/roadmap.md). What was decided: [docs/decisions.md](docs/decisions.md).

Everything written in the repo (code, messages, documents) is in English; talk to people in the language they write in. What only the maintainer needs (their language, how their instance runs) is in `CLAUDE.local.md`, ignored by git.

## What it is

An operating system for working together with an AI agent. A project's git repo is the memory, Claude Code works on it, and a web app shows everything to people, read-only: every write goes through the agents (D2). Three parts read the same repo with the same code: the web app (which indexes every push through its GitHub App), the `plancia` command (to the agent) and the hooks of the plugin.

## Rules that do not change

1. **The linked repo is the truth, the database is only an index** that can be rebuilt from scratch at any time (D1).
2. **Agnostic.** Nothing of a real project in code, tests, examples or defaults. What is specific to a project lives in its `.plancia/schema.yaml`. Fixtures are invented and live in [examples/demo/](examples/demo/) (D3).
3. **One implementation.** Reading the formats, indexing and editing live only in `packages/core`. Web app and CLI import it; never a second version of a rule. `core` does not read the disk: it goes through a `Source` (D4).
4. **The web app reads only** (D2): documents and fields alike; every write goes through the agents in the repo.
5. **Light for the agent:** compact answers, mechanical work in scripts.
6. **A linked repo stays as it is:** only its schema and workflow are ours. Any other write there is declared and approved first (D11).

## Layout

```
packages/core/      reads schema and formats, builds the index
packages/cli/       the `plancia` command for the agent (bundled in one file for the plugin)
apps/web/           Next.js 16: sign-in, the screens, the GitHub App that indexes every push, the admin script
plugin/             the Claude Code plugin (D26): skills, agents, hooks; `bin/plancia.mjs` is the CLI's bundle, committed
template/           the repo a new project starts from, in English
site/               the public site (Astro and Starlight): the landing as it is in public/, setup.md, llms.txt, /docs from guide/, /changelog from the history
guide/              the user documentation, Markdown readable on GitHub, rendered at /docs (D29)
supabase/           config.toml and migrations/, the only source of the database schema
examples/demo/      invented workspace: fixture of the tests and example of configuration
bench/              the benchmark behind every claim about tokens
docs/               roadmap, decisions, architecture
private/            ignored by git (D31): the maintainer's own repo of notes (the daily log, operations); for anyone else an empty local folder
```

## Commands

```bash
npm test                      # every package (the database runs on PGlite, no Docker)
npm run typecheck
npm run plancia -- today      # this repo as Plancia reads it; also show <ID>, radius <ID>, find, check, map
npm run inspect -- <folder> [--schema <file>] [--json <file>]   # the indexer on any folder, read-only
npm run build:cli             # packages/cli/dist/plancia.mjs, plugin/bin/plancia.mjs and plugin/THIRD-PARTY-NOTICES.md: after every change to core or to the CLI, commit the plugin's copies
                              # a release bumps packages/cli/package.json and plugin/.claude-plugin/plugin.json together: the plugin updates only when its version changes
npm run admin -w @plancia/web -- <command>   # link, create-user, grant-access, create-token (for POST /api/index; `plancia publish` is 1.13), revoke-token, list, usage
```

Local preview, no network and no sign-in: `npm run inspect -- examples/demo --json /tmp/index.json`, then `cd apps/web && PLANCIA_PREVIEW=/tmp/index.json npx next dev -H 127.0.0.1` and open `/w/preview`. Several files separated by commas become several projects.

## Conventions

- **Imports** are relative with the `.ts` extension inside the packages; `core` is consumed as TypeScript source, with no build. Client components import from `@plancia/core/conventions`, never from `@plancia/core` (it brings in `node:path`).
- **Tests** with vitest next to every new rule of `core`. A new format or relation also goes into `examples/demo/`.
- **Web app:** data only through `dataSource()` (`lib/data.ts`); pure calculations in `lib/*.ts`, with tests; addresses in `lib/paths.ts`. What a status means comes from the item (`kind`), not from its name: use `isClosed(item)`, `category(item)`.
- **Design:** technical and minimal, light theme only. Small radii, cool neutrals, black accent, **no purple**. Statuses in four colours everywhere: green done, yellow in progress and open, red blocked, grey to do. Labels in small uppercase Geist Mono; square badges, no pills. Lists with truncated content use `grid grid-cols-1`, never `grid` alone.
- **Texts on screen** in English and Italian (D22): every string goes in `apps/web/lib/i18n/en.ts` and `it.ts`, read with `getText()` on the server and `useText()` in client components; dates with the `locale` they return. The CLI's texts are in `packages/cli/src/text.ts`.
- **Interface** on shadcn/ui (Base UI, Tailwind 4, lucide icons). Components are in `apps/web/components/ui/`; add one with `npx shadcn@latest add <name>` from `apps/web`. To render a link as a button use `buttonVariants()`, not `asChild`.
- **Database:** every table needs its `grant` in the migration (new Supabase projects give none); `security definer` functions go in the `internal` schema. No write policy for users: only the server writes. After a migration, `supabase db advisors --linked` must report nothing about tables, policies or functions.
- **A real repo** is tried without writing into it: `npm run inspect -- <folder> --schema <file>`. The trial schema of a real project is never committed here.

## How the work is tracked

This repo follows its own method and is indexed by Plancia like any other project ([.plancia/schema.yaml](.plancia/schema.yaml)).

- **Steps** have an ID (`phase.number`) and live in `docs/roadmap/phase-N.md` as `- ⬜ 1.6 Title` (⬜ to do, 🟡 in progress, ✅ done, ⛔ blocked; optional ` — owner: Name · due: YYYY-MM-DD`). A done step moves to [docs/roadmap/archive/done.md](docs/roadmap/archive/done.md), under the title of its phase.
- After a step is closed: move it to the archive, rewrite (do not lengthen) the "Status" section of its phase; the phase's row in [docs/roadmap.md](docs/roadmap.md) is a rollup, rewritten by the hook (`plancia rollup --write` by hand). The story goes in the log and in the commit.
- **Decisions** go in [docs/decisions.md](docs/decisions.md) with the next free ID; what waits for the maintainer goes in "Needs you" of the roadmap index (`B1`, `B2`…), one line each, and moves to "Answered" when it is done; an ID that is gone on purpose is struck through where it is still cited (`~~B2~~`).
- **Log:** `/log` writes `private/log/YYYY-MM-DD.md` (D31): the maintainer's, in their private repo; for a contributor it stays on their machine, and the commit message carries the story. `/today` opens the day from `npm run plancia -- today`. Before a commit, `npm run plancia -- check` must report no problems.
- Decisions and the state of the project live in the repo, not in Claude's memory.
