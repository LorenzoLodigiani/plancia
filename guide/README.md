---
title: Plancia documentation
description: What Plancia is, what to install, and where each part is explained.
sidebar:
  label: Overview
  order: 0
---

Plancia reads the Markdown your repo already keeps (tasks, decisions, roadmap steps, people, sources, logs) in the structure you already use, and keeps every agent and every teammate on the same picture. Agents ask it who cites an item and how it changed, hooks tell them what an edit touches elsewhere and what others changed, and a read-only web app shows the full picture to the whole team while the agents do the work.

These pages are Markdown in the [`guide/`](https://github.com/LorenzoLodigiani/plancia/tree/main/guide) folder of the repo. Agents can read each one raw by adding `.md` to its address, for example [/docs/schema.md](https://plancia.xyz/docs/schema.md).

## Who installs what

| Part | Who needs it | What it takes |
|---|---|---|
| `.plancia/schema.yaml` | Every repo that uses Plancia | One file, written by your agent. Nothing else in the repo moves |
| The `plancia` command | Anyone whose agent works on the repo | Nothing to set up: `npx plancia-cli`, Node 20 or later, no account, no network |
| The Claude Code plugin | Claude Code users who want the hooks and the routines | Two commands in Claude Code |
| The web app | Teams who want a shared screen | One person hosts it on their own Supabase and Vercel accounts or on a server of theirs, and creates its GitHub App once; each repo installs the App once; the administrator creates each teammate's account, one command each |

The agent side works on its own: a repo with a schema and the command is already Plancia. The web app is optional, and there is no instance run by the project: it is always self-hosted.

## The pages

- [Getting started](getting-started.md): set Plancia up on a repo, with your agent or by hand.
- [The schema](schema.md): every key of `.plancia/schema.yaml`, the four formats, statuses and conventions.
- [Commands](commands.md): what `plancia` answers, and how agents use it.
- [The Claude Code plugin](plugin.md): the hooks, the skills, and what they write. Each one has its page: [the hooks](hooks.md), [/setup](skill-setup.md), [/today](skill-today.md), [/log](skill-log.md), [/close](skill-close.md), [/check](skill-check.md), [/source](skill-source.md), [/worktree](skill-worktree.md).
- [Where it runs](where-it-runs.md): what Plancia needs from the way you work, and what each part gives in a terminal, an editor, the cloud, Codex, Cursor, Obsidian or parallel worktrees.
- [Self-hosting the web app](self-hosting.md): Supabase, Vercel, the GitHub App and the first users.
- [Changelog](https://plancia.xyz/changelog/): what was closed and decided, by date, derived from the repo.

Experimental, and off unless you choose it:

- [Linear and Notion mirrors](mirrors.md): the work that lives outside the repo, mirrored as read-only Markdown and linked to the rest.
- [A repo not on GitHub](publish.md): `plancia publish` sends its index to the web app, by hand or from CI.

## The rules it keeps

- **The repo is the truth.** The web app's database is only an index: drop it and the next push rebuilds it.
- **Your structure.** Types, formats, IDs and status words come from your schema, never from Plancia's code.
- **Nothing moves.** Plancia adds one schema file. Any other write waits for your yes.
- **History is derived.** Old versions stay in the repo; Plancia shows how each decision changed, and the changelog writes itself.
