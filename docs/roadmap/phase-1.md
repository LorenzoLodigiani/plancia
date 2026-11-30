# Phase 1 · Agent side: CLI, hooks, method

> Goal: the agent works on the same rules as the web app. One reader of the formats, used by the indexer, the screens, the command line and the hooks; and the hooks tell the agent what an edit touches before it moves on.

## Steps

- ⬜ 1.7 Start-of-day brief from `plancia today`, with the tokens measured before and after
- ⬜ 1.8 The overview of all projects for the agent: one call with a personal token
- ⬜ 1.9 `plancia init`: read an existing repo and propose its schema
- ⬜ 1.10 The manual for the agent (METHOD.md): where things go, IDs, what to do at the start and at the end
- ⬜ 1.11 The archive of done steps as a rule of core (today a hook of the plugin does it)
- ⬜ 1.12 Notes in `.plancia/inbox/` shown at the start of every session by the plugin (the CLI already lists them in `today`)
- ⬜ 1.13 `plancia publish`: indexes the commit on the remote and sends it to Plancia, for repos not on GitHub, by hand or from any CI (D24)

## Status

- One reader of the formats: the plugin's scripts read the repo through `plancia read` (D19), and its checks take lines out of format and missing tables from the indexer. A full round of hooks after an edit takes under 3 seconds on the largest linked repo.
- The plugin's own conventions (archive of done steps, to-do, registries, sources) still live in its Python scripts, tied to the template's layout: 1.11 moves the archive into core, then the rest follows (see 2.6).
