# Plancia

**One shared memory for every agent on your team.**

Plancia indexes the Markdown in your repo, in the structure you already use. Every agent and every teammate reads the same state: your agent asks the index for what `grep` cannot see (who cites an item, how a decision changed), a hook tells it what an edit touches elsewhere, and a web app shows the same index to the people who never open a terminal.

[Site](https://plancia.xyz) · [Docs](https://plancia.xyz/docs/) · [Set it up](site/public/setup.md) · [Changelog](https://plancia.xyz/changelog/) · [Benchmark](bench/README.md) · Apache 2.0

## Why

Each person works with their own agent, in their own session, on their own files. A decision changes in one of them and the others keep working on the old version, until someone notices in a meeting.

Plancia keeps one index of what the repo says: tasks, decisions, roadmap steps, people, sources, with their status, owner, due date and everything that cites them. Every session starts from the same state, and when a decision changes, the index says which tasks and documents cite it and need a look.

## Who it is for

- **For teams whose work already lives in a git repo**: plans, tasks, decisions or notes as Markdown, worked on by more than one person or agent, with someone at ease in a terminal.
- **Code in git, tasks in Linear or Notion?** Start from a [mirror](guide/mirrors.md): their issues and pages come into the repo as read-only files, and Linear or Notion stays where you edit them. Plancia is not a replacement for them; if your work lives only there, it is not for you yet.
- **Read-only from the web, today.** People see everything; changing a status or an owner from the web is the next phase. Until then the agent, or anyone with an editor, writes the files.
- **A software project or the rest of a business.** The examples are a bike workshop on purpose: tasks, decisions and sources read the same way in a product repo.
- **If Plancia stops, you lose nothing.** Your files stay plain Markdown in your repo, Plancia adds its schema (and, only when you ask, mirrors and closing notes under `.plancia/`), and the web app runs on your own accounts.

**Why not GitHub Issues and a `CLAUDE.md`?** Issues live outside the repo: an agent reads them through an API, a call at a time, and nothing checks that the plan in `docs/` still agrees with them. A `CLAUDE.md` says where things are, and nothing checks that it stays true. Plancia indexes the files the agent already edits, tells it what an edit touches elsewhere, and checks them before every push.

**How tried each part is.** Plancia is young and run by one maintainer; this says what has had real use and what has not.

| Part | State |
|---|---|
| The index and `plancia` (`today`, `show`, `radius`, `find`, `check`, `archive`) | Used every day since mid-November 2026 on this repo and on four other projects of the maintainer |
| The Claude Code plugin and `init` | In this form since 30 November 2026, on this repo; `init` tried on those four repos, read only |
| The web app and its GitHub App, on Vercel and Supabase | In production for those five projects since mid-November 2026; the Docker image tried locally |
| Hooks for Codex and Cursor | Written to each agent's documented format and tested with recorded events, not yet inside a real session |
| Mirrors of Linear and Notion, sources, parallel worktrees | Tested on the invented example; not yet against live MCP servers or in daily use |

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
npx plancia-cli init            # proposes .plancia/schema.yaml from what repeats in the repo, writes nothing
npx plancia-cli init --write    # writes it, the only file Plancia adds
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
- **The Claude Code plugin** ([plugin/](plugin/)), and the same hooks for Codex and Cursor (`plancia hooks codex|cursor --write`, not yet tried inside those agents): after every edit a hook lists what cites the item that changed; before a push the check stops a broken link or an orphan ID; at the end of real work it asks for the log. Skills for the day (`/today`, `/log`, `/close`) and for sources: a document read once, its facts written down with their page, every quote checked word for word.
- **The web app** ([apps/web](apps/web)): what is due, the roadmap, the kanban, every decision with what it touches and how it changed, the documents and the graph. Its GitHub App indexes every push, with nothing added to your repo.

**The rules it keeps:**

- **The repo is the truth.** The database is only an index: drop it and the next push rebuilds it.
- **Nothing moves.** Plancia adds one schema file; any other write waits for your yes.
- **History is derived.** Old versions stay in the repo; Plancia shows how each decision changed and why, and nobody writes a changelog.
- **Measured.** Every claim about tokens rests on a benchmark whose runs are in the repo, and you can rerun it.

## What the team sees

The web app on the invented workspace of [examples/demo](examples/demo), run locally with no keys (the commands are [below](#in-this-repo)). These are the real screens, not mock-ups.

| | |
|---|---|
| ![The overview: status by type, what is due in the next two weeks, who has what](site/public/screens/today.png) | ![A decision: its history, what cites it and its fields](site/public/screens/decision.png) |
| **Today**: status by type, what is due, who has what | **A decision**: how it changed, and what to reread if it changes again |

![The graph of documents, items and the IDs they cite](site/public/screens/graph.png)

## Does it save tokens?

Yes, from the layout; not from the command. [bench/](bench/README.md) measures it on one invented company written three ways with the same facts, files only (no plugin, no hook, no `plancia` command), on 84 questions with Claude Sonnet, one run each:

| Layout | Read per question | Cost per question | Right |
|---|---|---|---|
| Grown without a method: no IDs, free-form lines | 10.0k tokens | $0.099 | 77/77 |
| Tidy: IDs, strict formats, a file list | 2.0k tokens | $0.041 | 84/84 |
| Plancia's method: a map, small indexes, detail by ID | 1.3k tokens | $0.036 | 84/84 |

- **Against a tidy repo, 13% less cost per question**; against one grown without a method, 64% less. IDs and one home per fact do most of the work, so a repo whose items have no IDs gets the most from adding them, and the setup proposes them (never without your yes).
- **The `plancia` command costs 4-12% more per question** (Sonnet +11%, Opus +4%) and adds no right answers on these files, where `grep` already finds every fact. Every layout and both models answered every question right (497/497, the second asking: the first set had two ambiguous questions, rewritten). What the command and the hooks are for is what `grep` cannot see (who cites what, an item's history, what an edit touches, the check before a push), and that is **not measured yet**.
- **Whole sessions** (10 requests in a row, 3 sessions per layout, an earlier run): the method cost $1.20-1.22, the tidy layout $1.31-1.59, the messy one $2.20-2.37. Those sessions also loaded the user's `CLAUDE.md` and were not run again after that was fixed.
- **Limits.** Invented data, one company, one run per question, one model at a time. All of it is in [bench/README.md](bench/README.md), and the measurements of every run are in [bench/results/runs/](bench/results/runs/). Real repos, before and after, are the next run (2.10).

## The web app is self-hosted

There is no Plancia instance run by us. The agent side (the command and the plugin) needs no server and no account. The web app runs on your own Vercel and Supabase (or any Node host), set up once by one technical person; its database keeps a copy of the indexed Markdown, to show and search it, and can be dropped and rebuilt from the repos at any time. It creates its GitHub App from its setup page in a few clicks, and teammates are added with a command that prints a one-time password: [Self-hosting the web app](guide/self-hosting.md) goes through it step by step, and [docs/architecture.md](docs/architecture.md) describes every part.

**What it costs.** The command and the plugin are free and need no server. The web app needs a Supabase project (the free plan holds a small team's index, but pauses after a week without use) and a host: Vercel's free Hobby plan is for personal, non-commercial use, so a company runs it on Vercel Pro or on its own server with the Docker image. Teammates get an account from the administrator, one command each, with a password to hand over: there is no invitation by email yet.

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
cd apps/web && PLANCIA_PREVIEW=/tmp/index.json npx next dev -H 127.0.0.1    # then open /w/preview
```

Plancia is built with its own method: its [roadmap](docs/roadmap.md) and [decisions](docs/decisions.md) are indexed by Plancia like any other project, and [CLAUDE.md](CLAUDE.md) is what the agent working on it reads first.

## Licence

[Apache 2.0](LICENSE). See [NOTICE](NOTICE). The name Plancia and its logo are not covered by the licence: a fork uses a name and a logo of its own.

*Plancia* is Italian for a ship's bridge: the place you steer from.
