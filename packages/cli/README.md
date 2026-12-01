# plancia-cli

The `plancia` command: the Markdown a project already keeps (tasks, decisions, roadmap steps, people, logs) indexed as [Plancia](https://plancia.xyz) reads it, and answered in compact tables, so a coding agent asks the index instead of rereading files. It works on the local files, uncommitted changes included, with no network and no account; only `publish` talks to a Plancia web app.

```bash
npx plancia-cli today          # what is due, blocked, to decide and in progress
npx plancia-cli show D3        # one item: its fields, its history and who cites it
npx plancia-cli check          # problems in the schema and in the repo; exit 1 when there are any
```

Or install it once: `npm install -g plancia-cli`, then `plancia <command>`. It needs Node 20 or later.

## The schema

Plancia reads a repo through one file, `.plancia/schema.yaml`: where each kind of item lives and in which format (lines, tables, one file per record). Nothing in the repo moves. `npx plancia-cli init` proposes one for the files already there, and `--write` saves it; your agent can refine it following the [setup guide](https://plancia.xyz/setup.md).

```yaml
project: My project
types:
  task:
    source: notes/todo.md
    format: lines
    pattern: '^- \[(?<status>.)\] (?<id>T\d+) (?<title>.+)$'
    statuses: { " ": to do, "x": done }
  decision:
    source: docs/decisions.md
    format: table
    id: 'D\d+'
```

## Commands

| Command | What it answers |
|---|---|
| `hooks <codex \| cursor> [--write]` | The plugin's hooks for Codex (`.codex/hooks.json`) or Cursor (`.cursor/hooks.json`), merged into an existing file |
| `init [--write] [--force] [--json]` | A first `.plancia/schema.yaml` for the files already in the repo, with what the index finds with it; `--write` saves it (the only file it writes) |
| `today [--owner <text>] [--days 14]` | What is due, blocked, to decide and in progress; what others changed since yesterday; notes left in `.plancia/inbox/`; mirrors not refreshed for two weeks |
| `show <ID \| path>` | An item or a document, with its history and who cites it |
| `radius <ID \| path>` | Everything that cites it, with file and line |
| `find [<type>] [--where "field~text"] [--fields a,b] [--open]` | One type as a table |
| `check [--file <path>] [--all]` | What to fix in the repo; exit 1 when there are problems |
| `map` | The repo with the cost in tokens of every part |
| `impact <path>` | What an edit to the file touches elsewhere |
| `archive [--write] [--json]` | Done items to move to their type's archive |
| `ids [<type>] [--prefix <text>] [--write]` | The items without an ID and the ID each would get; `--write` adds them |
| `rollup [--write]` | The rollups of the repo (where each file of a type stands), rewritten from the items |
| `log [--since HH:MM] [--write]` | The skeleton of today's log entry, from git |
| `close <ID> [--note <text>]` | Closes an item; in a parallel worktree, in `.plancia/closing/<branch>.md` |
| `closing [--write] [--json]` | Items closed in parallel worktrees; `--write` applies them on the main checkout |
| `changelog [--since YYYY-MM-DD] [--json \| --md]` | Tasks closed and decisions taken, by date, from the git history |
| `mirror [<tool> [--write] [--scope <text>]] < records.json` | The issues or pages your agent read from a tool's MCP server (Linear, Notion) as read-only Markdown in `.plancia/mirror/<tool>/`; without a tool, the mirrors and when each was refreshed |
| `read` | The index as JSON, for other tools |
| `publish [--ref <rev>] [--url <address>] [--dry-run]` | Experimental. For a repo not on GitHub: the index of the commit on the remote sent to a Plancia web app, by hand or from any CI (address in `PLANCIA_URL`, token in `PLANCIA_TOKEN`) |
| `--version` | The version of the command |

Every command takes `--root <folder>` (default: the git repo you are in) and `--schema <file>`. Answers are in English or Italian: `PLANCIA_LANG=en|it`, otherwise the language of the system.

With Claude Code, the [plugin](https://github.com/LorenzoLodigiani/plancia/tree/main/plugin) ships this command with the hooks that keep the repo in step after every edit.

## In this repo

`npm run build:cli` bundles `src/` and `@plancia/core` into one file, `dist/plancia.mjs`, with no dependencies: the copy published on npm and shipped by the plugin (`plugin/bin/`). `npm pack` builds it first.

Apache 2.0. The bundle includes third-party packages under the MIT and ISC licences: their notices are in `dist/THIRD-PARTY-NOTICES.md`, published with the package, and generated at every build.
