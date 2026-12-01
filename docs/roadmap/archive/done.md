# Done steps (archive)

> The steps ✅ taken out of the phase files, so that who opens a phase reads only what is left. One section per phase, with the title of its file: that is how Plancia keeps each step in its phase. Open it only to look for a done step (`grep` with its ID). The story is in `log/` and in the commits.

## Phase 0 · Read-only web app

- ✅ 0.1 Repo, monorepo (npm workspaces), CLAUDE.md, roadmap
- ✅ 0.2 core: schema, Markdown reading, the `lines`, `table`, `file-per-record` and `document` formats
- ✅ 0.3 core: index with the `link`, `cites`, `field`, `contains`, `supersedes` relations and diagnostics
- ✅ 0.4 Invented example workspace (`examples/demo/`) and tests
- ✅ 0.5 Read-only trial on a real repo: every task and step read, in under a second
- ✅ 0.6 The same ID repeated in the same type and file: the current row supersedes the others (D7)
- ✅ 0.7 Dedicated Supabase project, access from the CLI, sign-up off (D6)
- ✅ 0.8 Index tables with row level security per workspace, tried with PGlite and on the real project
- ✅ 0.9 API that receives the index from the Action, with the workspace token, and replaces it from scratch
- ✅ 0.10 Admin script: workspaces, users, access, tokens
- ✅ 0.11 The indexing Action: checkout of the schema's paths only, index built by core, sent compressed
- ✅ 0.12 First real indexing from GitHub Actions: 15 seconds in all
- ✅ 0.13 Web app: sign-in with email and password, proxy that protects the pages, change of password
- ✅ 0.14 Today: deadlines, what changed since yesterday, your tasks, blockers, decisions to take, progress
- ✅ 0.15 Documents: list by area with weight and citations, Markdown reader with what it cites and who cites it
- ✅ 0.16 Decisions (open, taken, superseded) and the Item card with its radius
- ✅ 0.17 Graph, filtered by type, area and kind of relation
- ✅ 0.18 Work: read-only kanban with filters and the views declared in the schema
- ✅ 0.19 Search: IDs, item titles, text of the documents, IDs cited but not resolved
- ✅ 0.20 Index page: the last indexing run and what to fix in the repo
- ✅ 0.21 Responsive layout, tried at 390 px
- ✅ 0.22 Deploy on Vercel, at every push to main
- ✅ 0.23 Interface on shadcn/ui (Base UI, Tailwind 4)
- ✅ 0.24 First real project linked: only the schema and the workflow in its repo (D11)
- ✅ 0.25 Registries: people and companies in pages of their own, cited by name (D10)
- ✅ 0.26 Overview of all projects: category, roles of the types, summary computed with the index, project picker
- ✅ 0.27 More projects linked with the configuration only, each in under 15 minutes
- ✅ 0.30 `admin link`: workspace, access and token in one command, with the secrets to set
- ✅ 0.31 `admin usage`: on how many days each user opened Plancia
- ✅ 0.32 Archived steps stay in their phase (`item.home`): Roadmap and Today count them again
- ✅ 0.33 This repo linked to its own instance: workspace, secrets and a first run
- ✅ 0.34 The local preview runs on a fresh clone with no `.env.local`, never with an admin's keys; search takes commas, parentheses and `*`
- ✅ 0.35 Every failed push on screen, redirects that work on any host, the page of a document that could not be parsed, a 400 for a malformed index

## Phase 1 · Agent side: CLI, hooks, method

