# The Plancia plugin for Claude Code

The agent side of Plancia: the `plancia` command in every session, hooks that keep the repo in step after every edit, and the routines of the method (`/today`, `/log`, `/close`). It works on any layout: what is a task, a decision, a step, where done items are archived and where the log goes are declared in the repo's `.plancia/schema.yaml`, never assumed by the plugin.

## Install

Node 20 or newer must be on the machine: the hooks and the skills run the `plancia` command the plugin ships (`bin/plancia.mjs`), and `bin/plancia` puts it on the path of the session's shell, so the agent calls `plancia today` as it is.

```text
/plugin marketplace add LorenzoLodigiani/plancia
/plugin install plancia@plancia
```

Then, in the repo: `/setup`. On a repo born from the template it fills the placeholders; on an existing repo it writes `.plancia/schema.yaml` for the files already there, and nothing else without a yes.

## Skills

| Skill | What it does |
|---|---|
| `/today` | Opens the day: what is due, blocked and to decide, the last log's next steps, git; proposes 2-4 things |
| `/log` | Writes the session's entry in the log of the day and checks that archive, Status sections, roadmap and decisions follow the work |
| `/close` | Ends the day or the session: last log entry, uncommitted work, an optional handoff for a new session |
| `/check` | `plancia check` explained: lines out of format, broken links, duplicate IDs, done items outside their archive |
| `/setup` | Sets a repo up: the template's placeholders, or the schema of an existing repo |
| `/source` | Files an external document as a source card with an ID, with the facts and their page |
| `/mirror` | Mirrors Linear, Notion or another tool through its MCP server into `.plancia/mirror/<tool>/`, and refreshes it |

## Hooks

They run on their own and say nothing when there is nothing to say.

- **Session start**: a short brief of what asks for action (overdue items, problems, a missing log, git out of step, a mirror not refreshed for two weeks).
- **After every edit**: what the edit touches elsewhere (the radius of the items whose status changed), done items moved to their archive, and the file noted for the log.
- **Before `git push`**: `plancia check`; a problem stops the push, with the reason.
- **End of an answer**: when the session closed items or changed several files without a log entry, it asks for one.

## Agents

- `critic` (Opus): reads a document that leaves the repo as the person who must say yes would, before it is called ready.
- `researcher` (Sonnet): research with a source for every number.

## The rules it follows

The repo is the truth: the plugin and the index only read it, and the agent writes. Nothing outside the repo's own files is written, apart from a cache of the index and the hooks' memory in `.git/plancia/`.

## Coming from `os-plugin`

Repos set up with the earlier Italian plugin keep working: their Italian schema keys are accepted as they are. To use this plugin instead, declare the conventions in the schema (`archive` on the types whose done items move, `status_section`, `log`), then switch the plugin in `.claude/settings.json`.
