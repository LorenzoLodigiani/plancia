# Plancia

**One shared memory for every agent on your team.**

Plancia indexes the Markdown in your repo, in the structure you already use. Every agent and every teammate reads the same state: your agent asks the index instead of rereading files, a hook tells it what an edit touches elsewhere, and a web app shows the same index to the people who never open a terminal.

[Site](https://plancia.xyz) · [Docs](https://plancia.xyz/docs/) · [Set it up](site/public/setup.md) · [Changelog](https://plancia.xyz/changelog/) · [Benchmark](bench/README.md) · Apache 2.0

## Why

Each person works with their own agent, in their own session, on their own files. A decision changes in one of them and the others keep working on the old version, until someone notices in a meeting.

Plancia keeps one index of what the repo says: tasks, decisions, roadmap steps, people, sources, with their status, owner, due date and everything that cites them. Every session starts from the same state, and when a decision changes, the index says which tasks and documents cite it and need a look.

## Set it up

Paste this into Claude Code, Codex or Cursor, inside your repo:

```text
Set up Plancia on this repo. Follow the guide at https://plancia.xyz/setup.md. Don't move, rename or rewrite any of my files.
```

The agent reads your files, finds what repeats, writes `.plancia/schema.yaml` (the only new file), checks it until the counts match your repo, and asks before touching anything else. The guide it follows is [site/public/setup.md](site/public/setup.md).

By hand:

```bash
# Claude Code: the plugin, with the command, the hooks and the /today and /log routines
/plugin marketplace add LorenzoLodigiani/plancia
/plugin install plancia@plancia

# Any agent, or you: the command alone (Node 20 or later), in your repo
npx plancia-cli init            # proposes .plancia/schema.yaml from what repeats in the repo; --write writes it
npx plancia-cli check
npx plancia-cli today
```

## How it works

**Your structure, described once.** One file says where each kind of item lives and how to read it. Nothing in the repo moves.

```yaml
# .plancia/schema.yaml
project: Aurora Bike
types:
  task:
    source: work/todo.md
    format: lines          # one item per line, read with a pattern
    pattern: '^- \[(?<status>.)\] (?<id>T\d+) (?<title>.+)$'
    statuses: { " ": to do, "~": in progress, "!": blocked, "x": done }
  decision:
    source: work/decisions.md
    format: table          # one item per row
    id: 'D\d+'
  person:
    source: people/*.md
    format: file-per-record   # fields from the front matter
status_words:
  done: [shipped]          # your words for a status
```

Lines with a repeatable shape, tables and files with front matter become items. Everything else is indexed as documents, with their links and the IDs they cite.

**One index, three readers**, all built on the same code ([packages/core](packages/core)):

- **`plancia`**, the command for agents: compact answers with file and line.

  | Command | What it answers |
  |---|---|
  | `today` | What is due, blocked, to decide and in progress |
  | `show <ID>` | One item, its fields, its history and who cites it |
  | `radius <ID>` | Everything that cites it: what to review if it changes |
  | `find <type>` | One type as a table, with filters |
  | `check` | Broken links, IDs cited but never defined, items out of format; exit 1 when there are problems |
  | `changelog` | Tasks closed and decisions taken, by date, from the git history |

  All of them in the [CLI's README](packages/cli/README.md).
- **The Claude Code plugin** ([plugin/](plugin/)): after every edit a hook lists what cites the item that changed; before a push the check stops a broken link or an orphan ID; at the end of real work it asks for the log. Skills for the day (`/today`, `/log`, `/close`) and for sources: a document read once, its facts written down with their page, every quote checked word for word.
- **The web app** ([apps/web](apps/web)): what is due, the roadmap, the kanban, every decision with what it touches and how it changed, the documents and the graph. Its GitHub App indexes every push, with nothing added to your repo.

**The rules it keeps:**

- **The repo is the truth.** The database is only an index: drop it and the next push rebuilds it.
- **Nothing moves.** Plancia adds one schema file; any other write waits for your yes.
- **History is derived.** Old versions stay in the repo; Plancia shows how each decision changed and why, and nobody writes a changelog.
- **Measured.** Every claim about tokens rests on a benchmark you can rerun.

## Does it save tokens?

[bench/](bench/README.md) runs the same working session (10 requests: a morning brief, questions, closing a task, recording a decision) on one invented company in three layouts, with Claude Sonnet, 3 sessions each, medians:

| Layout | Read from the repo | Cost | Right |
|---|---|---|---|
| Grown without a method | 15.3k tokens | $2.33 | 30/30 |
| Flat, with IDs | 7.0k tokens | $1.52 | 30/30 |
| Plancia's method | 5.4k tokens | $1.22 | 30/30 |

Against the repo grown without a method: **65% less read, 48% less cost**, the same accuracy. The saving comes from the layout the method keeps; the limits are stated in the benchmark's README, and you can rerun it.

## The web app is self-hosted

There is no Plancia instance run by us. The agent side (the command and the plugin) needs no server and no account. The web app runs on your own Vercel and Supabase, and creates its GitHub App from its setup page in a few clicks: [Self-hosting the web app](guide/self-hosting.md) goes through it step by step, and [docs/architecture.md](docs/architecture.md) describes every part.

## In this repo

```text
packages/core/      reads the schema and the formats, builds the index
packages/cli/       the plancia command, bundled in one file for npm and the plugin
apps/web/           the web app (Next.js, Supabase) and its GitHub App
plugin/             the Claude Code plugin: skills, agents, hooks
template/           a repo to start a new project from
examples/demo/      an invented workspace: the tests' fixture and an example of configuration
bench/              the benchmark behind every claim about tokens
site/               the site (Astro): the landing, setup.md and llms.txt, the docs and the changelog
guide/              the user documentation, rendered at plancia.xyz/docs
docs/               roadmap, decisions, architecture
```

```bash
npm install
npm test                                     # every package; the database runs on PGlite, no Docker
npm run plancia -- today --root examples/demo
npm run plancia -- radius D2 --root examples/demo

# the web app on the example, without network, sign-in or keys
cp -R examples/demo /tmp/plancia-demo           # a copy outside this repo, so it shows none of Plancia's commits
npm run inspect -- /tmp/plancia-demo --json /tmp/index.json
cd apps/web && PLANCIA_PREVIEW=/tmp/index.json npx next dev    # then open /w/preview
```

Plancia is built with its own method: its [roadmap](docs/roadmap.md) and [decisions](docs/decisions.md) are indexed by Plancia like any other project, and [CLAUDE.md](CLAUDE.md) is what the agent working on it reads first.

## Licence

[Apache 2.0](LICENSE). See [NOTICE](NOTICE). The name Plancia and its logo are not covered by the licence: a fork uses a name and a logo of its own.

*Plancia* is Italian for a ship's bridge: the place you steer from.
