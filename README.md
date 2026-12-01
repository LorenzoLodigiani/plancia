# Plancia

**One shared memory for every agent on your team.**

Your plans, tasks and decisions are already Markdown in your repo. Plancia reads them as they are and keeps every agent and every teammate on the same, current picture: when someone changes a decision, the other agents know; the repo stays in order as it grows; and the whole team sees where things stand while the agents do the work.

[Site](https://plancia.xyz) · [Docs](https://plancia.xyz/docs/) · [Set it up](site/public/setup.md) · [Changelog](https://plancia.xyz/changelog/) · [Benchmark](bench/README.md) · Apache 2.0

## Why

Each person works with their own agent, in their own session, on their own files. A decision changes in one of them and the others keep working on the old version, until someone notices in a meeting.

## What it gives you

- **Everyone works on the latest version.** When a teammate changes a decision, your agent is told as soon as it touches something that rests on it, and every session starts with what changed since yesterday. Before you change anything, Plancia lists every task and document that depends on it.
- **The repo stays in order as it grows.** Every item gets an ID and one home. Done items move to an archive, and a push with a broken link or an ID that leads nowhere is stopped. An orderly repo is also cheaper: in [the benchmark](#what-the-method-saves), agents answer the same questions for 64% less than on a repo grown without a method.
- **The full picture, for the whole team.** A read-only web app shows what is due, who has what, the roadmap, and every decision with how it changed and what depends on it. Your agents do the work; everyone sees where it stands, including the people who never open a terminal.
- **Plain code where AI is not needed.** These days everything gets handed to an AI, even what a script does better. Plancia keeps your agent for what takes judgment, like writing a decision or choosing what to update after a change, and does the rest in plain code: what cites what, the check before a push, the archive, the changelog, what others changed. The same answer every time, in a fraction of a second, with no tokens spent ([why](#ai-where-it-takes-judgment-plain-code-everywhere-else)).
- **Nothing to migrate.** Plancia reads your files in the structure you already use and adds one file. Everything stays plain Markdown in your repo: if you stop using Plancia, you lose nothing.

## Who it is for

Teams whose work lives in a git repo: plans, tasks, decisions or notes as Markdown, worked on by more than one person or agent. A software project or the rest of a business: the examples are a bike workshop on purpose.

**Not for you yet** if your work lives only in Notion, Linear or a spreadsheet, or nobody on the team uses git.

## Set it up

Two ways in, depending on where you start:

- **Your repo, your structure.** Plancia adapts to the layout and the formats you already use: it reads them as they are and adds one file that describes them. Nothing moves.
- **Starting from zero**, with no structure of your own: use the one Plancia was designed around, [template/](template/). A map for the agent, a to-do with IDs, decisions, people, a roadmap in phases with its archive, sources and a daily log, already described for Plancia. `/setup` fills it with your project and asks about two optional parts: registries for the business (customers, team, strategy, market, sales), and two folders, so one agent session works on the business and another on the product at the same time without conflicts.

### On your repo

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
npx plancia-cli init            # proposes .plancia/schema.yaml from what repeats in the repo, writes nothing
npx plancia-cli init --write    # writes it, the only file Plancia adds
npx plancia-cli check
npx plancia-cli today
```

### From zero, with the template

In Claude Code, with the plugin installed, run `/setup` in an empty repo: it proposes the template, copies it there and interviews you to fill it. Or copy it by hand:

```bash
npx degit LorenzoLodigiani/plancia/template my-project
cd my-project && git init && claude    # then /setup
```

The template is a starting point, not a rule: rename folders or formats as you like and update the schema with them.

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
- **The Claude Code plugin** ([plugin/](plugin/)), and the same hooks for Codex and Cursor (`plancia hooks codex|cursor --write`): after every edit a hook lists what cites the item that changed; before a push the check stops a broken link or an orphan ID; at the end of real work it asks for the log. Skills for the day (`/today`, `/log`, `/close`) and for sources: a document read once, its facts written down with their page, every quote checked word for word.
- **The web app** ([apps/web](apps/web)): what is due, the roadmap, the kanban, every decision with what it touches and how it changed, the documents and the graph. Its GitHub App indexes every push, with nothing added to your repo.

**The rules it keeps:**

- **The repo is the truth.** The database is only an index: drop it and the next push rebuilds it.
- **Nothing moves.** Plancia adds one schema file; any other write waits for your yes.
- **History is derived.** Old versions stay in the repo; Plancia shows how each decision changed and why, and nobody writes a changelog.
- **Plain code first.** What a script can do is a script: the agent is kept for judgment.
- **Measured.** Every number about tokens rests on a benchmark whose runs are in the repo, and you can rerun it.

## AI where it takes judgment, plain code everywhere else

These days almost everything is handed to an AI agent, even what a script does better. Plancia draws a line. The agent does the work that needs judgment: writing a decision, reading a report and picking the facts that matter, deciding whether a document that cites a changed decision needs a new sentence. Everything mechanical is plain code in [packages/core](packages/core), run by the `plancia` command and the hooks:

| Plain code | Instead of |
|---|---|
| `radius`: everything that cites an item, with file and line | the agent searching the repo for the ID |
| The check before a push: broken links, IDs that lead nowhere, an ID taken twice | someone noticing in a meeting |
| The archive: done items moved under the title of their phase | the agent cutting and pasting lines |
| `ids`: the next free ID, written the way the other lines write it | the agent guessing a number |
| Rollups: the rows that say where each phase stands | the agent rewriting a table after every change |
| `log`: the skeleton of the day's entry, from git | the agent rebuilding the session from memory |
| `source check`: every quote found word for word in the original | trusting the agent's copy |
| The changelog, from the roadmap and the decisions | someone writing it |

Why it matters:

- **The same answer every time.** Code does not drift between sessions, models or agents, and every rule has its tests.
- **No tokens.** A rule that runs in a fraction of a second costs nothing; the agent reads only its short answer.
- **Nothing made up.** A count, an ID or a quote checked by code is right, or reported as wrong. It is never plausible and false.
- **The agent keeps its context** for the work only it can do.

## What the team sees

The web app on the invented workspace of [examples/demo](examples/demo), run locally with no keys (the commands are [below](#in-this-repo)). These are the real screens, not mock-ups.

| | |
|---|---|
| ![The overview: status by type, what is due in the next two weeks, who has what](site/public/screens/today.png) | ![A decision: its history, what cites it and its fields](site/public/screens/decision.png) |
| **Today**: status by type, what is due, who has what | **A decision**: how it changed, and what to reread if it changes again |

![The graph of documents, items and the IDs they cite](site/public/screens/graph.png)

## What the method saves

An ID on every item and one home for every fact: with that layout an agent opens the line it needs instead of rereading whole files. [bench/](bench/README.md) measures it on one invented company written three ways with the same facts, 84 questions, Claude Sonnet:

| Layout | Read per question | Cost per question | Right |
|---|---|---|---|
| Grown without a method: no IDs, free-form lines | 10.0k tokens | $0.099 | 77/77 |
| Tidy: IDs, strict formats, a file list | 2.0k tokens | $0.041 | 84/84 |
| Plancia's method: a map, small indexes, detail by ID | 1.3k tokens | $0.036 | 84/84 |

Every layout answered every question right, so what changes is the cost: **64% less per question** than a repo grown without a method, and 13% less than a tidy one. Plancia proposes IDs where they are missing (never without your yes) and checks the layout on every push, so it holds as the repo grows. The details, the limits and every run are in [bench/README.md](bench/README.md).

## The web app is self-hosted

There is no Plancia instance run by us: the web app runs on your own Supabase and Vercel accounts, or on your own server with the Docker image. One person sets it up once; its GitHub App indexes every push with nothing added to your repo, and its database is only an index, rebuilt from the repos at any time. [Self-hosting the web app](guide/self-hosting.md) goes through it step by step, and [docs/architecture.md](docs/architecture.md) describes every part. The agent side, the command and the plugin, needs no server and no account.

## In this repo

```text
packages/core/      reads the schema and the formats, builds the index
packages/cli/       the plancia command, bundled in one file for npm and the plugin
apps/web/           the web app (Next.js, Supabase) and its GitHub App
plugin/             the Claude Code plugin: skills, agents, hooks
template/           the layout Plancia was designed around, to start a new project from
examples/demo/      an invented workspace: the tests' fixture and an example of configuration
bench/              the benchmark behind every claim about tokens
site/               the site (Astro): the landing, setup.md and llms.txt, the docs and the changelog
guide/              the user documentation, rendered at plancia.xyz/docs
docs/               architecture
```

```bash
npm install
npm test                                     # every package; the database runs on PGlite, no Docker
npm run plancia -- today --root examples/demo
npm run plancia -- radius D2 --root examples/demo

# the web app on the example, without network, sign-in or keys
cp -R examples/demo /tmp/plancia-demo           # a copy outside this repo, so it shows none of Plancia's commits
npm run inspect -- /tmp/plancia-demo --json /tmp/index.json
cd apps/web && PLANCIA_PREVIEW=/tmp/index.json npx next dev -H 127.0.0.1    # then open /w/preview
```

Plancia is built with its own method: its roadmap, decisions and log are a repo of the maintainer's, indexed by Plancia like any other project, and [CLAUDE.md](CLAUDE.md) is what the agent working on it reads first.

## Licence

[Apache 2.0](LICENSE). See [NOTICE](NOTICE). The name Plancia and its logo are not covered by the licence: a fork uses a name and a logo of its own.

*Plancia* is Italian for a ship's bridge: the place you steer from.
