---
name: setup
description: Sets a repo up for Plancia. On an empty repo it proposes Plancia's template; on a repo born from the template it interviews the user, asks about the optional parts and fills every {{…}} placeholder; on an existing repo it writes .plancia/schema.yaml for the files already there, and nothing else without a yes. Use it when the user writes /setup, right after creating a repo from the template, when /today or /check report placeholders left, or when the user asks to "set up Plancia", "configurare Plancia".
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

First see which case this is:
- `grep -q "^# plancia-template" .plancia/schema.yaml` succeeds → **a new repo from the template**, whose first line of the schema says so.
- No `.plancia/schema.yaml`, and no Markdown of the project's own (`git ls-files '*.md'` lists nothing, or only a README and a licence) → **an empty repo**.
- Otherwise → **an existing repo**, whatever `{{…}}` its files hold (Helm, Jinja, Vue and others use them too).

## An empty repo

There is no structure to adapt to. Say so in two lines and offer the choice:
- **Plancia's template** (recommended): the layout Plancia was designed around. A map for the agent (`CLAUDE.md`), a to-do with IDs, decisions, people, a roadmap in phases with its archive, sources, the daily log, and a schema that already reads all of it. Some parts are optional and asked about next.
- **A structure of their own**: they write their first files as they like, and `/setup` runs again once there is something to read.

After a yes to the template (not a git repo yet: `git init` first, after a yes):

```bash
t="$(mktemp -d)/template" && npx -y degit LorenzoLodigiani/plancia/template "$t" && { cp -Rn "$t"/. . ; ls -A "$t"; }
```

`cp -n` overwrites nothing: compare the list with the files already there and, for each one that was not copied (often `README.md` or `.gitignore`), propose to merge the template's lines into it. Without network, say so and stop. Then go on as **a new repo from the template**.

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
   9. **Business registries?** Customers in negotiation, the team, strategy, market, sales (`work/customers.md`, `team.md`, `strategy.md`, `market.md`, `sales.md`). Worth it for a project that sells something; without them the business is the to-do, the decisions and the people. They can be added later.
   10. **Two folders?** Explain the sense in a few lines: a second folder of the same repo on a `product` branch (a git worktree), opened in a second window with its own agent session. One session works on `work/`, the other on `product/` and the code, at the same time: each changes only its own area's files, so they never conflict at the merge, and each reads only its area. In the evening the product branch is merged into `main`. Worth it when the product has code and the two move in parallel, by one person in two windows or by two people; with one session at a time a single folder is simpler. `/worktree` adds it later too.
   11. **What must never go wrong in the code?** If there is or will be code: what a mistake would cost, and how the project is started to try a change. It fills `REVIEW.md` and `.claude/skills/verify/SKILL.md`; without code, write "No code yet." there.

3. **Write**, without inventing: what the user did not say becomes a line "to decide" among the open questions of `work/decisions.md`, not a placeholder.
   - `CLAUDE.md`: description, rules that never change, readers, stack. Keep it short: it is read at every session.
   - `README.md`: rewrite it as the project's README (what it is, where to start). Remove the parts about the template.
   - `docs/context.md`, `product/roadmap.md`, `product/phase-N.md` for every phase given.
   - `work/README.md` (panel), `work/todo.md` with the first tasks, `work/decisions.md` (fixed points and first decisions), `work/people.md` if people were named.
   - `.plancia/schema.yaml`: the project's name; new ID prefixes in the patterns and in `citable_ids` if any were added.
   - Replace `{{DATE}}` with today's date.
   - **The optional parts**, marked by `optional: business` and `optional: two-folders` comments in `CLAUDE.md` and `.plancia/schema.yaml`. Kept: remove only the two marker lines around the block, and fill what the user said (customers and team named go in their files). Not kept: remove the block with its markers; for the business, also the five files and the words "customers, team" in the registries line of `CLAUDE.md`'s formats.
   - **Two folders kept**: after the commit, propose `/worktree new product` to create the second folder.
   - **Pull requests**, when there is code: `scripts/review.sh <number>` has Claude review one from this computer, with the user's own sign-in. Adjust the three lines at its top (documents, risky parts, what to look for) to the project.

4. **Check**: the grep of placeholders finds nothing, `grep -rn "optional:" CLAUDE.md .plancia/schema.yaml` finds nothing, `plancia check` reports no problems, `plancia find` counts what you wrote. Then remove the `# plancia-template` line from `.plancia/schema.yaml`: the repo is no longer the template.

5. **First log entry** with the `log` skill. Propose the commit ("Set up the project from the Plancia template"), not without a yes.

6. **Your other projects**, if it applies: see the section below.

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

5. **Propose the optional parts, and wait for a yes on each**: IDs for items that have none (`plancia ids` lists them with the ID each would get, in plain code; `plancia ids --write` adds them after the yes); a rollup in place of a hand-written index of where each phase stands (`<!-- plancia:rollup <type> -->` and `<!-- /plancia:rollup -->`, filled by `plancia rollup --write`), if the repo keeps one; a `source` type if the repo keeps external documents (see `/source`); the web app for the team, self-hosted, following the self-hosting guide (https://plancia.xyz/docs/self-hosting.md); **your other projects** in `/today` (below).

## Your other projects (both cases)

Only for someone who follows several projects on a Plancia web app. Ask once: "Do you want `/today` to end with the state of your other projects on Plancia?" With a yes:

1. The instance's administrator creates a **personal token** for them: `npm run admin -w @plancia/web -- create-personal-token <email>`. It only reads the overview of the projects they have access to.
2. **They save it themselves, and you never see it**: in their own terminal, with the token copied, `pbpaste | plancia account --url https://<their-plancia> --today` (or `< file` with the token in a file). The token is read from stdin and saved in `~/.config/plancia/account.json`, readable only by them: a file of the person and the machine, never of the repo. Never ask them to paste it in the chat.
3. Check: `plancia account` says what is saved (never the token), `plancia today` ends with "Your other projects", without this repo. `plancia overview` shows all of them at any time; `plancia account --no-today` turns the section off.

## Principles

- One more question is better than an invented fact.
- Short texts: `CLAUDE.md` is read at every session, every line costs.
- It can run again after setup, to add areas or phases in bulk.