- ✅ 1.1 The `plancia` command on core: today, show, radius, find, check, map, impact, in one bundled file
- ✅ 1.2 What a status means is decided by the indexer: `status_words` in the schema, `kind` on every item (D16)
- ✅ 1.3 IDs cited that match no item, as a diagnostic and in `plancia check`
- ✅ 1.4 Conformance test between core and the plugin's Python reader, on the demo and on real repos (removed with 1.6: there is one reader)
- ✅ 1.5 Radius hook after every edit, in the plugin (B2 merged on 2026-11-30)
- ✅ 1.6 The plugin's checks on the CLI (`plancia read`) instead of its Python reader; lines out of format and missing tables are diagnostics of core (D19)
- ✅ 1.9 `plancia init`: reads a repo that has no schema and proposes one for the files already there (checklists and status lines, ID tables, record folders, the log), with what the index finds with it; `--write` saves `.plancia/schema.yaml` only; the site's manual install (`npx plancia-cli init`, D33). Tried on the demo, the template and four linked repos, read only
- ✅ 1.11 The archive of done items as a rule of core: `archive`, `status_section` and `log` declared in the schema, `plancia archive`, and the `done-outside-archive` and `status-section-long` notes (D25)
- ✅ 1.13 `plancia publish`: the index of the commit on the remote (upstream, otherwise HEAD, or `--ref`), built from `git archive` with the GitHub App's `tarSource`, sent gzip-compressed to `POST /api/index` with the commits of 30 days, for repos not on GitHub, by hand or from any CI (D24). Token only from `PLANCIA_TOKEN`, HTTPS only, redirects reported; `--dry-run` sends nothing
- ✅ 1.14 The index of a repo state built once and cached in `.git/plancia/`: the hooks after an edit share it (0.85 to 0.23 seconds per call on the largest linked repo)
- ✅ 1.15 `plancia source`: the mechanical work of sources in the CLI, for the plugin's `/source` (D38): `add` checks an original (sha256, duplicates) and writes a new card with the next free ID, `text` gives the original's text by page, `check` finds every quote word for word with its page, `index` rewrites the folder's table. PDFs through `pdftotext` when installed, otherwise the text on `--text`; no library in the bundle
- ✅ 1.16 A type whose files do not exist yet does not stop a push in a new repo: `empty-source` is a note when the type's globs match nothing yet (`sources/*.md`), still a problem for a named file that is missing
- ✅ 1.17 The warning across sessions the site opens with (D33): when an edit touches an item that cites something another author changed in the last 7 days, pulled or not yet, the post-edit hook says so ("T3 cites D3, changed today by marta (open → taken)"); `plancia today` and the session start list what others changed since yesterday
- ✅ 1.18 An ID cited that matches no item stops the push, as the site shows (D33): `unresolved-citation` is a problem where the text still relies on it, a note in the log and in archives (history), when struck through (`~~B3~~`, gone on purpose) or in inline code (an example)
- ✅ 1.19 The hooks for Codex and Cursor too (D33): `plancia hook <event> --agent codex|cursor` reads their events and answers in their formats, `plancia hooks codex|cursor --write` writes `.codex/hooks.json` or `.cursor/hooks.json`, proposed by the setup. Tried with the documented events on a copy of the demo, not inside the agents themselves
- ✅ 1.20 Wikilinks are links (D37): `[[Note]]` found by name like a vault, in the index, `radius`, the graph and the documents of the web app; a note not written yet is not a broken link; `init` leaves out `.obsidian/` and `.trash/`. Tried on an invented vault and on the local preview
- ✅ 1.21 Parallel agents in worktrees, tried on a clone with three branches: closing steps of one phase in two branches conflicts in the four files of the method (1.22), and a decision ID taken in two branches merged as two versions of one decision. Now two rows with the same ID and date but another title are a problem (`same-id-same-date`, D39): none on the linked repos, D18 here became one row
- ✅ 1.22 Closing items in parallel without conflicts (D40): in a linked worktree `plancia close <ID> --note` writes `.plancia/closing/<branch>.md`, the hooks archive nothing and point out an item marked done by hand, the index counts it as done; on the main checkout the session start lists what waits and `plancia closing --write` sets the statuses and archives. Tried on a clone: two worktrees closing 1.7 and 1.8 merged without a conflict, applied with `check` clean
- ✅ 1.23 The post-edit hook moves done items only for the types whose schema asks (`auto_archive`, D43); otherwise it reports them and `done-outside-archive` is a note
- ✅ 1.24 `plancia archive` never loses content: two items with the same ID, a failed write, a code block at the end of an item, a section of the archive edited by hand, a path like `./done.md`, CRLF files
- ✅ 1.25 The stop hook asks for no log when the schema declares none
- ✅ 1.26 One file never stops the index: a status named like a property of objects, front matter values that are not text, very long lines become diagnostics
- ✅ 1.27 `today` counts days on the local clock, like the session start; a superseded decision is no longer to decide
- ✅ 1.28 Writes that never lose a line, from the review run again: the archive read from disk even when the schema excludes its folder, `close` writing the archive first and on CRLF files, items indented under a plain bullet, files that cannot be parsed in `init`, `archive` and `close`, NUL bytes, a sharper check of slow patterns
- ✅ 1.29 `plancia ids`: lists the items that have no ID and the ID each would get; `--write` adds them, after the person's yes. The setup uses it instead of writing IDs by hand
- ✅ 1.30 The rows and counts of an index (where each phase stands, how many steps are open) come from the items, by code: the agent no longer writes them
- ✅ 1.31 The skeleton of a log entry from git and the items closed in the session: the agent writes only the text

