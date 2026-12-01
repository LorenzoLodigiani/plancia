# Phase 1 · Agent side: CLI, hooks, method

> Goal: the agent works on the same rules as the web app. One reader of the formats, used by the indexer, the screens, the command line and the hooks; and the hooks tell the agent what an edit touches before it moves on.

## Steps

- ⬜ 1.7 Start-of-day brief from `plancia today`, with the tokens measured before and after
- ⬜ 1.8 The overview of all projects for the agent: one call with a personal token
- ⬜ 1.10 The manual for the agent (METHOD.md): where things go, IDs, what to do at the start and at the end
- ⬜ 1.12 Notes in `.plancia/inbox/` shown at the start of every session by the plugin (the CLI already lists them in `today`)
- ⬜ 1.13 `plancia publish`: indexes the commit on the remote and sends it to Plancia, for repos not on GitHub, by hand or from any CI (D24)
- ⬜ 1.15 `plancia source`: the mechanical work of sources in the CLI (a new card, text extraction, quotes checked word for word, the index), for the plugin's `/source`
- ⬜ 1.21 Parallel agents in worktrees: tried on a clone with three branches, two agents closing a step each in the same phase conflict at merge in all four files of the method (phase list and Status, archive, index row), and two decisions written as the next free ID in two branches merge as two versions of one decision without a word. To decide: a row with the same ID and date but another title as a problem (`check`), and how closing items in parallel avoids the conflicts

## Status

- The archive is a rule of core (1.11, D25): the schema declares where each type's done items go, which heading is a file's Status and where the log is, and `plancia archive` moves them on any layout. The hooks share one build of the index per repo state (1.14).
- The plugin runs on these rules through the CLI it ships (2.6, D26). A new repo is not stopped by types that have no files yet (1.16).
- An agent knows what others changed (1.17): the edit that touches an item citing something another person changed is warned, pulled or not; `today` and the session start list those changes. An ID cited that matches no item stops the push, unless it is history, struck through or an example (1.18). `plancia init` proposes the schema of a repo from what repeats in it (1.9). The same hooks run in Codex and Cursor (1.19). An Obsidian vault is read as it is: wikilinks are links (1.20, D37).
