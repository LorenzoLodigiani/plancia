# Phase 1 · Agent side: CLI, hooks, method

> Goal: the agent works on the same rules as the web app. One reader of the formats, used by the indexer, the screens, the command line and the hooks; and the hooks tell the agent what an edit touches before it moves on.

## Steps

- ⬜ 1.7 Start-of-day brief from `plancia today`, with the tokens measured before and after
- ⬜ 1.8 The overview of all projects for the agent: one call with a personal token
- ⬜ 1.9 `plancia init`: read an existing repo and propose its schema; the site gives it as the manual install (`npx @plancia/cli init`, D33)
- ⬜ 1.10 The manual for the agent (METHOD.md): where things go, IDs, what to do at the start and at the end
- ⬜ 1.12 Notes in `.plancia/inbox/` shown at the start of every session by the plugin (the CLI already lists them in `today`)
- ⬜ 1.13 `plancia publish`: indexes the commit on the remote and sends it to Plancia, for repos not on GitHub, by hand or from any CI (D24)
- ⬜ 1.15 `plancia source`: the mechanical work of sources in the CLI (a new card, text extraction, quotes checked word for word, the index), for the plugin's `/source`
- ⬜ 1.17 The warning across sessions the site opens with (D33): when an edit touches an item that cites something another author changed recently, the post-edit hook says so ("T3 cites D3, changed today by marta: review T3"), and `plancia today` lists what others changed among the items yours cite
- ⬜ 1.18 An ID cited that no longer matches any item stops the push, as the site shows (D33): `unresolved-citation` becomes a problem in `check`, with a way to cite IDs closed and gone on purpose
- ⬜ 1.19 The hooks for Cursor and Codex too (D33): the same `plancia hook` commands in their hook formats, proposed by the setup, so the site's "every agent" holds beyond Claude Code

## Status

- The archive is a rule of core (1.11, D25): the schema declares where each type's done items go, which heading is a file's Status and where the log is, and `plancia archive` moves them on any layout. The hooks share one build of the index per repo state (1.14).
- The plugin runs on these rules through the CLI it ships (2.6, D26). A new repo is not stopped by types that have no files yet (1.16).
- What the site shows and the agent side lacks is in steps (D33): `init` (1.9), the warning across sessions (1.17), the orphan ID that stops a push (1.18), hooks for Cursor and Codex (1.19).
