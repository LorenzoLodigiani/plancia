---
title: /setup
description: Sets a repo up for Plancia, the template's placeholders or the schema of an existing repo, and writes nothing else without a yes.
sidebar:
  order: 6
---

`/setup` makes a repo readable by Plancia. You start it yourself, once per project. It sees which case it is in from the first line of the schema.

## An existing repo

The repo keeps its structure: no file is moved, renamed or rewritten, and the only file it creates is `.plancia/schema.yaml`.

1. **Looks at the repo**: the Markdown files and what repeats in them. Lines with one shape (`- [ ] **T4 · Call the bank** — owner: Ana`), tables of decisions or customers, one file per record with front matter (people, ADRs), and everything else as documents. It notes the IDs in use, the status words, where done items go and where the log is.
2. **Writes the schema**, starting from what `plancia init` proposes.
3. **Checks it** with `plancia check`, `plancia today` and `plancia find` until the counts match what is in the repo: a line the pattern misses is an item lost.
4. **Reports**: the types and how many items each has, what is due and blocked, the problems the check finds, and the schema.
5. **Proposes the optional parts**, and waits for a yes on each:
   - **IDs for items that have none.** `plancia ids` lists them with the ID each would get, decided in plain code: the next free number of its type, written the way the other lines write it. `plancia ids --write` adds them.
   - **A rollup** in place of a hand-written index of where each phase stands: two comment lines that `plancia rollup --write` fills, and the hooks keep current ([Rollups](commands.md#rollups)).
   - **A source type**, if the repo keeps reports, regulations or datasets ([/source](skill-source.md)).
   - **The web app** for the team, self-hosted ([Self-hosting](self-hosting.md)).

It mentions the [experimental parts](mirrors.md) in one line, and sets one up only if you choose it.

## A new repo from the template

The [template](https://github.com/LorenzoLodigiani/plancia/tree/main/template) becomes your project, and at the end no `{{…}}` is left.

1. Reads what you already have (notes, a context document) and asks only what is missing, in one message of numbered questions: the project in two lines, where it starts from, the rules that never change, the first phases of the product, the most urgent work, who reads the documents that leave the repo, who works on it.
2. Writes `CLAUDE.md`, the README, the context, the roadmap and its phases, the panel, the first tasks and decisions. What you did not say becomes a line "to decide", never an invented fact.
3. Checks that no placeholder is left and `plancia check` is clean, writes the first log entry, and proposes the commit.

It can run again later, to add areas or phases in bulk.
