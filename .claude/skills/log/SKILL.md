---
name: log
description: Records what was done in the session in the log of the day (private/log/YYYY-MM-DD.md) and checks that roadmap, archive and decisions were updated for the steps closed. Use it when the user writes /log, asks to "log", "save the progress", "loggare", "salvare i progressi", or at the end of a session.
---

# Log

One entry per session in `private/log/YYYY-MM-DD.md`, and the check that the tracking files say the same thing as the work. The log is the thread between sessions: `/today` reads it the next morning. `private/` is ignored by git (D31): the maintainer keeps it as a repo of their own; for a contributor the entry stays on their machine, and the commit message is what others read.

## Procedure

1. **Date, time, author**: `date +%Y-%m-%d`, `date +%H:%M`, `git config user.name`.

2. **Rebuild the work from the session**, do not ask for it: `npm run plancia -- log` prints the skeleton of the entry from git (the commits since the last entry, the steps and decisions they closed, what is not committed); write the sentences in place of its `<…>`. If the session produced no concrete work, ask in one line what to log.

3. **Check the updates** for every step closed, without reading whole files (`grep`, `npm run plancia -- show <ID>`):
   - the step is ✅ and has moved from `docs/roadmap/phase-N.md` to `docs/roadmap/archive/done.md`, under the title of its phase;
   - the "Status" section of the phase is **rewritten, not lengthened** (where we are, what blocks, what comes next);
   - the "Last updated" date of `docs/roadmap.md` (the rows of the phases are a rollup, rewritten by the hook); "Needs you" if something now waits for the maintainer, or no longer does;
   - a decision taken has its row in `docs/decisions.md`, with the next free ID;
   - `npm run plancia -- check` reports no problems. Fix what this session caused.

   If something is missing, update it before writing the log.

4. **Write the entry.** The first of the day opens the file with `# Log YYYY-MM-DD`; the next ones start with `---`. One entry per session: if this session already wrote one today, extend it.

   ```markdown
   ## HH:MM · <author>

   - A concrete fact, with the ID of the step and the file
   - Decision taken: what, and its ID

   ### To fix
   - (only if there is something)

   ### Next steps
   - (the next action, with the file to open)
   ```

5. **Confirm** in one line: the file, and what was updated at point 3.

## Principles

- Specific facts ("1.6: the plugin's checks run on `plancia check`"), not "worked on the CLI".
- The log does not repeat the detail of the phase files.
- No commit: the user asks for it.
