# Architecture

How Plancia works, for who changes it. The rules that do not change are in [CLAUDE.md](../CLAUDE.md).

```
Claude Code ── works on the files ──▶ local repo ── push ──┐
     ▲                                                     ▼
     │ plancia (CLI, hooks)                GitHub: the truth ── webhook at every push ──▶ web app's GitHub App:
     │ same core, local files                                                        downloads the commit, indexes it
                                                                                     ▼
Web app ◀──────────────── reads: fast, with filters and graph ◀──────────── database: the index
```

## The schema

Everything specific to a project is in its `.plancia/schema.yaml`, validated by `packages/core/src/schema.ts` (zod; regular expressions are compiled with the `u` flag when possible, so `.` takes a whole emoji). The annotated example is [examples/demo/.plancia/schema.yaml](../examples/demo/.plancia/schema.yaml).

| Key | What |
|---|---|
| `project`, `category` | The name, and a free text that groups projects in the overview |
| `index`, `exclude` | Globs of what is read. Only Markdown is indexed; excluded folders are not even visited |
| `areas` | Names for parts of the repo ("business", "product"), by glob |
| `types` | The kinds of items: where they are (`source`) and how to read them (`format`) |
| `citable_ids` | The regular expression of the IDs that count as a citation when written in the text |
| `status_words` | The project's own status names: which count as `done`, `in_progress`, `blocked`, `open` |
| `views` | Screens declared by the project: `kanban`, `roadmap`, `registry` |
| `log` | Where the log of a day goes, with `YYYY`, `MM`, `DD` for the date (`log/YYYY-MM-DD.md`); `logPath()` and `logDate()` in core |

Four formats:

| Format | Reads | Example |
|---|---|---|
| `lines` | One item per line that matches `pattern`, a regular expression with named groups (`id`, `status`, `title`, any other field). Indented lines below belong to the item | `- [~] **T5 · Align the deck** — owner: Ana · due: 2026-11-26` |
| `table` | One item per row. `sections` keeps only the tables under those headings and gives their status; `tables`, `title_column`, `status_from` say which tables and columns; the ID is in the first cell or at the start of another | A table of decisions under "Decisions taken" |
| `file-per-record` | One item per file, fields from the YAML front matter | One file per person |
| `document` | No items: it only gives the type to the file | Logs |

A type can also declare: `label` and `plural` (its name on screen), `statuses` (from the raw value, like `~`, to the name), `role` (`task`, `decision` or `blocker`: what the screens treat it as, whatever it is called), `registry: true` (people, companies: the ID comes from the title when missing, rows with the same ID in different files are one item, and the title is cited by name in the text).

**Conventions a type can declare**, so that the method's rules hold on any layout, not only the template's:

