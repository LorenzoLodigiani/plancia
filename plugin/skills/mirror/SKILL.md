---
name: mirror
description: Experimental. Mirrors a tool outside the repo (Linear issues, Notion databases and pages, GitHub issues) into read-only Markdown in .plancia/mirror/<tool>/, read through the tool's MCP server, so Plancia links those items to the rest of the repo. Creates the mirror the first time (after a yes), refreshes it after. Use it when the user writes /mirror, asks to "mirror Linear", "bring the Notion pages in", "refresh the mirror", "aggiorna la copia di Linear", or when /today or the session start report a mirror not refreshed for a while.
# The plugin's commands: listing and refreshing the mirror is the skill's job, no confirmation during it.
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" mirror)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" mirror *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" find *)
---

# Mirror

Part of the work lives in a tool outside the repo. A mirror is a snapshot of it: one Markdown file per issue or page in `.plancia/mirror/<tool>/`, with the tool's ID, status, owner and due date in the front matter. The tool stays the truth for those items; the mirror only lets the index link them to the tasks, decisions and documents of the repo. You read the tool through its MCP server; `plancia mirror` writes the files.

**The `plancia` command.** `node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" <command>`, from the root of the repo; written `plancia` below. If the path still contains the text `CLAUDE_PLUGIN_ROOT` (a placeholder that was not replaced), use the most recent installed copy instead: `ls -t ~/.claude/plugins/cache/*/plancia/*/bin/plancia.mjs | head -1`.

**Experimental.** Before a new mirror, say so in one line: the mirror is a copy as fresh as its last refresh, and items are closed in the tool, never in the copy. Create it only when the user chooses it knowing that.

**Never edit a file in `.plancia/mirror/` by hand**: the next refresh overwrites it. A change to an issue or a page is made in the tool, then the mirror is refreshed.

## Procedure

1. **Which mirror.** `plancia mirror` lists the mirrors already here, with the date of their last refresh and their scope (what was read: a team, a project, a database). A refresh reads the same scope again. A new mirror needs the user's yes, with the scope in one line: "Linear, team WEB, every state: about 40 issues in `.plancia/mirror/linear/`".

2. **The MCP server.** The tool's tools must be in this session (for example Linear's `list_issues`, Notion's search and fetch). If they are not, say so and stop, with how to add it: `claude mcp add --transport http linear https://mcp.linear.app/mcp`, `claude mcp add --transport http notion https://mcp.notion.com/mcp`, then a new session.

3. **Read everything in the scope, in every state**: done and canceled too, page after page until the list ends. An issue left out of the read is removed from the mirror; if the repo cites it, it stays with its old status instead, and the citation goes stale.

4. **The records**, as a JSON file outside the repo (in a temporary folder): `{ "scope": "<the scope in a few words>", "items": [ … ] }`, one object per issue or page:
   - `id`: the tool's ID as people cite it (`WEB-12`; a Notion database's unique ID like `EV-3`, otherwise the page ID); `title`;
   - `status`: the tool's own word (`In Review`, `Canceled`), not translated; `owner`: the name of the assignee, never an email; `due`: `YYYY-MM-DD`; `url`; `updated`: when the tool last changed it;
   - `body`: the description, or the text of a page, in Markdown;
   - `kind: "page"` for a page of text with no status (a Notion page that is not a row of a database): it is indexed as a document;
   - other fields worth filtering by (`priority`, `labels`, `project`) as they are. Nothing else personal.

5. **Write.** `plancia mirror <tool> < records.json` says what would change: files written, removed, kept because the repo cites them. Then `plancia mirror <tool> --write < records.json`. With a record that cannot be written (no ID, a due date that is not a date, two records with the same file, an empty read) nothing is written: fix the JSON.

6. **The first time, the schema** (`.plancia/schema.yaml`), proposed in one block and written after a yes:
   - a type that reads the mirror: `source: ".plancia/mirror/<tool>/*.md"`, `format: file-per-record`, a `label`; `role: task` when its items are work to do, so they show in Today and on the kanban;
   - the tool's status words that Plancia does not know, in `status_words`: in Linear the states of type *started* that are not "In Progress" go in `in_progress` ("In Review"), the *canceled* ones in `done`; in Notion the options of the "In progress" group in `in_progress`, those of "Complete" in `done`. "Backlog", "Todo" and the like are to do already;
   - the ID's prefix in `citable_ids` (`WEB-\d+`), so a task that writes `WEB-12` is linked to the issue;
   - the `index` must include `.plancia/mirror/**` and `exclude` must not leave it out.

7. **End.** `plancia check`, then in a few lines: how many items and pages, what changed, the files kept because cited (each with the citation to update in the repo), and the commit to make: `.plancia/mirror/` on its own (with the schema the first time), after the user's ok.
