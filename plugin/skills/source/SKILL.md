---
name: source
description: Files one or more external documents (report, regulation, downloaded data, article, deck or offer received) as sources, each with a card and an ID. Reads the document once, writes a summary and the facts with their page, checks quotes word for word, and proposes where the facts go. Use it when the user writes /source, adds or attaches a PDF, a report, a regulation or an article to keep in the project, asks to "file a source", "read and card" a document, "registrare una fonte", "schedare", or when a new number comes from a document that has no card yet.
# Commands of the plugin run without confirmation during the skill: read-only ones, and `source add`,
# which writes only the new card (the skill writes cards without asking).
allowed-tools:
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" source)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" source *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" find *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" radius *)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check)
  - Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" check *)
---

# Source

An external document becomes a source with a card. The document is read **once**; from then on people and agents read the card, and the original is reopened only at the page that is needed. Numbers that come from it cite it with the page ("S3, p. 9").

**The `plancia` command.** `node "${CLAUDE_PLUGIN_ROOT}/bin/plancia.mjs" <command>`, from the root of the repo; written `plancia` below. If the path still contains the text `CLAUDE_PLUGIN_ROOT` (a placeholder that was not replaced), use the most recent installed copy instead: `ls -t ~/.claude/plugins/cache/*/plancia/*/bin/plancia.mjs | head -1`.

**Where cards live.** The type of `.plancia/schema.yaml` that reads one file per card (`format: file-per-record`, usually called `source`): its `source` glob gives the folder and the ID prefix (`sources/S*.md` → `S1`, `S2`…). The card format is in that folder's `README.md`. If the type is commented out in the schema (the template keeps it so until the first card, because an empty type is a warning that stops a push), turn it on together with the first card, with its "Sources" view, before `plancia source add`, which needs it. If the repo has no such type nor folder, say so and propose to add them (a `sources/README.md` with the card format, the type in the schema), only after a yes.

**The mechanical work is `plancia source`**: `plancia source` alone says which type and folder hold the cards, the next free ID, and whether PDFs can be read (`pdftotext`, from poppler). Then `add` (checksum, duplicates, the new card), `text` (the original's text by page), `check` (quotes found word for word) and `index` (the folder's table). PDFs are read with `pdftotext`; without it, or for a format it does not read (Word, a scan), `text` cannot help and `check` takes the text you pass with `--text <file>` or `--text -`: say so in the answer, since the check is then as good as that text.

## Procedure

1. **Where the original goes.** Next to the files that use it (for example `work/market/` for market data). If the user left it elsewhere (Downloads, Desktop), copy it there with a short, telling name (`publisher-title-year.pdf`).
   - **Confidential** documents (contracts, offers, documents with personal data): the original stays where it is, out of git; the card says `file: outside the repo` and holds only the summary and the numbers, never long passages.
   - Several extracts of the same database or document make one source: one card, with `file` and `sha256` as lists.

2. **The new card.** `plancia source add <file> --title "<short title>"` says the ID it would take, the checksum and the pages, and stops on a duplicate (an original already filed, same sha256: tell the user which card). Then the same with `--write`: it writes the card with the next free ID, `file`, `sha256`, `pages`, `added` and the status `to read` filled in, the other fields and the sections of the newest card left empty. A confidential original kept out of the repo: `--outside` (the card says `outside the repo`). Several extracts of one source: several files in one `add`.

3. **Read the document.** For a PDF, `plancia source text <ID> --pages 1-5` gives its text by page, cheaper than reading the pages as images: start from the table of contents and read only the parts that matter to the project. Charts, scanned pages and tables as images: look at those pages with Read (`pages`), their numbers are not in the text.

4. **Fill in the card**: the front matter (`type`, `author`, `date`, `url`, `authority`, and `pages` rewritten to say which numbering is cited) and the status `read`, with the date. Sections:
   - **In short**: at most five lines. What it is, who says it, why it matters to us, its limits (sample, self-reported data, estimates).
   - **Facts**: only those the project needs, each with its page. Cite the printed page number; when there is none, the PDF page, and the `pages` field says which. Quotes between quotation marks are copied exactly, apostrophes included.
   - **Where we use it**: who cites the ID is computed by Plancia (`plancia radius <ID>`), not written by hand. Numbers and names from the source used without citing it are found with `grep`: say so.

5. **Check the quotes**: `plancia source check <ID>`. Every quote between quotation marks must be found word for word in the original; the answer gives the page of the file where each one is (compare it with the page you cite) and, for one that is not there, the beginning that does match. Fix the card from the original until it reports them all found; one found only with other capitals is copied with the original's capitals.

6. **Propose where the facts go, in one block.** Each useful fact to its home: numbers next to the analysis that uses them, with "S3, p. X"; people in the people registry; questions among the open decisions; corrections to files that cite the source wrongly. Apply only after the user's ok: those files are the single home of their facts, and a mistake there spreads. The card itself is written without asking.

7. **End:** `plancia source index --write` (the table of the folder's `README.md`, one row per card, from its fields), then `plancia check`. Answer in a few lines: the new cards, what was read as an image, the outcome of the quote check, the proposals.

## A newer source replaces an older one

A report of the following year, an updated regulation: the old card stays, with `status: superseded` and `superseded_by: <new ID>`. It is not deleted or rewritten. Plancia shows the history of the source, and the radius of the old one (`plancia radius <old ID>`) says which files must be reread with the new numbers: propose the corrections, as above.

## Many documents at once

With more than 3 documents, one subagent per document, at most 4 in parallel. Each gets the path of the original, the ID already assigned, the card format and what the project cares about. It returns a draft of the card and does not write in the repo: the main session checks the quotes and the numbers, and writes.
