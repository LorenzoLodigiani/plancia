---
name: check
description: Runs the consistency checks of the repo as Plancia reads it - items counted by type, lines out of format, missing tables, broken links, duplicate or ambiguous IDs, IDs cited that match nothing, done items left outside their archive, Status sections too long - and explains them. Use it when the user writes /check, asks to "check the repo", "controllare il repo", "lanciare i controlli", or before a large commit.
# Read-only commands of the plugin: no confirmation during the skill.
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" find *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" archive)
---

# Check

**The `plancia` command.** `node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" <command>`, from the root of the repo; written `plancia` below. If the path still contains the text `CLAUDE_PLUGIN_ROOT` (a placeholder that was not replaced), use the most recent installed copy instead: `ls -t ~/.claude/plugins/cache/*/plancia/*/bin/plancia.mjs | head -1`.

## Procedure

1. From the root of the repo:
   - `plancia check --all`: problems (they stop a push) and notes (they do not), with file and line;
   - `plancia find`: the count of items by type. A number that does not add up (0 decisions taken, 20 people in a team of three) means the schema and the files no longer agree;
   - `plancia archive`: done items still outside the archive their type declares;
   - `/check placeholders`, only in a repo still to set up from the template (`grep -q "^# plancia-template" .plancia/schema.yaml`): `grep -rn "{{" --include="*.md" --include="*.yaml" .`, the placeholders still to fill.
2. Report problems and notes grouped by file, one line each, then the counts by type.
3. Propose the fixes; fix without asking only what the current session caused. Placeholders are filled with `/setup`, not by hand one at a time; done items are moved with `plancia archive --write`.

## What the codes mean

| Code | What to do |
|---|---|
| `broken-link` | The link points to a file or a heading that does not exist: fix the path or the anchor |
| `duplicate-id`, `ambiguous-id` | Two items with the same ID: give one the next free ID |
| `unresolved-citation` | An ID cited in the text matches no item: a typo, or the item was removed |
| `line-out-of-format` | A line looks like an item but does not match the type's `pattern`: rewrite it in the format |
| `table-not-found` | The schema expects a table under a heading that is gone |
| `empty-source`, `source-not-indexed` | A type's `source` matches no file, or a file outside `index`: fix the glob in the schema |
| `invalid-yaml` | The front matter of a file does not parse: fix its YAML |
| `file-not-read` | A file the indexer could not read: it counts as a document without items. Open it at the line the message names and fix what breaks it |
| `done-outside-archive` | A done item is still in its working file: `plancia archive --write` |
| `status-section-long` | The Status section grew: rewrite it in a few lines, the story goes in the log |
| `superseded-id` | A decision repeated with the same ID: the newest row holds, the older ones are history (a note, not a problem) |
