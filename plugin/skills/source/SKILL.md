---
name: source
description: Files one or more external documents (report, regulation, downloaded data, article, deck or offer received) as sources, each with a card and an ID. Reads the document once, writes a summary and the facts with their page, checks quotes word for word, and proposes where the facts go. Use it when the user writes /source, adds or attaches a PDF, a report, a regulation or an article to keep in the project, asks to "file a source", "read and card" a document, "registrare una fonte", "schedare", or when a new number comes from a document that has no card yet.
# Read-only commands of the plugin: no confirmation during the skill.
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" find *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" radius *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check *)
---

# Source

An external document becomes a source with a card. The document is read **once**; from then on people and agents read the card, and the original is reopened only at the page that is needed. Numbers that come from it cite it with the page ("S3, p. 9").

**The `plancia` command.** `node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" <command>`, from the root of the repo; written `plancia` below. If the path still contains the text `CLAUDE_PLUGIN_ROOT` (a placeholder that was not replaced), use the most recent installed copy instead: `ls -t ~/.claude/plugins/cache/*/plancia/*/bin/plancia.mjs | head -1`.

**Where cards live.** The type of `.plancia/schema.yaml` that reads one file per card (`format: file-per-record`, usually called `source`): its `source` glob gives the folder and the ID prefix (`sources/S*.md` → `S1`, `S2`…). The card format is in that folder's `README.md`. If the type is commented out in the schema (the template keeps it so until the first card, because an empty type is a warning that stops a push), turn it on together with the first card, with its "Sources" view. If the repo has no such type nor folder, say so and propose to add them (a `sources/README.md` with the card format, the type in the schema), only after a yes.

The mechanical commands for sources (text extraction, the next ID, duplicates, quotes checked against the text, the index) are not in `plancia` yet: until they are, you do these steps by hand, as below.

## Procedure

1. **Where the original goes.** Next to the files that use it (for example `work/market/` for market data). If the user left it elsewhere (Downloads, Desktop), copy it there with a short, telling name (`publisher-title-year.pdf`).
   - **Confidential** documents (contracts, offers, documents with personal data): the original stays where it is, out of git; the card says `file: outside the repo` and holds only the summary and the numbers, never long passages.
   - Several extracts of the same database or document make one source: one card, with `file` and `sha256` as lists.

2. **Duplicates and the ID.** `shasum -a 256 <file>`: if the first 12 characters are already in a card (`grep -rl <sha> <folder>`), it is a duplicate: stop. Otherwise the next free ID: `plancia find source` (or the type's name) lists the IDs in use.

3. **Read the document.** With Read; for a PDF, by pages (`pages`). For long documents start from the table of contents and read only the parts that matter to the project. Charts, scanned pages and tables as images: look at those pages, their numbers are not in the text.

4. **Write the card** with the front matter complete (`type`, `author`, `date`, `url`, `authority`, `file`, `sha256`, `pages`) and the status `read`, with the date. Sections:
   - **In short**: at most five lines. What it is, who says it, why it matters to us, its limits (sample, self-reported data, estimates).
   - **Facts**: only those the project needs, each with its page. Cite the printed page number; when there is none, the PDF page, and the `pages` field says which. Quotes between quotation marks are copied exactly, apostrophes included.
   - **Where we use it**: who cites the ID is computed by Plancia (`plancia radius <ID>`), not written by hand. Numbers and names from the source used without citing it are found with `grep`: say so.

5. **Check the quotes**: every quote between quotation marks in "In short" and "Facts" must be found word for word in the document. Look each one up again in the original and fix what does not match.

6. **Propose where the facts go, in one block.** Each useful fact to its home: numbers next to the analysis that uses them, with "S3, p. X"; people in the people registry; questions among the open decisions; corrections to files that cite the source wrongly. Apply only after the user's ok: those files are the single home of their facts, and a mistake there spreads. The card itself is written without asking.

7. **End:** the index of the folder's `README.md` (one row per card, from its fields), then `plancia check`. Answer in a few lines: the new cards, what was read as an image, the outcome of the quote check, the proposals.

## A newer source replaces an older one

A report of the following year, an updated regulation: the old card stays, with `status: superseded` and `superseded_by: <new ID>`. It is not deleted or rewritten. Plancia shows the history of the source, and the radius of the old one (`plancia radius <old ID>`) says which files must be reread with the new numbers: propose the corrections, as above.

## Many documents at once

With more than 3 documents, one subagent per document, at most 4 in parallel. Each gets the path of the original, the ID already assigned, the card format and what the project cares about. It returns a draft of the card and does not write in the repo: the main session checks the quotes and the numbers, and writes.
