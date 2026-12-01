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

## Results (2026-11-24, Sonnet)

Full tables in [results/](results/). Three layouts with the same facts: **messy** (a repo grown without a method: no IDs, free-form lines, decisions as a diary), **flat** (sensible: IDs, strict line formats, a file list) and **levelled** (the method).

**A working session** (10 requests in one conversation: morning brief, questions, closing a task, recording a decision; 3 sessions per layout):

| | Read from repo | Total input | Turns | Cost | Right |
|---|---|---|---|---|---|
| messy | 15.3k | 940k | 28 | $2.33 | 30/30 |
| flat | 7.0k | 647k | 27 | $1.52 | 30/30 |
| levelled | 5.4k | 506k | 22 | $1.22 | 30/30 |

Levelled against messy: **−65% read, −46% total input, −48% cost**, same accuracy. Against flat: −23% read, −22% total input, −20% cost.

**Single tasks** (11 tasks, 3 runs each): levelled against messy −80% read, −47% total input, −36% turns; against flat −45% read, −12% total input. The messy layout also got 2 answers wrong out of 33 (blocked tasks and the "radius" of a decision); the other two none.

What this says:

- **IDs and strict formats do most of the work.** With them, a capable model finds what it needs with `grep` and never reads big files in full; without them it reads 3-6 times more and takes more turns, and it starts to miss things.
- **Levels add a further ~20% over a session**: the map sends the agent to the right file at the first try, so it makes fewer turns, and each turn resends the whole context.
- The saving is on the tokens spent on the project's state. The fixed part of a session (Claude Code's own prompt and tools) is the same for every layout.
- Every write kept the repo's conventions in every layout (archive, panel, log, dates): with explicit rules in `CLAUDE.md`, the agent updates the related files on its own.

## Retrieval accuracy (2026-12-01)

`accuracy.ts` measures retrieval with no model calls ([results/2026-12-01-accuracy.md](results/2026-12-01-accuracy.md)). `generate.ts` also writes `truth.json`, every fact as it was drawn.

- **The indexer against the truth.** The levelled layout, indexed with [schemas/levelled.yaml](schemas/levelled.yaml): 299/299 items found, none invented, 1399/1399 fields right, 74/74 task→decision citations and 3/3 supersessions, with no false ones. The first run found 1396/1399: a status written as "superseded by D22" was kept as text but not understood as closed, and a status that starts with a known word now has that word's kind. The 9 read questions answered from the index alone, as `plancia` reads it: 9/9.
- **The agents' retrieval**, from the tool calls recorded in the runs above. With the method the first call touched a file holding the answer in 51/51 single requests (flat 31/51, messy 20/27), with 1.7 calls and 0.6k tokens read on average (flat 2.5 and 1.6k, messy 4.0 and 4.2k). Every request reached its answer in every layout. The 2 wrong answers of the messy layout came after the right file had been read: the agent missed lines that had no fixed format.

Read it as: on a repo in the method's formats, finding is not the weak point. What is left to measure is what this benchmark cannot show: questions without an ID or a field to look for, real repos, the agent using `plancia` instead of `grep`.

Not measured yet: real repos (before and after adopting the method), other models in full, longer sessions.
