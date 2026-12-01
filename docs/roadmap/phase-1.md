# Phase 1 · Agent side: CLI, hooks, method

> Goal: the agent works on the same rules as the web app. One reader of the formats, used by the indexer, the screens, the command line and the hooks; and the hooks tell the agent what an edit touches before it moves on.

## Steps

- ⬜ 1.7 Start-of-day brief from `plancia today`, with the tokens measured before and after
- ⬜ 1.8 The overview of all projects for the agent: one call with a personal token
- ⬜ 1.10 The manual for the agent (METHOD.md): where things go, IDs, what to do at the start and at the end
- ⬜ 1.12 Notes in `.plancia/inbox/` shown at the start of every session by the plugin (the CLI already lists them in `today`)
- ⬜ 1.13 `plancia publish`: indexes the commit on the remote and sends it to Plancia, for repos not on GitHub, by hand or from any CI (D24)
- ⬜ 1.26 One file never stops the index: a status named like a property of objects, front matter values that are not text, very long lines become diagnostics
- ⬜ 1.27 `today` counts days on the local clock, like the session start; a superseded decision is no longer to decide

## Status

- The archive is a rule of core (1.11, D25): the schema declares where done items go, a file's Status and the log, and `plancia archive` moves them on any layout without losing a line (1.24); the hook moves them only where the schema says `auto_archive` (1.23, D43), and asks for a log only where there is one (1.25). The hooks share one build of the index per repo state (1.14).
- The plugin runs on these rules through the CLI it ships (2.6, D26). A new repo is not stopped by types that have no files yet (1.16). `/source` runs on `plancia source` (1.15, D38).
- An agent knows what others changed (1.17): the edit that touches an item citing something another person changed is warned, pulled or not; `today` and the session start list those changes. An orphan ID stops the push, unless it is history, struck through or an example (1.18). `plancia init` proposes a schema from what repeats in a repo (1.9). The same hooks run in Codex and Cursor (1.19). An Obsidian vault is read as it is: wikilinks are links (1.20, D37). An ID taken twice in parallel branches stops the push (1.21, D39); in a parallel worktree items close in a file of the branch and are applied on the main checkout, so the merge is clean (1.22, D40).
