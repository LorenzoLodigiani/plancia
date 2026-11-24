# Benchmark 2026-11-24T10-43-54

Model sonnet, 3 runs per task and layout. Medians. Each cell: read from repo · total input · turns · right.

| Task | flat | levelled | messy |
|---|---|---|---|
| q1-due-soon | 0.4k · 27.4k · 2 · 3/3 | 0.4k · 28.4k · 2 · 3/3 | 2.4k · 87.9k · 5 · 3/3 |
| q2-superseded | 1.2k · 70.1k · 5 · 3/3 | 0.8k · 42.9k · 3 · 3/3 | 4.3k · 45.6k · 3 · 3/3 |
| q3-owner-due | 0.3k · 54.2k · 4 · 3/3 | 0.0k · 27.7k · 2 · 3/3 | 1.0k · 55.8k · 4 · 3/3 |
| q4-blocked | 0.3k · 27.1k · 2 · 3/3 | 0.3k · 28.1k · 2 · 3/3 | 5.4k · 155.7k · 8 · 2/3 |
| q5-phase | 7.1k · 35.8k · 2 · 3/3 | 1.3k · 43.6k · 3 · 3/3 | 5.8k · 69.7k · 4 · 3/3 |
| q6-registry | 0.5k · 41.7k · 3 · 3/3 | 0.3k · 42.2k · 3 · 3/3 | 6.0k · 70.0k · 5 · 3/3 |
| q7-radius | 0.4k · 54.9k · 4 · 3/3 | 0.3k · 56.7k · 4 · 3/3 | 3.7k · 82.5k · 5 · 2/3 |
| q8-history | 0.3k · 54.1k · 4 · 3/3 | 0.0k · 27.6k · 2 · 3/3 | 0.8k · 55.1k · 4 · 3/3 |
| o1-brief | 3.5k · 82.6k · 5 · 3/3 | 2.6k · 51.0k · 5 · 3/3 | 9.8k · 176.2k · 8 · 3/3 |
| w1-close | 0.9k · 72.4k · 5 · 3/3 | 1.3k · 79.0k · 5 · 3/3 | 1.9k · 93.3k · 6 · 3/3 |
| w2-decision | 1.0k · 56.7k · 4 · 3/3 | 1.6k · 80.4k · 5 · 3/3 | 4.0k · 68.4k · 4 · 3/3 |

## Totals (sum of the per-task medians)

| Layout | Read from repo | Total input | Output | Turns | Right | Conventions kept (writes) | Cost |
|---|---|---|---|---|---|---|---|
| flat | 15.9k | 576.9k | 1.2k | 40 | 33/33 | 6/6 | $0.63 |
| levelled | 8.8k | 507.6k | 1.2k | 36 | 33/33 | 6/6 | $0.62 |
| messy | 45.0k | 960.3k | 1.8k | 56 | 31/33 | 6/6 | $0.91 |

levelled vs flat: read −45%, total input −12%, turns −10%, cost −1%.

messy vs flat: read +182%, total input +66%, turns +40%, cost +45%.

"Read from repo" = text returned by tools (Read, Bash, Grep…), about 4 characters per token. "Total input" = every token sent to the model over all turns, cache included. "Conventions kept" = after a write, the repo's own rules were followed too (archive, panel, log, date).
