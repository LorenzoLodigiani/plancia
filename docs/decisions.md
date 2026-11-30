# Decisions

> One row per decision. A decision that changes is not rewritten: a new row with the same ID is added under "Decisions open" or "Decisions taken", and Plancia shows the old one as superseded. Why and how in detail: [project-context.md](project-context.md) for the first ones, the log of the day for the others.

## Decisions taken

| ID | Date | Decision | Why |
|---|---|---|---|
| D1 | 2026-11-13 | The linked repo is the source of truth; the database is an index that can be rebuilt from scratch at any time | The agent works on files; two truths would drift apart |
| D2 | 2026-11-13 | Documents are read-only from the interface; only structured fields are edited | Prose is written by the agent, who can merge changes and answers for the sources |
| D3 | 2026-11-13 | Agnostic: nothing of a real project in code, tests, examples or defaults; everything specific is in the project's `.plancia/schema.yaml` | It costs little more and lets a new project be linked without touching the code |
| D4 | 2026-11-13 | One implementation: reading the formats, indexing and editing live only in `packages/core` | Two versions of the same rule end up disagreeing |
| D5 | 2026-11-13 | One stack: Next.js on Vercel, Supabase in the EU, GitHub and GitHub Actions; external services only as integrations | Fewer parts to keep alive |
| D6 | 2026-11-13 | A dedicated Supabase project on its own account, reached from the CLI with a token loaded per command | The free plan of the main account was full, and the two must not mix |
| D7 | 2026-11-13 | The same ID repeated in the same type and file: the most recent row is current, the others are superseded by it | Decisions get reopened; their citations must lead to the current row |
| D8 | 2026-11-14 | Everything has an ID: items that lack one get it written in their repo, with the commit shown first | Editing from the web needs a stable identity |
| D9 | 2026-11-14 | Integrations (mail, call transcripts) inside the web app, not only through the agent; Plancia can become CRM and pipeline. Every outcome is a commit in the repo | Seeing and matching what arrives should not need a session |
| D10 | 2026-11-14 | People and companies in pages of their own, linked to everything; history as a contributions calendar | The registries are what is looked up most |
| D11 | 2026-11-14 | A linked repo stays as it is: only the schema and the workflow are added, and any other write is declared and approved first | The projects come first; Plancia must not change how they work |
| D12 | 2026-11-24 | Everything in English: code, schema, CLI, documentation. Italian schema keys stay accepted | To publish it; linked repos must not break |
| D13 | 2026-11-24 | Apache 2.0 licence | To let it circulate as much as possible |
| D14 | 2026-11-24 | One repo: the plugin and the template join this monorepo | One place for the method and the code that reads it |
| D15 | 2026-11-24 | Proactivity is a pillar: at every change the agent updates roadmap, to-do and linked documents by itself, and mechanical checks make sure it did | It is what makes the method hold over months |
| D16 | 2026-11-27 | What a status means is decided once, by the indexer: built-in words plus the project's `status_words`; the screens read `kind` | The meaning was written by hand in four places and two languages |
| D17 | 2026-11-27 | Every claim about tokens rests on the numbers of the benchmark in `bench/` | The thesis must be defensible |
| D22 | 2026-11-27 | What people read is in English or Italian: the web app, the `plancia` command and its hook. The web app remembers the choice per browser (cookie), with the browser's language as default; the CLI follows `PLANCIA_LANG` or the system's language; English when neither is Italian. Code, documents, the index and commands stay in English (D12) | The people who use it today work in Italian; the open source release needs English |
| D23 | 2026-11-30 | An item's history is derived, never written: the versions linked by `supersedes`, which can be declared on the newer item (`supersedes`) or on the older one (`superseded_by`). Each version shows what it cites that the one before did not. Changes that overwrite a line (a status, a due date) stay in git and are not part of it | A timeline kept by hand would be one more file to keep true; the repo already keeps the old versions of what matters (reopened decisions, superseded sources) |
| D18 | 2026-11-30 | The name stays Plancia; the npm packages are `@plancia/*` (`plancia` alone is taken). The logo changes: four coloured squares recall Microsoft | Lorenzo, on the draft of the landing page |
| D19 | 2026-11-30 | The hooks may need Node. The plugin's scripts read the formats through the CLI (`plancia read`), never with a reader of their own; without Node the checks that need the items are skipped with a message | One reader of the formats (D4); Node is common where coding agents run |
| D24 | 2026-11-30 | A GitHub repo is linked by installing the Plancia GitHub App on it: at every push to the workspace's branch the web app downloads that commit and indexes it itself, taking the commits from the push. No workflow and no secret in the linked repo; the same App writes the edits of phase 3. Whoever hosts their own Plancia creates the App from the web app in a few clicks. A repo not on GitHub uses `plancia publish`, by hand or from any CI. The Action stays until the linked repos have moved to the App, then it goes | One thing to install instead of a workflow, two secrets and later an App too; nothing written in the linked repo (D11); people who adopt the open source version must not need to understand the plumbing. A hosted offer, if it comes, gets its own answer |
| D18 | 2026-11-30 | The name stays Plancia; the npm packages are `@plancia/*`. The mark is the "window": a lowercase p whose bowl is the window of a ship's bridge, the sea in its lower half; monochrome, the four status colours stay in the interface | Chosen among four directions (rotta, scafo, finestra, telegrafo): the most legible at 16 px and the closest to the square geometry of the app |
| D25 | 2026-11-30 | The conventions of the method are declared in the schema: `archive` per type (where done items move), `status_section` and `status_max_kb` (the Status of a file and its limit), `log` (where the daily log is). Core applies the archive and reports done items left outside it, so `check` fails until they move. The plugin keeps no rule of its own about the layout | Archive, log and checks must hold on any structure, not only the template's; one implementation (D4) |
| D26 | 2026-11-30 | The plugin needs only Node: its hooks are commands of the CLI it ships (`plancia hook session-start`, `post-edit`, `pre-push`, `stop`), which read one cached index and apply core's rules; no Python. Plugin (`plugin/`) and template (`template/`) are in English and generic; the template follows the layout of `examples/demo` and declares the method's conventions in its schema (D25). The old `os-plugin` keeps serving the linked projects until they move (2.25) | One runtime and one reader for whoever installs it; the Python scripts were a second implementation of rules that core now has (D4) |
| D21 | 2026-11-30 | The repos that carried the Plancia workflow without a workspace lose it, like every other repo: the GitHub App replaces the Action (D24), and a repo joins Plancia by installing the App | Their runs only skipped with a warning; the Action is retired |

## Decisions open

| ID | Question | Options |
|---|---|---|
| D20 | Hosting plans when a company exists | Stay on the free plans · Vercel Pro and a paid database |