- `archive` (`lines`): one file where done items go, each with its sub-items, under a heading equal to the title of the file it left (without a trailing status like `— 🟡`). The archive is read as a source of the type even when `source` does not list it, and `home` keeps every archived item in its phase. A done item still outside it is `done-outside-archive`: a problem when the type has `auto_archive: true` (the post-edit hook moves its items by itself), a note otherwise. Archiving never drops content: items keep their code blocks, two items with one ID both move, what a section of the archive holds is left in place and each new item goes after the one before it by ID, the archive is written before the files that lose lines, and every file keeps its line endings; an archive the file list does not show (an excluded folder, another case or form of accents on disk) is read, never written anew, an item nested under a plain bullet loses that indentation, and a done item that takes open sub-items with it is said. `plancia archive` shows what would move, `--write` moves it (`planArchive()` in `packages/core/src/archive.ts`: a new section in the order of the files, relative links rewritten for the new folder). It is a file of the repo: `..`, an absolute path or `.git/` is a schema error, and the CLI writes only through `writeInside`/`applyInside` (core's `local-source.ts`), which also refuse a symbolic link on the way and check every path of a plan before the first write.
- `status_section`: the heading (or headings) of the section that says where a file of the type stands; `status_max_kb` the size beyond which it is reported (`status-section-long`): it is rewritten, not lengthened.

Schemas written with the earlier Italian keys (`tipi`, `fonte`, `formato: righe`, `archivio`, `sezione_stato`, `diario`…) are accepted as they are.

## The index

`buildIndex(source, schema)` in `packages/core/src/build.ts` reads the repo through a `Source` (local disk, memory, a git checkout) and returns the whole index, always from scratch:

- **Documents**: path, area, title, headings, an estimate of the tokens to read it, the content.
- **Items**: `key` (`<type>:<id>`; `<type>:<path>` for a record without ID; `<type>:<path>#<line>` otherwise, which changes with the file), status, fields, file and lines, the `section` above it, and:
  - `kind`: what the status means (`done`, `inProgress`, `blocked`, `open`, `todo`), from `status_words` and the built-in English and Italian words; a status that starts with one of them and goes on ("superseded by D22", "done: 2026-03-14") has that word's kind. The screens colour and count by `kind`, never by the name;
  - `home`: the file the item belongs to when it sits elsewhere. A done step moved to an archive, under a heading equal to the title of its phase file, stays in that phase;
  - `elsewhere`: for a registry item, its rows in the other files.
- **Relations**, never written by hand: `link` (a Markdown link), `cites` (an ID or a registry name in the text; from the innermost item that contains the line, otherwise from the document), `field` (a front-matter field that points to an item), `contains` (document → item, item → sub-item), `supersedes` (declared in a field, or derived when an ID is repeated). An ID that matches no item, or more than one, becomes `id:<ID>` with `resolved: false`.
- **Diagnostics**: `broken-link`, `ambiguous-id`, `duplicate-id`, `empty-source` (a named file that is missing; a glob that matches nothing yet, like `sources/*.md` in a new repo, is only a note), `source-not-indexed`, `invalid-yaml`, `file-not-read` (a file the parser or a format could not read, a line nested thousands of times for instance: indexed as a document without items, and the rest of the index goes on), `line-out-of-format` (a line that looks like an item of a `lines` type but matches no pattern of its file), `table-not-found` (a `table` type whose files have no table under its headings), `done-outside-archive`, `status-section-long` (problems); `superseded-id`, `item-without-id`, `registry-merged` (notes). `ids-outside-types`: a table no type reads that starts its rows with IDs, some unknown (known problems D1, D2… next to decisions D1, D2…); a problem when some of them are also items of a type, since citations meant for the row lead there, otherwise a note. A table whose IDs all match items is a summary and is left alone. `unresolved-citation` is a problem where the text still relies on the ID, and a note when every citation is history (the log, an archive), struck through (`~~B3~~`, gone on purpose) or in inline code (an example).
- **Summary**, for the overview of all projects: statuses by type, blockers, deadlines, open decisions.
- `format`: the version of the index format (`INDEX_FORMAT`). The API refuses a version it does not know.

The same ID twice in the same type and file (a decision taken and then reopened): the row with the most recent date is current if all have one, otherwise the last; the others get the key `<type>:<id>@<path>#<line>` and a derived `supersedes`. Across files it stays ambiguous.

Other modules of core: `markdown.ts` (mdast + GFM: front matter, headings, links, tables, and the lines with code blocks emptied but line numbers kept), `formats.ts` (the four formats), `conventions.ts` (roles, status kinds, due dates; no Node imports, so client components can use it), `query.ts` (the `field~text` filter of views and of `plancia find`), `summary.ts`, `history.ts` (the versions of an item), `changelog.ts` (what closed and when, below), `git.ts` (recent commits, and the history of the item files for the changelog), `report.ts` (the text printed by `inspect`).

## The database

Supabase, schema only in `supabase/migrations/`. Tables: `workspace` (a repo and a branch), `github_app` (the instance's GitHub App, secrets read only by the server), `profile`, `access`, `indexing_token` (the SHA-256 of the token), `indexing` (one row per run, the last 20 kept, with diagnostics, views, labels, roles and summary), `document`, `item`, `relation`, `commit_log` (90 days), `visit`.

- Users read only the workspaces in `access` (row level security through `internal.has_access()`); there is no write policy: only the server writes, with the secret key.
- `replace_index()` deletes and inserts the index of a workspace in one transaction, under a lock per workspace so two pushes never interleave (commits are added), and clears the workspace's `index_error`: why the last push was not indexed (a schema that does not parse, an index refused), written by the webhook and shown on the screen of the index; `verify_token()` gives the workspace of a token.
- `record_visit()` counts, per user and day, the entries into a workspace and into the overview. `admin usage` reads it: it is the number behind "is it used?".
- The tests (`apps/web/test/database.test.ts`) run the real migrations on PGlite, starting without privileges on purpose.

## The web app

Next.js 16 in `apps/web`. `proxy.ts` refreshes the session and sends who is not signed in to `/sign-in` (outside: `/api/index`). `lib/supabase.ts` gives the client with the user's session and `requireSession()`; the secret key is used only in `lib/supabase-service.ts`.

- `/` is the **overview** of all the user's projects, by category, from the summary of the last run and the recent commits; never from the items.
- `/w/[id]/` are the screens of a project: Today, Work (kanban, with the schema's kanban views as tabs), Roadmap (the `roadmap` view: phases, groups, the radius of a step), Decisions, Registries (one page per `registry` view), Documents (list and reader), Graph, Search, Index (the last run and what to fix), Item (`?k=<key>`, with its radius).
- Pages read only through `dataSource()` (`lib/data.ts`), which has two implementations with the same shape: Supabase, and a JSON file written by `npm run inspect -- --json` (`PLANCIA_PREVIEW`, never active in production). The preview needs no keys: it creates no Supabase client, its user is not an administrator, and `serviceClient()` refuses to run there even when `.env.local` has the secret key. Search on Supabase goes through `ilikeAny()` (`lib/search.ts`): the value in double quotes, LIKE's wildcards escaped. Pure calculations are in `lib/view.ts`, `work.ts`, `today.ts`, `roadmap.ts`, `registry.ts`, `documents.ts`, `graph.ts`, `overview.ts`, each with its tests.
- **Language**: every text on screen is in `lib/i18n/en.ts` and `it.ts`, with the same keys (the type checks it, and a test). The language is the `plancia-lang` cookie (the EN/IT switch in the sidebar, the header and the sign-in page), otherwise the browser's `Accept-Language`, otherwise English. Server components call `getText()` (`lib/lang.ts`), client components `useText()`. Dates and numbers follow the language. Diagnostics carry their `params`, so `diagnosticText()` in core says them in either language; indexes built before keep their English text.
- `POST /api/index` is `lib/receive.ts`, for an index built elsewhere (`plancia publish`): token, gzip, a check of the shape and of the format version, then `replace_index()`. The database is behind the `Store` interface, so the tests run it on PGlite.

## The CLI

`packages/cli` is the `plancia` command: the same index, built on the working folder (uncommitted changes included), with no network except `publish`. `npm run plancia -- <command>` here; `npm run build:cli` bundles it into one file, `dist/plancia.mjs`, which the plugin ships and its hooks call, and writes `THIRD-PARTY-NOTICES.md` from the build's metafile (the licences of the packages inside, `scripts/notices.mjs`). CI runs the bundle on Node 20 and 22, the oldest it declares.

| Command | Answers |
|---|---|
| `today [--owner <text>] [--days 14]` | What is due, blocked, to decide and in progress; the notes in the inbox; commits since yesterday |
| `show <ID \| path>` | An item with its fields, its lines and who cites it; or a document |
| `radius <ID \| path>` | Everything that cites it, with file and line |
| `find [<type>] [--where "field~text"] [--fields a,b] [--open]` | A type as a table |
| `check [--file <path>] [--all]` | Problems and notes of the indexer; exit 1 when there are problems |
| `read` | The index as JSON for other tools: schema, files per type, items with fields, diagnostics |
| `archive [--write] [--json]` | The done items that leave their file for the type's `archive`; `--write` moves them, `--json` for tools |
| `ids [<type>] [--prefix <text>] [--write] [--json]` | IDs for the items that have none: core's `ids.ts` takes the prefix of the file's IDs (or the type's, or the schema's), the next number no item and no citation uses, and writes the ID where a line of the type writes it; the new line must read back as the same item with that ID |
| `rollup [--write]` | Rollups: the blocks between `<!-- plancia:rollup <type> -->` and `<!-- /plancia:rollup -->` rewritten from the items by core's `rollup.ts`, one row per file of the type; the post-edit hook, `close`, `closing --write`, `archive --write` and `ids --write` rewrite them too, and the index notes a stale one (`rollup-stale`) |
| `log [--since HH:MM] [--write]` | The skeleton of today's log entry: the author's commits since the last entry, each with the items it closed (core's `closedBetween` on the versions of its files), the items closed and the files not committed; what the log cites already is left out |
| `handoff [--to <name>] [--write]`, `handoff search <session> <words> \| --entry <n>` | The note for the next session (below) |
| `init [--write] [--force] [--json]` | The schema proposed for a repo that has none, with what the index finds with it; `--write` saves it as `.plancia/schema.yaml`, the only file it writes |
| `publish [--ref <rev>] [--url <address>] [--dry-run]` | The index of a commit sent to `POST /api/index` (`publish.ts`; experimental), for a repo not on GitHub: the branch's upstream by default, otherwise HEAD. The files come from `git archive` and core reads them with the same `tarSource` as the GitHub App, so both ways give the same index; the commits of the last 30 days go with it. The token is read only from `PLANCIA_TOKEN`; HTTPS only, except to localhost; a redirect is reported, not followed |
| `changelog [--since YYYY-MM-DD] [--json \| --md]` | The tasks closed and the decisions taken, by date; `--md` for a CHANGELOG, `--json` for the site |
| `map` | The repo with the cost in tokens of every part |
| `impact <path>` | What an edit to the file touches elsewhere |
| `source [add <file>... \| text <ID \| file> \| check [<ID>...] \| index] [--write] [--json]` | The mechanical work of sources: a new card, the original's text by page, quotes checked word for word, the index of the folder |
| `hook <event> [--agent claude\|codex\|cursor]` | The plugin's hooks (below): the event on stdin, the answer in the agent's format |
| `hooks <codex \| cursor> [--write]` | The same hooks as Codex's `.codex/hooks.json` or Cursor's `.cursor/hooks.json`, merged into an existing file |

`impact` compares the file with its last commit: for every item whose status changed, or that disappeared, it lists who cites it outside the file; then the IDs the file cites that match no item, and the file's broken links and duplicate IDs. As a hook it says each thing once per file and state, and nothing when there is nothing to say or the repo has no schema.

**Changes by others**. `recentChanges` (core's `git.ts`) gives the commits of the last days that touched the item files, on the branch and on its upstream not pulled yet (as of the last fetch), each file before and after; the first commit of a repo is not a change. `itemChanges` reads both versions with the schema and keeps what changed in an item: status, title or fields, new or removed; moving to the archive is not a change. "Others" are the authors other than `git config user.name`. `impact` then warns when the edit touched an item (new, or different from the last commit) that cites an item someone else changed in the last 7 days: "T3 cites D3, changed today by marta (open → taken), not pulled yet: git pull first". `today` lists what others changed since yesterday, and `session-start` says it in one line.

**Init**. `proposeSchema` (core's `init.ts`) reads the files git would commit (ignored folders that hold Markdown are excluded) and looks for what repeats: lines with a checkbox or a status emoji (grouped by numbered names, `phase-*.md`, and by the same file in sibling folders; a done-items file next to a roadmap becomes its archive; the ID, owner and due date read when most lines have them), tables whose first column is an ID (one type per prefix, split when two files use the same IDs for different things; sections become statuses), folders of files whose front matter has an ID or a status (folders that mostly agree are one type), a folder of daily logs. `citable_ids` takes the prefixes of tasks, decisions and blockers. It is a draft: the agent or the person adjusts it, then `plancia check`.

**Changelog**. Nobody writes it: `fileHistory` (core's `git.ts`) gives every commit of the branch that touched the files of the task and decision types, oldest first, with those files as the commit left them (one `git log`, one `git cat-file --batch`; merges count once, `--first-parent`). `closings` reads each version with the type's own format and notes the commit where an item enters the done ones: moving to the archive does not change it, reopening and closing again takes the later date. A decision keeps the date written on its row. An item that first appears already done, in a file the commit creates, gets no date: it was closed where the schema did not read (a restructured roadmap, an older format, a shallow clone). On this repo the whole history takes about a second.

**Cache.** The index of a state is built once: the key is the list of files with their size and time, the schema, the build of the command and the day. It is kept in `.git/plancia/index-cache` (never in the working tree), so the hooks that run after one edit share it: `read` on the largest linked repo goes from 0.85 to 0.23 seconds. `PLANCIA_NO_CACHE=1` turns it off.

**Language**: the answers, the hook included, are in `PLANCIA_LANG` (`en` or `it`), otherwise in the language of the system (the locale, or on macOS the system setting), otherwise in English. Commands, options and IDs do not change.

**Notes for the agent.** A Markdown file in `.plancia/inbox/` is a note left for the agent (optional front matter, then the text). `plancia today` lists them first. The agent does what the note asks, or turns it into a step, and deletes the file in the same commit.

**Handoff.** A note with `kind: handoff` in its front matter passes the work from one session of the agent to the next (`handoff.ts`). `plancia handoff` writes its skeleton: the sections the agent writes, and what the command checks itself, so a session with a full context does not spend it on them: the branch against its upstream, the author's commits since the session began with the items each closed (as in `log`), kept only when they touch a file the session edited, since another session open in parallel commits as the same author (without the hooks' record all are kept and the note says so), what is not committed, and the files the session edited, from the hooks' record in `.git/plancia/sessions/`. The session is the agent's (`CLAUDE_CODE_SESSION_ID`, or `--session`); without the hooks' record its start is the first time of its transcript, without either midnight. The note names the session that wrote it, and `plancia handoff search <session> <words>` reads that conversation (Claude Code's transcript, `~/.claude/projects/*/<session>.jsonl`, or under `CLAUDE_CONFIG_DIR`) and prints the messages that hold every word, a line each; `--entry <n>` prints one whole, cut at 6000 characters. So the next session loads the note, and the rest of the conversation only a piece at a time. The session start names a handoff before anything else.

**Mirrors** (experimental). Work kept in another tool (Linear, Notion) comes in as read-only Markdown in `.plancia/mirror/<tool>/`: the agent reads the tool through its MCP server and hands the records to `plancia mirror <tool>` as JSON; core's `mirror.ts` decides what each file says, which files change (a record that did not change keeps its file and its `mirrored` date), and which go (a record the tool no longer returns is removed unless something outside the mirror cites it). `<tool>.json` next to the folder keeps the date of the last refresh; `today` and the session start name the mirrors older than 14 days. The files are read by an ordinary `file-per-record` type; pages of text, in `pages/`, are documents. Unknown IDs and broken links inside a mirror are quiet, like in the log: that text is not the repo's to fix.

**Sources**. An external document becomes a card of a `file-per-record` type (the one named `source`, or `fonte`, or the only one whose cards carry `sha256`; `--type` names another). Core's `source-cards.ts` holds the rules: the folder and the ID prefix from the type's glob (`sources/S*.md` → `S`), the next free ID, a duplicate when the first 12 characters of the sha256 match a card's, the originals named in `file` (relative to the card; `outside the repo` for a confidential one, never read out of the repo), the quotes of a card (text between “…”, «…», „…“ or "…" outside the front matter and code) and where each is found in the original: typography does not count (ligatures, apostrophes, dashes, spaces, a word cut at the end of a line), an omission (`[…]`) splits a quote into parts found in order, a quote found only with other capitals is reported apart, a missing one with the beginning that does match. A new card takes the fields and section headings of the newest card. The index is the first table of the folder's README whose first column is `ID`, one row per card, each column the field of its name. Reading the originals is `originals.ts` (core's disk side): the checksum, text files as they are, PDFs through `pdftotext` by page; no PDF library in the bundle.

**One reader.** Tools that apply a project's own conventions on top of Plancia, like the plugin's checks and its archive of done steps, read the repo through `plancia read`: one JSON with the schema, the files of every type, the items with their fields and the diagnostics. They never read the formats themselves.

## The plugin

`plugin/` is the Claude Code plugin, listed by the marketplace manifest in `.claude-plugin/`. It needs only Node: `plugin/bin/plancia.mjs` is the CLI's bundle (`npm run build:cli` writes it, CI checks it is in step), and every hook is one of its commands, reading the same cached index:

| Hook | Does |
|---|---|
| `session-start` | The method in four lines, then what asks for an action: commits to pull or push, uncommitted files, a missing log for the last day with commits (when the schema declares a `log`), overdue items, done items outside their archive, a handoff first and the other notes in the inbox, work a previous session left without a log, what others changed since yesterday |
| `post-edit` | Moves done items to their archive for the types with `auto_archive` and says how many could move for the others, counts the edit for the log, then `impact` on the file |
| `pre-push` | A `git push` (also after `cd` or with `git -C`) from a repo whose `check` finds problems is stopped; `PLANCIA_PUSH_UNCHECKED=1` in the command skips it |
| `stop` | Only when the schema declares a `log`: when the session closed items (in the files it edited: what a pull or another person closed is not its work) or edited enough files without a log entry, the answer does not end until the agent writes it (3 files, 45 minutes of work, 30 minutes of pause; never twice in a row) |

**Other agents**. `packages/cli/src/agents.ts` reads each agent's event into one shape and answers in its format. Codex: events and answers like Claude Code's; an edit arrives as `apply_patch`, whose patch text names the files (`*** Update File:`), all of them handled; a stop hook always prints JSON. Cursor: `sessionStart` and `postToolUse` (matcher `Write`) answer with `additional_context`; `beforeShellExecution` (matcher `\bpush\b`) answers with `permission`, explicitly `allow` when the push is fine; `stop` answers with `followup_message`, `loop_count` playing the part of `stop_hook_active`; the conversation is the session. The hook files call the installed `plancia`, otherwise `npx -y plancia-cli@<version>` pinned to the version that wrote them, and say nothing without Node. The texts name `/log` only to Claude Code.

What a session did is kept in `.git/plancia/sessions/`, never in the working tree. The skills (`today`, `log`, `close`, `check`, `setup`, `source`, `mirror`) and the agents (`critic`, `researcher`) are Markdown; `template/` is the repo a new project starts from.

## The GitHub App

The way a GitHub repo is linked. An administrator creates the instance's App once from `/setup/github` (GitHub's manifest flow: GitHub opens with the App filled in, and the code it sends back to `/setup/github/created` becomes the App's keys, kept in `github_app`, a table only the server reads). The App asks only to read and to hear about pushes.

- `POST /api/github` (`app/api/github/route.ts`) checks the signature with the webhook secret, answers at once, and indexes after the answer (`after()`): `lib/github-index.ts` finds the workspace of the repo and branch, takes a token of the installation on that repo, downloads the commit's tarball, builds the index with core on a `tarSource` (`@plancia/core/tar`, no git and no disk), takes the commits from the push, and saves it with `replace_index()`. If the branch moved meanwhile, the newer push does it instead.
- "Index now" on `/setup/github` does the same for a branch as it is, with its last 30 days of commits (without the files they touched): the first run after installing the App.
- "Waits for you" on the overview (`lib/waiting.ts`) asks GitHub, when the page opens, for the open pull requests and the checks of each workspace the user can read: one GraphQL call per repo, five seconds at most, kept in memory for a minute, never in the database. The page does not wait for it. An App without those permissions, or a repo that does not answer, is said on the card: an empty list always means nothing waits.
- `lib/github.ts` is the client (the App's JWT, installation tokens, tarball, head of a branch) with `fetch` injectable, so the tests run without GitHub.

## Linking a repo

1. `.plancia/schema.yaml` in the repo: try it first with `npm run inspect -- <folder> --schema <file>`, which writes nothing.
2. `npm run admin -w @plancia/web -- link <name> <owner/repo> <email>` creates the workspace and gives access.
3. Install the GitHub App on the repo (from `/setup/github`), then "Index now". Every push to the workspace's branch is indexed from then on. Nothing is added to the repo.
4. To unlink: uninstall the App from the repo, delete the workspace.

A repo not on GitHub sends its index with `plancia publish` (experimental) to `POST /api/index`, with a token from `create-token` in `PLANCIA_TOKEN`: by hand after a push, or as a step of its CI on the workspace's branch. Its workspace is still named `owner/repo`, a label there.
