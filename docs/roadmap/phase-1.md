# Phase 1 · Agent side: CLI, hooks, method

> Goal: the agent works on the same rules as the web app. One reader of the formats, used by the indexer, the screens, the command line and the hooks; and the hooks tell the agent what an edit touches before it moves on.

## Steps

- ⬜ 1.7 Start-of-day brief from `plancia today`, with the tokens measured before and after
- ⬜ 1.8 The overview of all projects for the agent: one call with a personal token
- ⬜ 1.10 The manual for the agent (METHOD.md): where things go, IDs, what to do at the start and at the end
- ⬜ 1.12 Notes in `.plancia/inbox/` shown at the start of every session by the plugin (the CLI already lists them in `today`)
- ⬜ 1.13 `plancia publish`: indexes the commit on the remote and sends it to Plancia, for repos not on GitHub, by hand or from any CI (D24)
- ⬜ 1.22 Closing items in parallel without conflicts: two worktrees that each close a step of the same phase conflict at merge in the phase list and Status, the archive and the index row (the trial of 1.21). To decide how (B5)

## Status

- The archive is a rule of core (1.11, D25): the schema declares where done items go, a file's Status and the log, and `plancia archive` moves them on any layout. The hooks share one build of the index per repo state (1.14).
- The plugin runs on these rules through the CLI it ships (2.6, D26). A new repo is not stopped by types that have no files yet (1.16). `/source` runs on `plancia source` (1.15, D38).
- An agent knows what others changed (1.17): the edit that touches an item citing something another person changed is warned, pulled or not; `today` and the session start list those changes. An orphan ID stops the push, unless it is history, struck through or an example (1.18). `plancia init` proposes a schema from what repeats in a repo (1.9). The same hooks run in Codex and Cursor (1.19). An Obsidian vault is read as it is: wikilinks are links (1.20, D37). An ID taken twice in parallel branches stops the push (1.21, D39).
