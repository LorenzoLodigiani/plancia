---
title: Getting started
description: Set Plancia up on a repo, with your agent or by hand, and see what it finds.
sidebar:
  order: 1
---

Plancia needs one file in your repo, `.plancia/schema.yaml`, which says where each kind of item lives and how to read it. The quickest way to write it is to let your agent do it.

## With your agent

Open Claude Code, Codex or Cursor inside the repo and paste:

```text
Set up Plancia on this repo. Follow the guide at https://plancia.xyz/setup.md. Don't move, rename or rewrite any of my files.
```

The agent follows [setup.md](https://plancia.xyz/setup.md), a guide written for agents. It:

1. lists your Markdown files and finds what repeats: lines with the same shape, tables, files with front matter;
2. writes `.plancia/schema.yaml`, the only new file;
3. runs `plancia check` and `plancia find` until the counts match what is in the repo;
4. tells you the types it found, what is due and blocked, and the problems in the repo;
5. asks before anything optional: the plugin, IDs for items that have none, the web app. It mentions the [experimental parts](mirrors.md) in one line and sets one up only if you choose it.

## By hand

The command needs Node 20 or later and nothing else. First the schema: `init` proposes one from what repeats in the repo.

```bash
npx plancia-cli init            # prints a proposed schema, the count of each type and the problems check would find
npx plancia-cli init --write    # saves it as .plancia/schema.yaml (not over an existing one without --force)
```

Then refine it until `check` is clean and the counts are right: drop the types that are noise, rename the others as the project calls them. [The schema](schema.md) has every key; [examples/demo/.plancia/schema.yaml](../examples/demo/.plancia/schema.yaml) is a commented example on an invented workspace.

```yaml
project: My project
types:
  task:
    source: notes/todo.md
    format: lines
    pattern: '^- \[(?<status>.)\] (?<id>T\d+) (?<title>.+)$'
    statuses: { " ": to do, "~": in progress, "!": blocked, "x": done }
  decision:
    source: docs/decisions.md
    format: table
    id: 'D\d+'
```

From then on:

```bash
npx plancia-cli check      # problems in the schema and in the repo
npx plancia-cli today      # what is due, blocked, to decide and in progress
npx plancia-cli find task  # one type as a table
```

With Claude Code, add the plugin for the hooks and the routines:

```text
/plugin marketplace add LorenzoLodigiani/plancia
/plugin install plancia@plancia
```

Then `/setup` in the repo does the same work as the prompt above.

## What changes in your work

- **Ask the index first.** `plancia today`, `plancia show D3`, `plancia radius D3` answer in a few lines with file and line, instead of an agent reading whole files.
- **When something changes, look at its radius.** `plancia radius <ID>` lists everything that cites an item: what to review when a decision changes or a task closes. With the plugin, a hook says it after every edit.
- **Keep the repo clean before a push.** `plancia check` reports broken links, IDs cited but never defined and lines out of format; with the plugin, a problem stops the push.

## Starting a new project

[`template/`](../template) is a repo to start from: a map for the agent, a to-do with IDs, decisions, people, a roadmap in phases with an archive, sources, and a schema that already declares all of it. It is a folder of this repo; copy it into a new one:

```bash
npx degit LorenzoLodigiani/plancia/template my-project
cd my-project && git init && claude    # then /setup
```
