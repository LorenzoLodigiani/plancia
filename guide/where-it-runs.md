---
title: Where it runs
description: What Plancia needs from the way you work, and what you get in a terminal, an editor, the desktop app, a cloud session, Codex, Cursor, Obsidian or parallel worktrees.
sidebar:
  order: 6
---

Plancia does not ask you to change how you work. It asks one thing of where the work lives: **Markdown files in a git repo**. Which editor, terminal or app you open that repo with does not matter, and neither does how its folders are laid out: the schema describes them.

What changes from one way of working to another is how much of Plancia comes with it. There are four parts, and each needs something different:

| Part | What it needs | Where it works |
|---|---|---|
| The index and the `plancia` command | Node 20 or later and the folder; git for history and the cache | Anywhere a shell runs |
| The hooks (session start, after an edit, before a push, end of an answer) | An agent that runs hooks | Claude Code through the [plugin](plugin.md); Codex and Cursor through `plancia hooks codex\|cursor --write`, [not tried inside those agents yet](plugin.md#codex-and-cursor) |
| The skills (`/today`, `/log`, `/close`…) | Claude Code's plugins | Claude Code; elsewhere the same routines are a request in plain words |
| The web app | Pushes to GitHub, or `plancia publish` from a repo elsewhere (experimental, [how](publish.md)) | Wherever you work: it reads the repo, not your machine |

## Claude Code: terminal, editor, desktop app

The same plugin in all three. The terminal, the editor extensions and the desktop app's local sessions read the same settings and the same installed plugins, so the hooks and the skills come with you from one to the other.

## Claude Code in the cloud

A cloud session clones the repo, so the schema is there, and Node is installed, so `npx plancia-cli` answers. Plugins installed on your computer are not loaded in the cloud: only plugins turned on for your claude.ai account are. Whether Plancia's hooks run in a cloud session that way has not been tried yet. A push from the session reaches the web app like any other.

## Codex and Cursor

The four hooks, through the command: see [Codex and Cursor](plugin.md#codex-and-cursor). The skills are Claude Code's; in these agents ask for the routine in words ("write today's log entry").

## Obsidian

A vault is Markdown, so Plancia reads it as it is:

- **Wikilinks are links.** `[[Note]]`, `[[folder/Note#Heading|text]]` and `![[file]]` are relations in the index, in `plancia radius` and in the graph, and links in the web app's documents. A note is found by name, as Obsidian finds it. A wikilink to a note not written yet is not a broken link.
- **Properties are front matter.** What Obsidian shows as a note's properties is the YAML that `file-per-record` types read as fields.
- **`.obsidian/` and `.trash/`** are left out by the schema `plancia init` proposes.

What a vault often lacks is git. Without it the command still reads the folder, but there is no history, no cache, no "what others changed" and no web app. A vault kept in git (by hand, or with a git plugin for Obsidian) has all of Plancia.

## Several agents in parallel, in worktrees

Apps that run several agents side by side (Conductor, for example) give each one its own git worktree and branch. Plancia works in each: the command finds the worktree's own git folder, so every worktree has its own cache and its own memory of the session.

Two things to know:

- **The web app shows the branch it indexes.** Work in a worktree appears there once it is merged and pushed.
- **Closing items goes through a file of the branch.** Two agents that each closed a step of the same phase by hand would touch the same lines (the phase's list and its Status section, the archive, the row of the roadmap index), and their branches would conflict at merge, every time. So in a worktree an agent runs `plancia close <ID> --note "…"`: the closing goes in `.plancia/closing/<branch>.md`, a file no other branch touches, and the merge is clean. The index counts the item as done from then on. After the merge, on the main checkout, the session starts with the closings that wait; `plancia closing --write` sets their statuses and archives them, and the agent rewrites each Status section once, with the notes the branches left. The hooks know they are in a worktree: there they archive nothing, and an edit that marks an item done is pointed out. `PLANCIA_PARALLEL=1` or `0` decides instead.
- **Two areas, two folders.** The same mechanism lets one person or two work on the business and the product at once, each area in its own folder: [/worktree](skill-worktree.md).
- **New IDs can collide.** Two agents that each take "the next free ID" for a decision both write the same ID: after the merge `plancia check` reports the two rows with one ID and one date (`same-id-same-date`) and the push stops until one gets a new ID.

## Without an agent

People who do not work with an agent read the same index in the web app: what is due, the roadmap, the decisions with what they touch, the documents.
