---
name: setup
description: Sets a repo up for Plancia. On a repo born from the Plancia template it interviews the user and fills every {{…}} placeholder; on an existing repo it writes .plancia/schema.yaml for the files already there, and nothing else without a yes. Use it when the user writes /setup, right after creating a repo from the template, when /today or /check report placeholders left, or when the user asks to "set up Plancia", "configurare Plancia".
# Read-only commands of the plugin: no confirmation during the skill.
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" find *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" today)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" ids)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" ids *)
# Used once per project: the user starts it with /setup, its description does not need to stay in context.
disable-model-invocation: true
---

# Setup

**The `plancia` command.** `node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" <command>`, from the root of the repo; written `plancia` below. If the path still contains the text `CLAUDE_PLUGIN_ROOT` (a placeholder that was not replaced), use the most recent installed copy instead: `ls -t ~/.claude/plugins/cache/*/plancia/*/bin/plancia.mjs | head -1`.

First see which case this is: `grep -q "^# plancia-template" .plancia/schema.yaml` succeeds → **a new repo from the template**, whose first line of the schema says so. Otherwise → **an existing repo**, whatever `{{…}}` its files hold (Helm, Jinja, Vue and others use them too).

## A new repo from the template

The template becomes a project. It is done once; at the end no `{{…}}` is left.

1. **What is there already.** The list of placeholders: `grep -rn "{{" --include="*.md" --include="*.yaml" .` (quoted, as zsh needs). If the user has material on the project (notes, a context document, an earlier repo), read it before asking: ask only what is missing.

2. **Interview**, in one message with numbered questions, then at most a second round:
   1. The name of the project and, in two lines, what it does, for whom, how it earns or what it is for.
   2. Where it starts from: what exists already (code, customers, contacts, documents).
   3. Rules that never change: what is never done, data that is never touched, spending limits.
   4. Product: what it does, its first 2-4 phases with a rough date.
   5. Work outside the product: the 3-5 most urgent things (they become the first tasks).
   6. Who reads the documents that leave the repo (customers, partners, funders): the `critic` agent plays them.
   7. Who works on the repo, and the stack if there is one.
   8. What must happen by when for the project to go on.

3. **Write**, without inventing: what the user did not say becomes a line "to decide" among the open questions of `work/decisions.md`, not a placeholder.
   - `CLAUDE.md`: description, rules that never change, readers, stack. Keep it short: it is read at every session.
   - `README.md`: rewrite it as the project's README (what it is, where to start). Remove the parts about the template.
   - `docs/context.md`, `product/roadmap.md`, `product/phase-N.md` for every phase given.
   - `work/README.md` (panel), `work/todo.md` with the first tasks, `work/decisions.md` (fixed points and first decisions), `work/people.md` if people were named.
   - `.plancia/schema.yaml`: the project's name; new ID prefixes in the patterns and in `citable_ids` if any were added.
   - Replace `{{DATE}}` with today's date.

4. **Check**: the grep of placeholders finds nothing, `plancia check` reports no problems, `plancia find` counts what you wrote. Then remove the `# plancia-template` line from `.plancia/schema.yaml`: the repo is no longer the template.

5. **First log entry** with the `log` skill. Propose the commit ("Set up the project from the Plancia template"), not without a yes.

## An existing repo

The repo keeps its structure. Rules:
- **Do not move, rename or rewrite any existing file.**
- **The only file you create is `.plancia/schema.yaml`.** Anything else (IDs added to existing lines, a source type, a mirror of an outside tool with `/mirror`, which is experimental and set up only when the person chooses it) is proposed first and done only after a yes.

1. **Look at the repo.** `git ls-files '*.md'`. Find what repeats, with a file or glob and an example line for each:
   - **lines**: one item per line with a recognisable shape (`- [ ] **T4 · Call the bank** — owner: Ana · due: 2026-12-04`, `- ⬜ 2.1 Choose the supplier`);
   - **tables**: one item per row (decisions, customers);
   - **file per record**: one file per item with YAML front matter (`people/ana.md`, `docs/adr/0007-use-postgres.md`);
   - **documents**: everything else (logs, notes, specs), indexed with their links and the IDs they cite.
   Find the IDs in use (`T12`, `D3`, `ADR-7`, `2.1`), the status words (`[x]`, `✅`, `shipped`), where done items are archived, which heading says where a file stands, and where the daily log goes.

2. **Write `.plancia/schema.yaml`.** The reference is the schema guide (https://plancia.xyz/docs/schema.md) and the example schema at https://github.com/LorenzoLodigiani/plancia/blob/main/examples/demo/.plancia/schema.yaml. In short: `project`, `index`, `exclude`, `types` (each with `source` and `format`; `pattern` with named groups for `lines`; `id`, `sections` for tables), `citable_ids`, `status_words` for words Plancia does not know. The method's conventions, when the repo has them: `archive` on a `lines` type (where its done items go), `status_section` and `status_max_kb` (the heading that says where a file stands, and its limit), and a top-level `log` (`log/YYYY-MM-DD.md`).

3. **Check it**: `plancia check`, `plancia today`, `plancia find <type>` for every type. Compare each count with what you saw in step 1 and adjust the patterns until they match: a line the pattern misses is an item lost; a pattern that is too loose picks up lines that are not items.

4. **Report** in a few lines: the types and how many items each has, what is due and blocked according to `plancia today`, the problems `plancia check` reports. Show the schema.

5. **Propose the optional parts, and wait for a yes on each**: IDs for items that have none (`plancia ids` lists them with the ID each would get, in plain code; `plancia ids --write` adds them after the yes); a rollup in place of a hand-written index of where each phase stands (`<!-- plancia:rollup <type> -->` and `<!-- /plancia:rollup -->`, filled by `plancia rollup --write`), if the repo keeps one; a `source` type if the repo keeps external documents (see `/source`); the web app for the team, self-hosted, following the self-hosting guide (https://plancia.xyz/docs/self-hosting.md).

## Principles

- One more question is better than an invented fact.
- Short texts: `CLAUDE.md` is read at every session, every line costs.
- It can run again after setup, to add areas or phases in bulk.
