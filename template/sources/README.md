# Sources

> One card for every external document: reports, regulations, downloaded data, articles, decks received. Every card has an ID: S followed by a number. A figure taken from a source cites it next to it, with the page (the ID, a comma, "p. 9"). So whoever reads knows where every figure comes from, and the agent reads the card instead of reopening the document.

| ID | Source | Type | Date | Authority | Status |
|---|---|---|---|---|---|

## How a document comes in

With `/source` (Plancia plugin): the agent reads the document once and writes the card. The mechanical steps are `plancia source` (a new card, the text of the original, the quotes checked word for word, this index).

1. **The original** sits next to the files that use it. A confidential document, like a contract or an offer received, stays out of git: the card says `file: outside the repo` and holds only the summary.
2. **The card** is `S<n>-short-name.md` in this folder, with the next free number.
3. **Where the facts go:** the agent proposes a home for each fact (numbers next to the analysis that uses them, people in [people.md](../work/people.md), questions in [decisions.md](../work/decisions.md)) and moves them there after an ok, citing the card.
4. **The index** above has one row per card, from its fields: `plancia source index --write` rewrites it. Who cites a source is not written here: Plancia computes it (`plancia radius <ID>`, or the source's page in the web app).
5. **A newer source replaces an older one:** the old card stays, with `status: superseded` and `superseded_by: S<n>`. Plancia shows the history of the source and what must be reread with the new numbers.

## What a card looks like

```markdown
---
id: S1
title: Title of the document
type: report            # report · regulation · data · article · deck · contract · offer
author: Who publishes it
date: "2026-01"         # always in quotes
url: https://…          # "" when unknown
file: ../work/market/name-of-the-file.pdf   # several files: a list
sha256: 0123456789ab    # first 12 characters (shasum -a 256): spots duplicates
pages: "12 in the PDF; printed numbers are cited (PDF = printed + 2)"
authority: A
status: read            # to read · read · superseded (with superseded_by: S<n>)
added: "2026-01-15"
read: "2026-01-20"
---

# S1 · Short title

## In short
Five lines at most: what it is, who says it, why it matters to us, its limits.

## Facts
- The figure or the rule, with its page (p. 9; tab. 2, p. 9). Quotes between quotation marks, identical to the text.

## Where we use it
- Who cites it is computed by Plancia (`plancia radius <ID>`). Write here only uses that do not cite the ID.
```

- **Authority:** **A** a public body, statistical institute or international organisation; **B** an authoritative private party, or the press reporting an A source; **C** a blog or a commercial site.
- **Pages:** cite the number printed on the document; when it has none, the PDF page. For data, the file and the row.
