# {{PROJECT_NAME}}

> This README describes the template. `/setup` rewrites it as the project's own README.

A starting repo for a project run together with an AI agent: the work, the product roadmap, the decisions, the people and the sources live here as Markdown, and the agent keeps them true. [Plancia](https://github.com/LorenzoLodigiani/plancia) indexes them, so the agent reads less and every person sees the same state.

It is the layout Plancia was designed around, for a project that starts from nothing. A repo that already has its own structure does not need it: Plancia adapts to that one instead.

## What is here

| Folder or file | What |
|---|---|
| `CLAUDE.md` | What the agent reads at every session: where things go, the formats, the rules. Short on purpose |
| `work/` | The panel (`README.md`), the to-do with IDs and its archive, the decisions, the people; optionally customers, team, strategy, market and sales |
| `product/` | The roadmap: an index, one file per phase, the archive of done steps |
| `sources/` | One card per external document, with the facts and their page |
| `docs/` | The context the project started from |
| `log/` | One file per day, written by the agent, read by `/today` the next morning |
| `.plancia/schema.yaml` | How Plancia reads all of the above |
| `scripts/check.sh`, `scripts/review.sh`, `REVIEW.md` | What a pull request goes through: the checks, on GitHub too, and the review by a Claude that did not write it, run on your computer with your sign-in |
| `.claude/hooks/` | The guard: no merge, no code pushed to `main`, no command that cannot be undone. Its rules are in `guard.json`; with `"merge": "ask"` there, a session may merge a pull request with a green review, after your click |
| `.claude/settings.json` | Turns on the Plancia plugin for Claude Code, and keeps the agent away from secrets. The plugin updates itself when Plancia releases a new version (`autoUpdate`, read from Plancia's repo): set it to `false` to stay on the version you installed |

## First steps

1. Copy the template into a new folder, make it a repo and open it in Claude Code. Node 20 or newer must be installed.

   ```bash
   npx degit LorenzoLodigiani/plancia/template my-project
   cd my-project && git init && claude
   ```

2. Accept the Plancia plugin when Claude Code proposes it.
3. Run `/setup`: the agent asks about the project and fills every `{{…}}` placeholder. It also asks about the two optional parts below.
4. From then on: `/today` to start the day, `/close` to end it.

In Claude Code, `/setup` in an empty repo with the plugin installed proposes to copy this template there itself: the first step is then not needed.

## Optional parts

`/setup` asks about each, and keeps or removes it; `CLAUDE.md` and `.plancia/schema.yaml` mark them with `optional:` comments until then.

- **Business registries.** Customers in negotiation (`work/customers.md`), the team (`work/team.md`), strategy, market and sales. For a project that sells something: without them the business is the to-do, the decisions and the people.
- **Two folders.** A second folder of the same repo on a `product` branch (a git worktree), opened in its own window with its own agent session: one session works on `work/`, the other on `product/` and the code, at the same time, without touching each other's files. Worth it when the product has code and the two move in parallel; with one session at a time a single folder is simpler. `/worktree` adds it later too.

The layout is a starting point, not a rule: rename folders or formats as you like and update `.plancia/schema.yaml` with them (`/setup` can do it). Plancia follows the schema, never a fixed layout.
