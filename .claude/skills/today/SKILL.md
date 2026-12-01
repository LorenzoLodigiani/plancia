---
name: today
description: Opens the working day on this repo: what is due, blocked and to decide, the last log entry and the state of git, and proposes 2-4 things to do. Use it when the user writes /today, asks "what should I do today", "cosa devo fare oggi", "da dove riprendo", or wants to resume the work.
---

# Today

Read-only. The repo is tracked with its own method: the answers come from the `plancia` command, not from reading the files.

## Procedure

1. **In one go**, in parallel:
   - `npm run -s plancia -- today --root private` (deadlines, blockers, decisions to take, steps in progress, notes in `.plancia/inbox/`, problems to fix);
   - the last entry of the most recent `private/log/*.md` (`ls private/log | tail -1`, then only from its last `## HH:MM`): its "Next steps" have priority. No `private/log/` (a contributor's clone): skip it;
   - `git status -sb` and `git log --oneline -3`; the branch, and whether `main` is behind or ahead of GitHub.

2. **Read the index only**: `private/roadmap.md` ("Where we stand" and "Needs you"). Do not open the phase files: for one step, `npm run -s plancia -- show <ID> --root private`.

3. **Cross-check**: a "Next step" of the log that the roadmap does not have, a blocker that is no longer one, a decision open that the log says was taken. Report contradictions, do not pick one.

4. **Answer** with this, and nothing else:

   ```markdown
   ## Today, <weekday> <date>

   ## Where we are
   <2-3 lines: the phase in progress, what just happened, what blocks>

   ## Needs you
   <the B rows still open, one line each; omit if none>

   ## To fix
   <only if `plancia today` or git reports something>

   ## Proposal
   1. [step ID] A concrete action, with the file it comes from
   ```

## Principles

- Every proposed action comes from the log, the roadmap or `plancia today`. If they give two, propose two.
- New ideas are not today's work: they go to `private/decisions.md` (open) or to the phase they belong to.
