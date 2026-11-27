# Plancia

An operating system for working together with an AI agent. The project's git repo is the memory; Claude Code works on it; a web app shows everything to people. "Plancia" is a provisional name.

The idea: a repo of Markdown organised in levels (a map, small indexes, detail opened by ID, history out of the way), with IDs and strict line formats, is something an agent can work in for months without rereading it every time, and something a program can read. Plancia is that program, three times over:

- **the indexer** (a GitHub Action) reads the repo at every push and sends an index to the web app;
- **the web app** shows today's deadlines, blockers and decisions, the roadmap, the registries of people and companies, every document with what it cites and who cites it, and the overview of all your projects;
- **the `plancia` command** gives the agent the same answers on the local files, and a hook tells it what an edit touches elsewhere.

What is specific to a project (its types, formats, IDs, views) lives in one file of its repo, `.plancia/schema.yaml`. The repo stays the source of truth: the database is an index that can be rebuilt from scratch.

Does the structure save tokens? [bench/](bench/README.md) measures it on the same invented company in three layouts: over a working session, the levelled layout reads 65% less and costs 48% less than a repo grown without a method, with the same accuracy.

## Try it

```bash
npm install
npm test
npm run inspect -- examples/demo           # what the indexer finds in the example workspace
npm run plancia -- today --root examples/demo
npm run plancia -- radius D2 --root examples/demo
```

The web app without network or sign-in:

```bash
npm run inspect -- examples/demo --json /tmp/index.json
cd apps/web && PLANCIA_PREVIEW=/tmp/index.json npx next dev    # then open /w/preview
```

## Where things are

- [docs/architecture.md](docs/architecture.md): the schema, the index, the database, the Action, the CLI, how to link a repo.
- [docs/roadmap.md](docs/roadmap.md): where the work stands. [docs/decisions.md](docs/decisions.md): what was decided.
- [CLAUDE.md](CLAUDE.md): instructions for the agent that works on this repo.

Not released yet: there is no licence file and no tagged version (see phase 2 of the roadmap).
