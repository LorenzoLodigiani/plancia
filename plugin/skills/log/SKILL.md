---
name: log
description: Records what was done in the session in the log of the day and checks that roadmap, archive and decisions were updated for the items closed. Use it when the user writes /log, asks to "log", "save the progress", "write down what I did", "loggare", "salvare i progressi", or when the plugin's hook asks for the entry before the answer ends.
# Commands of the plugin: no confirmation during the skill.
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" show *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" archive)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" log)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" log *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" rollup)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" archive *)
---

# Log

One entry per session in the log of the day, and the check that the tracking files say the same thing as the work. The log is the thread between sessions: `/today` reads it the next morning.

Usually the user does not start it: the plugin's `Stop` hook asks for it when the session closed an item, took a decision or changed several files without a log entry. In that case: no text in between, and at the end one line about the log (plus any question for the user left open in the answer before).

**The `plancia` command.** `node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" <command>`, from the root of the repo; written `plancia` below. If the path still contains the text `CLAUDE_PLUGIN_ROOT` (a placeholder that was not replaced), use the most recent installed copy instead: `ls -t ~/.claude/plugins/cache/*/plancia/*/bin/plancia.mjs | head -1`.

## Procedure

1. **Where, when, who.** The log file comes from the `log` key of `.plancia/schema.yaml` (for example `log/YYYY-MM-DD.md`). Without the key the repo keeps no log: say so in one line, propose adding one, and stop. Today's date: `date +%Y-%m-%d`, `date +%H:%M`, `git config user.name`.

2. **Rebuild the work from the session**, do not ask for it: `plancia log` prints the skeleton of the entry from git, in plain code: the opening (`# Log` or `---`), the heading with the time and the author, one line per commit since the last entry of the day with the items it closed, the items closed and the files not committed yet, and "Next steps". What the log already cites is left out. You write only the sentences in place of its `<…>` (`plancia log --write` appends the skeleton for you to fill). If the session produced no concrete work, ask in one line what to log.

3. **Check the updates** for every item closed, without reading whole files (`grep`, `plancia show <ID>`):
   - the item is marked done in its line;
   - `plancia archive` shows what is left to move. Where the type has `auto_archive: true` the post-edit hook moves it, and `plancia archive --write` finishes the job. Where it does not, moving is the user's call (D43): list what would move and ask before `--write`, which moves every done item of the repo, not only this session's;
   - the Status section of the file the item came from (the schema's `status_section`) is **rewritten, not lengthened**: where we stand, what blocks, what comes next. The story goes in the log and in the commit;
   - the row of the phase in the roadmap index, unless it is a rollup (`<!-- plancia:rollup … -->`: the hook rewrites it, `plancia rollup` says if one is stale), and the panel's "Where we stand" if the state changed; "Needs you" if something now waits for a person, or no longer does;
   - a decision taken has its row, with the next free ID; a decision that changed has a new row with the same ID and today's date, and the old row is still there (if it was rewritten, put the old one back and add the new one): Plancia builds the decision's history from those rows;
   - the rules of the project that say "after every item closed" (in `CLAUDE.md`);
   - `plancia check` reports no problems. Fix what this session caused.

   If something is missing, update it before writing the log. If you do not know what to write, list it under "To fix".

4. **Write the entry.** The first of the day opens the file with `# Log YYYY-MM-DD`; the next ones start with `---`.
   - **One entry per session.** If this session already wrote one today, extend it: add the new points, rewrite "To fix" and "Next steps", keep the opening time. Never touch the entries of other sessions.
   - If the work does not deserve an entry (tries, changes undone, temporary files), write nothing and say so in one line.

   ```markdown
   ## HH:MM · <author>

   - A concrete fact, with the ID of the item and the file
   - Decision taken: what, and its ID

   ### To fix
   - (only if there is something)

   ### Next steps
   - (the next action, with the file to open)
   ```

5. **Confirm** in one line: the file, and what was updated at point 3.

## Principles

- Specific facts ("T3: the van is booked for Friday, the dealer wants a deposit"), not "worked on the van".
- The log does not repeat the detail of the phase files or of the to-do.
- No commit: the user asks for it.
