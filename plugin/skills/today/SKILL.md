---
name: today
description: Opens the working day on the repo - what is due, blocked and to decide, the last log entry and the state of git - and proposes 2-4 things to do. Use it when the user writes /today, asks "what should I do today", "where do I pick up", "cosa devo fare oggi", "da dove riprendo", or wants to start the day or resume the work.
context: fork
agent: general-purpose
model: sonnet
# Read-only commands of the plugin: no confirmation during the skill.
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" today)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" today *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" show *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check)
---

# Today

Runs in a subagent: it reads, cross-checks and returns **only the summary**, so the reading does not stay in the context of the working session. It does not see the conversation: everything it needs is here. Read-only.

**The `plancia` command.** `node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" <command>`, from the root of the repo; written `plancia` below. If the path still contains the text `CLAUDE_PLUGIN_ROOT` (a placeholder that was not replaced), use the most recent installed copy instead: `ls -t ~/.claude/plugins/cache/*/plancia/*/bin/plancia.mjs | head -1`.

What the project is: the first lines of `CLAUDE.md`. Where things live: `.plancia/schema.yaml`. Budget: about 8,000 tokens of reading; detail files (a whole phase, a whole to-do) are not opened: for one item, `plancia show <ID>`.

## Procedure

1. **In one go**, in parallel:
   - `plancia today`: deadlines, blockers, decisions to take, items in progress, notes left in `.plancia/inbox/`, commits since yesterday, and your other projects at the end when the account turns them on;
   - `plancia check`: only the count of problems and the first three;
   - the last entry of the most recent log (the folder of the schema's `log` key, by default `log/`): `ls <folder> | tail -1`, then only from its last `## HH:MM`. Its "Next steps" come first;
   - `git fetch --quiet` first (skip it offline): what others pushed is seen only once fetched. Then `git status -sb`, `git log --oneline -3`, and whether the branch is behind or ahead of its remote.

2. **Read the indexes only**: the first 10 lines of `CLAUDE.md`, and the files the schema uses as a panel or roadmap index if there are any (for example `work/README.md`, `product/roadmap.md`): "Where we stand" and "Needs you".

3. **Cross-check.**
   - Deadlines within 7 days or already past.
   - A "Next step" of the log that the roadmap does not have, a blocker that no longer blocks, a decision the log says was taken and the decisions file still has open: report contradictions, do not pick one.
   - Commits to take from the remote: propose `git pull --rebase`. Uncommitted work from an earlier session: say so.
   - Two folders (`git worktree list` shows more than one): in the main folder, the other branches' commits not yet merged (`git log --oneline main..<branch>`); in a second folder, the commits of `main` it has not taken (`git log --oneline HEAD..main`): propose `git merge main`.
   - A repo still to set up from the template (`grep -q "^# plancia-template" .plancia/schema.yaml`): propose `/setup`.
   - On **Monday**: remind the weekly review of the panel (done items to archive, priorities of the next two weeks).

4. **Return** only this:

   ```markdown
   ## Today, <weekday> <date>

   <2-4 lines: the phase in progress, what just happened, what blocks>

   ## To fix
   <only if there is something: problems of check, contradictions, git>

   ## Other projects
   <only if plancia today ended with them: one line each that has something overdue, blocked or a failed push; the others in one line>

   ## Proposal for today
   1. Concrete action, with the ID and the file it comes from
   ```

## Principles

- Every proposed action comes from the log, the roadmap, the panel or the to-do. If they are not enough for 4 actions, propose 2.
- New ideas are not proposed as today's work: at most they go into the open questions of the decisions or at the bottom of the to-do.
- The caller shows your answer as it is: no preamble.
