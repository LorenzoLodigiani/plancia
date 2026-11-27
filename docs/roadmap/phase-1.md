# Phase 1 · Agent side: CLI, hooks, method

> Goal: the agent works on the same rules as the web app. One reader of the formats, used by the indexer, the screens, the command line and the hooks; and the hooks tell the agent what an edit touches before it moves on.

## Steps

- 🟡 1.5 Radius hook after every edit, in the plugin (written and tried on a copy of a real repo; waits for B2)
- ⬜ 1.6 The plugin's checks on `plancia check`, in place of its Python reader (D19, B3)
- ⬜ 1.7 Start-of-day brief from `plancia today`, with the tokens measured before and after
- ⬜ 1.8 The overview of all projects for the agent: one call with a personal token
- ⬜ 1.9 `plancia init`: read an existing repo and propose its schema
- ⬜ 1.10 The manual for the agent (METHOD.md): where things go, IDs, what to do at the start and at the end
- ⬜ 1.11 The archive of done steps as a rule of core (today a hook of the plugin does it)
- ⬜ 1.12 Notes in `.plancia/inbox/` shown at the start of every session by the plugin (the CLI already lists them in `today`)

## Status

- The CLI reads the working folder, uncommitted changes included, in about a second on the largest linked repo.
- The two readers (core and the plugin's Python) give the same items on the demo and on five real repos: `packages/cli/test/conformance.test.ts` keeps it so.
- Blocked on B2 and B3 for everything that changes the plugin.
