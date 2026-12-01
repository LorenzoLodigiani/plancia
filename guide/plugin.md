---
title: The Claude Code plugin
description: The hooks that keep the repo in step after every edit, the skills of the method, and what they write.
sidebar:
  order: 4
---

The plugin is the agent side of Plancia in Claude Code: the `plancia` command in every session, hooks that keep the repo in step after every edit, and the routines of the method. It works on any layout: what is a task, a decision or a step, where done items are archived and where the log goes are declared in the repo's schema, never assumed by the plugin.

## Install

Node 20 or later must be on the machine. In Claude Code:

```text
/plugin marketplace add LorenzoLodigiani/plancia
/plugin install plancia@plancia
```

Then `/setup` in the repo: on an existing repo it writes `.plancia/schema.yaml` for the files already there, on a repo born from the [template](../template) it fills the placeholders. Nothing else is written without a yes.

## Hooks

They run on their own and say nothing when there is nothing to say.

| When | What it does |
|---|---|
| Session start | A short brief of what asks for action: commits to pull or push, uncommitted files, a missing log, overdue items, done items outside their archive, notes in the inbox, what others changed since yesterday, mirrors not refreshed for two weeks, items closed in parallel worktrees that wait to be applied; in a worktree, how to close items there |
| After every edit | Moves done items to their archive for the types with `auto_archive: true`, and for the others says how many could move; notes the file for the log, and lists what the edit touches elsewhere: the radius of the items whose status changed. An edit by hand to a mirror is pointed out: the next refresh would undo it. In a [parallel worktree](where-it-runs.md#several-agents-in-parallel-in-worktrees) it archives nothing and points out an item marked done by hand: there items close with `plancia close <ID>` |
| Before `git push` | Runs `plancia check`; a problem stops the push, with the reason. `PLANCIA_PUSH_UNCHECKED=1` in the command skips it |
| End of an answer | When the schema declares a `log` and the session closed items or changed several files without a log entry, it asks the agent to write one |

## Codex and Cursor

> **Not tried inside those agents yet.** The files follow each agent's documented hook format, and the commands they call are tested with recorded events of both; nobody has run a real Codex or Cursor session on them so far. Reports are welcome.

The same four hooks run in Codex and Cursor, through the `plancia` command: the installed one, or else the package from npm at the version that wrote the file (`npx -y plancia-cli@<version>`), never whatever is newest when a hook runs. Write the file again to move to a newer version. In the repo:

```bash
npx plancia-cli hooks codex --write    # .codex/hooks.json
npx plancia-cli hooks cursor --write   # .cursor/hooks.json
```

Without `--write` it prints the file. An existing file keeps its other hooks; Plancia's entries are replaced by the current ones. Codex runs project hooks only after the person trusts them with `/hooks`; Cursor reads its file at the next agent session. The skills are Claude Code's: in the other agents the same routines are a request in plain words ("write today's log entry"), and the hooks name the log file instead of `/log`.

## Skills

| Skill | What it does |
|---|---|
| `/today` | Opens the day: what is due, blocked and to decide, the last log's next steps, git; proposes two to four things |
| `/log` | Writes the session's entry in the log of the day and checks that archive, status sections, roadmap and decisions follow the work |
| `/close` | Ends the day or the session: last log entry, uncommitted work, an optional handoff for a new session |
| `/check` | `plancia check` explained: lines out of format, broken links, duplicate IDs, done items outside their archive |
| `/setup` | Sets a repo up: the schema of an existing repo, or the template's placeholders |
| `/source` | Files an external document (a report, a regulation, a dataset) as a source card with an ID, with its facts and their page, and checks every quote word for word |
| `/mirror` | Experimental. Mirrors Linear, Notion or another tool through its MCP server into `.plancia/mirror/<tool>/`, and refreshes it ([Linear and Notion mirrors](mirrors.md)) |

Two agents come with it: `critic` reads a document that leaves the repo as the person who must say yes would; `researcher` does research with a source for every number.

## What it writes

The repo is the truth: the plugin and the index only read it, and the agent writes. Outside the repo's own files, the plugin keeps a cache of the index and the hooks' memory of the session in `.git/plancia/`, never in the working tree. The only files it moves on its own are done items going to the archive the schema declares.
