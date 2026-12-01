# Contributing to Plancia

Thanks for looking. Issues, ideas and pull requests are all welcome; for anything larger than a fix, open an issue first so we can agree on the shape before you write the code.

## Run it

Node 22 or later to develop (the published command runs on Node 20 or later).

```bash
npm install
npm test               # every package; the database tests run on PGlite, no Docker
npm run typecheck
npm run plancia -- today --root examples/demo     # the command on the invented example
```

The web app without network or sign-in:

```bash
cp -R examples/demo /tmp/plancia-demo           # outside this repo: none of Plancia's commits in its history
npm run inspect -- /tmp/plancia-demo --json /tmp/index.json
cd apps/web && PLANCIA_PREVIEW=/tmp/index.json npx next dev -H 127.0.0.1    # then open /w/preview
```

To see what the indexer makes of a real repo without writing into it: `npm run inspect -- <folder> --schema <file>`.

## The rules that shape a change

- **The repo is the truth, the database is only an index.** Anything the web app knows must be rebuildable from the repo.
- **Agnostic.** Nothing of a real project in code, tests, examples or defaults. What is specific to a project lives in its `.plancia/schema.yaml`. Fixtures are invented and live in `examples/demo/`.
- **One implementation.** Reading the formats, indexing and editing live only in `packages/core`; the CLI, the hooks and the web app import it. `core` does not read the disk: it goes through a `Source`.
- **Documents are read-only** from the interface; only structured fields are edited.
- **Light for the agent.** Answers of the command are compact; mechanical work goes in scripts, not in prompts.

[docs/architecture.md](docs/architecture.md) explains how the parts fit; [docs/decisions.md](docs/decisions.md) says why they are the way they are.

## A pull request

- **Tests** with vitest next to every new rule of `core`. A new format or relation also goes into `examples/demo/`.
- **The plugin's bundle.** After a change to `core` or the CLI, run `npm run build:cli` and commit `plugin/bin/plancia.mjs`; CI fails if it is not the one the source builds.
- **Text on screen** is in English and Italian: every string goes in `apps/web/lib/i18n/en.ts` and `it.ts`; the CLI's texts are in `packages/cli/src/text.ts`.
- **Design** of the web app: technical and minimal, light theme, cool neutrals, black accent, no purple; statuses in four colours (green done, yellow in progress, red blocked, grey to do).
- **Database**: migrations in `supabase/migrations/`, every table with its `grant`, no write policy for users.
- `npm run plancia -- check` must report no problems: Plancia reads its own repo, so a broken link or a duplicated ID in the documents fails CI.
- Everything written in the repo (code, comments, commit messages, documents) is in English. Commit messages say what changed and why, with the roadmap step or decision they belong to when there is one, e.g. `History of an item (4.7, D23): ...`.

## How the work is tracked

This repo follows its own method. Steps have an ID and live in [docs/roadmap/](docs/roadmap/); decisions have an ID in [docs/decisions.md](docs/decisions.md). If your change closes a step or takes a decision, say so in the pull request and the maintainer will record it.

## Licence

Plancia is under the [Apache License 2.0](LICENSE). By sending a contribution you agree that it is licensed under the same terms, as section 5 of the licence says.

Please follow the [code of conduct](CODE_OF_CONDUCT.md).
