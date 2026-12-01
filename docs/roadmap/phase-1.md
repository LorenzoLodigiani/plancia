# Phase 1 · Agent side: CLI, hooks, method

> Goal: the agent works on the same rules as the web app. One reader of the formats, used by the indexer, the screens, the command line and the hooks; and the hooks tell the agent what an edit touches before it moves on.

## Steps

- ⬜ 1.7 Start-of-day brief from `plancia today`, with the tokens measured before and after
- ⬜ 1.8 The overview of all projects for the agent: one call with a personal token
- ⬜ 1.10 The manual for the agent (METHOD.md): where things go, IDs, what to do at the start and at the end
- ⬜ 1.12 Notes in `.plancia/inbox/` shown at the start of every session by the plugin (the CLI already lists them in `today`)
- ⬜ 1.13 `plancia publish`: indexes the commit on the remote and sends it to Plancia, for repos not on GitHub, by hand or from any CI (D24)

## Status

- The method's rules are code in core, run by the plugin's CLI (D25, D26): the archive moves done items without losing a line, only where the schema says `auto_archive` (1.11, 1.23, 1.24, D43); the log is asked for only where there is one (1.25); one unreadable file never stops the index (1.26).
- What the agent wrote by hand is now plain code: IDs for items that have none (`plancia ids`, 1.29), the rows of an index of where each phase stands (rollups, rewritten by the hook, 1.30), the skeleton of a log entry from git (`plancia log`, 1.31).
- An agent knows what others changed (1.17); an orphan ID or one taken twice in parallel stops the push (1.18, 1.21); parallel worktrees close items without conflicts (1.22). `init` proposes a schema (1.9), the hooks run in Codex and Cursor (1.19), wikilinks are links (1.20).
- Next: the start-of-day brief measured (1.7), the manual for the agent (1.10).
