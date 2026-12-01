---
name: close
description: Closes the day or the working session - writes the last log entry with the next steps, checks roadmap and to-do, shows what is not committed and, when the user changes session, prepares a handoff text to paste into the new one. Use it when the user writes /close, says "let's wrap up", "end of session", "chiudiamo", "fine sessione", or asks for a handoff or to change session.
# Commands of the plugin: no confirmation during the skill.
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" show *)
---

# Close

Two ways:
- **End of the day** (`/close`): log, checks, memory, commit.
- **Change of session** (`/close handoff`, or the user is about to open a new chat): the same, plus the handoff text.

## Procedure

1. **Log entry** with the procedure of the `log` skill ([../log/SKILL.md](../log/SKILL.md)), checks included. If the session already has an entry, complete that one instead of opening another. When closing, **"Next steps" is required**: every step has its ID or file to open.

2. **Git.** `git status --short` and `git status -sb`. List what is not committed or pushed. Ask whether to commit and push: **not without a yes**. Message in the style of `git log --oneline -5`. Before the push `git pull --rebase`; on a conflict, show what you keep before going on. The plugin stops a push when `plancia check` finds problems.
   - **In a second folder** (a git worktree: `git rev-parse --git-dir` differs from `git rev-parse --git-common-dir`): commit on its branch, then, after a yes, merge it from the main folder: `git -C "$(git worktree list --porcelain | sed -n '1s/^worktree //p')" merge <branch>`. No push from here: `/close` in the main folder does it.
   - **In the main folder, after a merge** with items closed in a worktree (the session start or `plancia closing` lists them): `plancia closing --write`, then rewrite the Status sections it names, before the push.

3. **Claude's memory.** Look at the memory index of this project (`MEMORY.md` in the memory folder, if there is one; usually it is already in context). An entry that describes the state of the project (phase, plans, percentages, file paths) or a rule that holds for everyone does not belong there: compare it with the repo and, if it is outdated or a copy of something the repo says, propose to remove it or to reduce it to a pointer to the right file. The person's preferences stay. Do not touch the memory without a yes. If there is nothing to report, say nothing.

4. **Only when changing session: the handoff.** Its reader is another instance of the agent that knows nothing of this conversation.
   - Facts checked with a command, not memories; what cannot be checked is "to verify".
   - **Read only**: a numbered list of the files to open for the work that continues, not the whole repo.
   - Sections, leaving out the empty ones: an opening line ("<project>. We continue <phase or item>: …"), Read only, Where we stand, Verified facts, Goal of the session, Waiting on the user, Decisions taken and not yet written, Technical notes.
   - Test: "would the new session go wrong or lose time without this?".
   - All in one ```text … ``` block.

5. **End** with one line: where the log is, what is left uncommitted.

## Principles

- No secrets in the handoff: only where they are kept.
- No references to temporary files of the session.