## Phase 2 · Open source release

- ✅ 2.1 English: core, Action, database, web app, admin script (D12)
- ✅ 2.2 CI: types, tests, web build, and the Action bundle in step with its source
- ✅ 2.3 Version of the index format, checked by the API
- ✅ 2.4 Documentation in English: everything public is in English; the context and the review, in Italian, are private (D31)
- ✅ 2.5 Coordinated deploy of the English version: migrations, merge to main, time zone, every project indexed again
- ✅ 2.6 Plugin and template inside this repo (`plugin/`, `template/`), in English (D14); the plugin's hooks are commands of the CLI, with no Python (D26)
- ✅ 2.7 The repo made public with a history of its own (D30): real projects and people taken out of code, documents and every past commit, each version of each file checked for private documents and secrets; public since 2026-12-01, with private vulnerability reporting, secret scanning with push protection, Dependabot, only GitHub's own actions, and a protected `main`
- ✅ 2.8 A tagged release: `plancia-cli` on npm with the `plancia` command, the plugin, a CHANGELOG generated by the rule of 2.28: `plancia-cli` 0.3.2 on npm (D35), the plugin at the same version, the tag `v0.3.2` on 0ed4818 (the commit npm records) and the GitHub Release "Plancia 0.3.2", which links `CHANGELOG.md` from `npm run changelog`
- ✅ 2.11 The name stays Plancia, `@plancia/*` on npm; the logo changes (D18)
- ✅ 2.13 Landing page of the release, in English and Italian, light and dark, with `setup.md` and `llms.txt` for agents: static files in `site/`, served at https://plancia.xyz and deployed at every push
- ✅ 2.14 Linking a GitHub repo is installing the GitHub App: the web app indexes every push to the workspace's branch by itself (`/api/github`), and "Index now" does the first run (D24)
- ✅ 2.15 The web app creates its own GitHub App from `/setup/github` (manifest flow), keys in `github_app`; `plancia-app` created and installed on every linked repo
- ✅ 2.16 Indexing moved from a GitHub Action in each linked repo to the GitHub App: no workflow and no secret of Plancia's left in a linked repo, only its schema (D21)
- ✅ 2.17 Documentation for users: getting started, the schema reference, self-hosting (Supabase project, migrations, Vercel, environment, admin script) with a deploy button; who installs what (D29). Written in `guide/`, served at https://plancia.xyz/docs and raw at `/docs/<page>.md`; self-hosting tried from zero on 2026-12-01 (a new Supabase project, the Deploy button, the first admin, the GitHub App, Index now and a push indexed), and the guide fixed where it stumbled
- ✅ 2.18 Community files: CI on pull requests, issue and PR templates, CONTRIBUTING, CODE_OF_CONDUCT, SECURITY. Reports go to hello@plancia.xyz, forwarded at Porkbun, and to GitHub's private vulnerability reporting, on since the repo is public
- ✅ 2.19 The plugin installs with `/plugin marketplace add LorenzoLodigiani/plancia` and `/plugin install plancia@plancia`: tried from GitHub on a clean Claude Code config (0.3.2, 7 skills, 2 agents, 4 hooks, about 1k tokens always on), then a session on a copy of the demo: `plancia` on the path, the session brief, the radius and the archive after an edit
- ✅ 2.21 Linear and Notion through their MCP servers, mirrored as read-only Markdown snapshots in `.plancia/mirror/` and indexed like any type, as the site shows (D33): `plancia mirror <tool>` writes them from the agent's JSON, `/mirror` in the plugin, `init` proposes their type, the demo mirrors both, /docs/mirrors (D36)
- ✅ 2.22 New logo: the window p, in the web app (favicon and headers), the landing and the video (D18)
- ✅ 2.27 Analytics on the site, without cookies and without a banner: Umami Cloud on the landing and the docs, only on plancia.xyz; clicks on the GitHub button (`github`) and on "Set it up" (`setup`) as events (D28)
- ✅ 2.28 A changelog page on the site that nobody writes (D27): https://plancia.xyz/changelog, built at every deploy from `plancia changelog --json` on the full history; `plancia changelog` prints the same (text, `--md`, `--json`)
- ✅ 2.29 The site, `setup.md` and the docs say self-hosted wherever they speak of the web app and the GitHub App: the team's own Vercel and Supabase, the App created from its own instance (D32)
- ✅ 2.30 The guide says where Plancia runs (`guide/where-it-runs.md`): what each part needs, Claude Code on every surface and in the cloud, Codex and Cursor, Obsidian, parallel worktrees; the cloud behaviour of the plugin's hooks is marked as not tried
- ✅ 2.31 The web app on hosts other than Vercel (D41): `apps/web/Dockerfile` and "Other hosts" in `guide/self-hosting.md`, which says what is tried and what is not; the image tried in a local container against a local Supabase: sign-in, the pages, `POST /api/index` and the webhook's work after its answer
- ✅ 2.32 The plugin as it ships: the skills' commands work in zsh, the template is recognized by a marker of its own, the bundle carries the licences of what it contains, one minimum Node version declared and tried
- ✅ 2.33 The documents promise only what exists: `plancia publish` is coming (1.13), the hooks of Codex and Cursor are not tried inside those agents yet, `init` in the manual install, a command to get the template, the version, outdated phrases, one prefix for sources, the changelog in English, the demo outside this repo's history, `CLAUDE.md` without what only the maintainer needs
- ✅ 2.34 The public message: what the benchmark measures (the layout with IDs, not the command), who Plancia is for and who not, read-only from the web today, what is left if Plancia stops, real screens, the hosting plans checked against their terms
- ✅ 2.35 After the launch: the low findings of the pre-launch review (core and CLI edge cases, cookies, locks, limits, pagination)
- ✅ 2.36 Release 0.5.0: the fixes of the pre-launch review on npm and in the plugin, which only updates when its version changes; the licence files with the plugin and the package
- ✅ 2.37 The pages after the review run again: who it is for first, what each part is worth today and how tried it is, the cost of hosting it for a company, the changelog without the operations diary
- ✅ 2.38 The benchmark's headline from the clean runs, with the dispersion of the sessions and the tool calls of every run published
- ✅ 2.39 The pages say what Plancia gives, in plain words (D44): the reasons to use it first, plain code where AI is not needed, the web app as the full picture while agents work, the benchmark as what the method saves; no hosting plans, no defensive comparisons, no private projects; mirrors moved to experimental, chosen on purpose in the setup (D45)
- ✅ 2.40 The public changelog starts at the launch (D46): the site's page and `CHANGELOG.md` read the day from `config.changelogSince`, with no links to commits
- ✅ 2.41 The plugin in the guide, one page each: the four hooks and every skill (`guide/hooks.md`, `guide/skill-*.md`), in a sidebar group of its own; the landing without the real screens (they are in the README) and the plain-code section moved to the README, with why it matters
- ✅ 2.42 Release 0.6.0: `plancia ids`, `rollup`, `log` and `publish` (experimental) on npm and in the plugin, with the skills that use them; tag `v0.6.0` and its GitHub Release

## Phase 4 · Dashboard

- ✅ 4.7 History of an item: the versions linked by `supersedes`, declared on the newer or on the older item, with what each version brought, in `plancia show` and on the item page (D23)
