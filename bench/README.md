# Benchmark: does a levelled repo save tokens?

The claim behind Plancia's method: if a repo is organised in levels (a map, small indexes, detail opened by ID, history out of the way) and the sizes are kept in check, an agent goes straight to the file and the lines it needs instead of rereading the repo. This benchmark measures whether that is true, and by how much.

## What it does

1. `generate.ts` writes one invented company (Tidewater Labs: 150 tasks, 30 decisions, 60 contacts, 5 product phases, 3 months of logs, 40 meeting notes, 8 reference documents; about 150k tokens) in two layouts with **the same facts**:
   - **flat**: a sensible repo without the method. One file per topic (`TODO.md`, `DECISIONS.md`, `ROADMAP.md`, `CONTACTS.md`), history kept next to each task and phase, and a `CLAUDE.md` that lists the files with one line each. It is not a straw man: IDs, formats and a file list are all there.
   - **levelled**: the method. `CLAUDE.md` is a map with the cost of every file; level 1 indexes (panel, roadmap, decisions in one line, people table); level 2 detail opened by ID (open tasks, one file per phase, per decision, per person); level 3 history (archive, log, meetings) searched, never read in full.
2. It also writes `tasks.json`: eleven tasks with their expected answers, computed from the same data.
3. `run.ts` runs each task on each layout with Claude Code in headless mode (`claude -p`), on a fresh copy of the repo, isolated from the user's setup: no user settings, hooks, plugins, MCP servers or skills; subagents off, so every token is in the measured thread. The repo's own `CLAUDE.md` is loaded, as in real use.
4. `report.ts` summarises medians per task and layout.

```bash
npx tsx bench/generate.ts
CLAUDE_BIN=$(which claude) npx tsx bench/run.ts --model sonnet --reps 3
npx tsx bench/report.ts bench/runs/<timestamp>
```

## The tasks

| ID | What the agent has to do |
|---|---|
| q1-due-soon | List the tasks due in the next 7 days |
| q2-superseded | Status of a decision and what superseded it |
| q3-owner-due | Owner and due date of one task |
| q4-blocked | List the blocked tasks |
| q5-phase | Which product phase is in progress and which steps are blocked |
| q6-registry | Investors at a given stage |
| q7-radius | Open tasks that refer to a decision |
| q8-history | When a done task was completed |
| o1-brief | Start-of-day brief: due, blocked, open decisions, product phase and its blocked steps |
| w1-close | Close a task, following the repo's conventions |
| w2-decision | Record a new decision |

Answers are scored mechanically: exact match for the reads; for the writes, the state of the files afterwards.

## What is measured

- **Read from repo**: the text the tools returned to the model (Read, Bash, Grep…), about 4 characters per token. This is what the structure can change.
- **Total input**: every token sent to the model over all turns, cache included. It grows with the number of turns, because each turn resends the whole context.
- Turns, output tokens, cost, accuracy.

## Limits, stated

- The company and its text are generated: real prose is less repetitive, and a real repo is messier than either layout.
- The flat layout was written by the same people who propose the method. It is described above so anyone can judge whether it is fair, and the generator is open to changes.
- One model per run; results can differ between models and between versions of Claude Code.
- The fixed part of every session (Claude Code's own system prompt and tools, about 30k tokens here) is the same in both layouts and is not something a repo structure can change.

## Results so far (2026-11-24)

Full tables in [results/](results/). Every answer was right in both layouts (66/66 with Sonnet, 6/6 with Opus).

| | Read from repo | Total input | Turns | Cost |
|---|---|---|---|---|
| Ten targeted tasks, Sonnet, levelled vs flat | −51% | −17% | −17% | −4% |
| Start-of-day brief, Sonnet | −8% | −22% | 5 → 3 | ≈ same |
| Start-of-day brief, Opus | −20% | −47% | 6 → 3 | −11% |

What this says, honestly:

- On a repo that already has IDs, strict line formats and a file list, a capable model finds what it needs with `grep` in both layouts: it never reads big files in full, so the text read is small either way (a few thousand tokens).
- The levels save **turns**, not reading: the map sends the agent to the right file at the first try. Each turn resends the whole context, so fewer turns means less total input. The gain grows with the model's habit of exploring (Opus more than Sonnet) and with the size of the context being resent.
- The cost difference is small on single tasks because the fixed context is cached.

Not measured yet: a messy baseline (no IDs, free-form notes), long sessions with many tasks in a row, and real repos.
