# Benchmark 2026-11-24T10-35-44

Model sonnet, 3 runs per task and layout. Medians.

| Task | flat: read from repo · total input · turns · right | levelled: read from repo · total input · turns · right | read from repo |
|---|---|---|---|
| o1-brief | 2.5k · 65.3k · 5 · 3/3 | 2.3k · 50.9k · 3 · 3/3 | −8% |

## Totals (sum of the per-task medians)

| Layout | Read from repo | Total input | Output | Turns | Right | Cost |
|---|---|---|---|---|---|---|
| flat | 2.5k | 65.3k | 0.4k | 5 | 3/3 | $0.07 |
| levelled | 2.3k | 50.9k | 0.4k | 3 | 3/3 | $0.07 |

levelled vs flat: read from repo −8%, total input −22%, turns −40%, cost −0%. Starting context 13.3k vs 13.9k.

"Read from repo" = text returned by tools (Read, Bash, Grep…), about 4 characters per token. "Total input" = every token sent to the model over all turns, cache included.

# Benchmark 2026-11-24T10-35-47

Model opus, 3 runs per task and layout. Medians.

| Task | flat: read from repo · total input · turns · right | levelled: read from repo · total input · turns · right | read from repo |
|---|---|---|---|
| o1-brief | 4.1k · 104.9k · 6 · 3/3 | 3.3k · 55.8k · 3 · 3/3 | −19% |

## Totals (sum of the per-task medians)

| Layout | Read from repo | Total input | Output | Turns | Right | Cost |
|---|---|---|---|---|---|---|
| flat | 4.1k | 104.9k | 0.1k | 6 | 3/3 | $0.19 |
| levelled | 3.3k | 55.8k | 0.4k | 3 | 3/3 | $0.17 |

levelled vs flat: read from repo −19%, total input −47%, turns −50%, cost −14%. Starting context 13.5k vs 14.0k.

"Read from repo" = text returned by tools (Read, Bash, Grep…), about 4 characters per token. "Total input" = every token sent to the model over all turns, cache included.
