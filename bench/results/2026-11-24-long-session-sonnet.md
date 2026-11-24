# Long session 2026-11-24T10-46-30

Model sonnet, 3 sessions per layout, 10 requests each in one conversation (o1-brief, q2-superseded, q3-owner-due, q6-registry, q7-radius, q8-history, q5-phase, w1-close, w2-decision, q4-blocked). Medians over sessions.

| Layout | Read from repo | Total input | Context at the end | Turns | Right | Conventions kept | Cost |
|---|---|---|---|---|---|---|---|
| flat | 7.0k | 646.6k | 28.8k | 27 | 30/30 | 6/6 | $1.52 |
| levelled | 5.4k | 505.6k | 27.7k | 22 | 30/30 | 6/6 | $1.22 |
| messy | 15.3k | 940.1k | 42.9k | 28 | 30/30 | 6/6 | $2.33 |

levelled vs flat: read −23%, total input −22%, turns −19%, cost −20%.

messy vs flat: read +120%, total input +45%, turns +4%, cost +54%.

"Read from repo" = text returned by tools (Read, Bash, Grep…), about 4 characters per token. "Total input" = every token sent to the model over all turns, cache included. "Conventions kept" = after a write, the repo's own rules were followed too (archive, panel, log, date).
