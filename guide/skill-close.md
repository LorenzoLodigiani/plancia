---
title: /close
description: "Ends the day or the session: the last log entry, what is not committed, and the handoff for a new session."
sidebar:
  order: 9
---

`/close` ends the day, or a session before you open a new one.

1. **The log entry**, as [/log](skill-log.md) writes it, checks included. When closing, "Next steps" is required, each with its ID or the file to open.
2. **Git.** What is not committed or not pushed. It asks before committing and pushing, never without a yes; it pulls with rebase first, and the [hook before a push](hooks.md#before-a-push) stops one that `plancia check` would fail.
3. **The agent's memory.** An entry of Claude's memory that describes the state of the project, or a rule for everyone, belongs in the repo: it proposes to remove it or to reduce it to a pointer to the right file. Your preferences stay. Nothing changes without a yes.
4. **The handoff**, only when you change session (`/close handoff`): a text for a new session that knows nothing of this one. Facts checked with a command, the few files to open, where the work stands, what waits on you, decisions taken and not yet written. No secrets: only where they are kept.

It ends with one line: where the log is, and what is left uncommitted.
