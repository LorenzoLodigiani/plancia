# {{PROJECT_NAME}}

{{DESCRIPTION: two lines on what it does, for whom, and how it earns or what it is for}}

This repo is the project's memory: the work, the product roadmap, the decisions, the people and the sources live here as Markdown, and the agent keeps them true. Plancia reads them ([.plancia/schema.yaml](.plancia/schema.yaml)): the formats below are followed to the letter.

## Where things go

| What | Where |
|---|---|
| Where we stand, the next two weeks, what waits for a person ("Needs you", ID: B and a number) | [work/README.md](work/README.md), the panel: start here |
| Tasks outside the product, with ID and owner (ID: T and a number) | [work/todo.md](work/todo.md); done ones in [work/done.md](work/done.md) |
| Decisions taken and open (ID: D and a number) | [work/decisions.md](work/decisions.md) |
| People: contacts, partners, advisers | [work/people.md](work/people.md) |
| Product roadmap: the index, then one file per phase (steps 0.1, 0.2…) | [product/roadmap.md](product/roadmap.md), `product/phase-N.md`; done steps in [product/done.md](product/done.md) |
| External documents (reports, regulations, data, decks received), one card each (ID: S and a number) | [sources/](sources/README.md) |
| The context the project started from | [docs/context.md](docs/context.md) |
| What was done, day by day | `log/YYYY-MM-DD.md` |

Every fact has one home, written in full there; other files link to it with half a line at most.

## Formats

- Task: `- [ ] **T1 · Title** — owner: Name · due: YYYY-MM-DD` with `[ ]` to do, `[~]` in progress, `[!]` blocked, `[x]` done. Sub-items indented by two spaces.
- Step: `- ⬜ 0.1 Title — owner: Name · due: YYYY-MM-DD` with ⬜ to do, 🟡 in progress, ✅ done, ⛔ blocked; owner and due are optional.
- Decisions and blockers: tables under the headings "Decisions taken", "Decisions open" and "Needs you", the ID in the first column. A decision that changes is never rewritten: add a new row with the same ID and today's date, and leave the old one; Plancia shows the versions as the decision's history. Rewrite a row only to fix a typo.
- People: one row per person, with a `Stage` column.
- Sources: one file per card, `sources/S<n>-short-name.md`, with the front matter of [sources/README.md](sources/README.md).

## Rules that never change

{{RULES: 3-6 numbered rules, one line of rule and one of reason. For example what is never done, data that is never touched, spending limits}}

## The agent keeps everything in step

- **At every change, update what depends on it** (a rule of the method): a closed task, a changed decision or a new number update the files that cite them. `plancia radius <ID>` lists them; the plugin's hook says it after every edit.
- **After an item is closed**: it moves to its archive (`plancia archive --write`, done by the hook), the Status section of its phase is rewritten, not lengthened, and the panel changes if the state changed.
- **In a parallel worktree** (several agents at once, each on its own branch): close items with `plancia close <ID> --note "…"`, which writes `.plancia/closing/<branch>.md` instead of their files; after the merge, on the main checkout, `plancia closing --write` applies them and the Status sections are rewritten once.
- **Numbers** carry their source: a card with its page (the card's ID, then "p. 9"), or a link.
- **New ideas** go among the open questions of the decisions or at the bottom of the to-do, not into today's work.
- **Rules for whoever works here** live in this repo, not in the agent's memory. Secrets (`.env`, tokens) never go through git, chat or email, and the agent does not read them ([.claude/settings.json](.claude/settings.json)).

## A working session

`/today` at the start, `/close` at the end; the log is asked for by the plugin's hook when there is work to log (`/log` to do it now). Before reading files by hand: `plancia today`, `plancia show <ID>`, `plancia find <type>`. Commit and push only when a person asks.

## Who reads our documents

The `critic` agent plays these readers before an outward document is called ready. {{READERS: 2-4 readers, each with the questions they ask. For example:}}

- **{{A typical customer}}**: {{budget, time, distrust; what changes for me, who uses it, is it credible?}}
- **{{A partner}}**: {{margin, whether I can resell it, confidentiality}}

## Stack

{{STACK, or "No code yet."}}
