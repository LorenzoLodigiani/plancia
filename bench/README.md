# Benchmark: does a levelled repo save tokens?

The claim behind Plancia's method: if a repo is organised in levels (a map, small indexes, detail opened by ID, history out of the way) and the sizes are kept in check, an agent goes straight to the file and the lines it needs instead of rereading the repo. This benchmark measures whether that is true, and by how much.

## What it does

1. `generate.ts` writes one invented company (Tidewater Labs: 150 tasks, 30 decisions, 60 contacts, 5 product phases, 3 months of logs, 40 meeting notes, 8 reference documents; about 150k tokens) in two layouts with **the same facts**:
   - **flat**: a sensible repo without the method. One file per topic (`TODO.md`, `DECISIONS.md`, `ROADMAP.md`, `CONTACTS.md`), history kept next to each task and phase, and a `CLAUDE.md` that lists the files with one line each. It is not a straw man: IDs, formats and a file list are all there.
   - **levelled**: the method. `CLAUDE.md` is a map with the cost of every file; level 1 indexes (panel, roadmap, decisions in one line, people table); level 2 detail opened by ID (open tasks, one file per phase, per decision, per person); level 3 history (archive, log, meetings) searched, never read in full.
2. It also writes `tasks.json`: eleven tasks with their expected answers, computed from the same data.
3. `run.ts` runs each task on each layout with Claude Code in headless mode (`claude -p`), on a fresh copy of the repo, isolated from the user's setup: no user settings, hooks, plugins, MCP servers or skills; subagents off, so every token is in the measured thread. The repo's own `CLAUDE.md` is loaded, as in real use, and no other: not the user's `~/.claude/CLAUDE.md` and not the ones of the folders the runs sit in (`claudeMdExcludes`). Runs before 2026-12-01 loaded both, this repo's `CLAUDE.md` (which describes the method) included: the same for every layout, so the comparisons hold, but the absolute numbers below are a few thousand tokens high and in 4 runs out of about 270 the agent followed an instruction of the user's file.
4. `report.ts` summarises medians per task and layout.
5. `publish-runs.ts` copies the measurements of a run into [results/runs/](results/runs/), which git keeps: every answer, right or not, with its tokens, turns and cost (`results.jsonl`), the questions as they were asked, and `calls.jsonl`: the model and Claude Code version that answered each run and every tool call with its input, paths made relative. The rest of the transcripts (system prompt, tool outputs) is not published. The tables in this README, which tool each run used first and whether it called `plancia`, can be rebuilt from these files without paying for a run.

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
- The fixed part of every session (Claude Code's own system prompt and tools: 13-17k tokens of first context in the published runs) is the same in every layout and is not something a repo structure can change.

## Results (2026-11-24, Sonnet)

> **Read this first.** These numbers measure a **layout**, not the Plancia tools: the sessions ran with no plugin, no hook and no `plancia` command, only the files. Three sessions per layout, `claude-sonnet-5-5` with Claude Code 2.1.331 (read back from the transcripts, `results/runs/*/calls.jsonl`), one invented company. These sessions loaded the user's and this repo's `CLAUDE.md` too (see point 3 above) and have not been run again since that was fixed; the clean runs are the 84 questions below, which the README and the site quote. The three sessions per layout vary: method $1.20-1.22, flat $1.31-1.59, messy $2.20-2.37, so against flat the saving is anywhere from 7% to 24%. Where the `plancia` command was measured (below), it cost 4-12% more and added no accuracy.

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

## Right answers on 84 questions (2026-12-01)

`questions.ts` writes 84 read questions with their answers from `truth.json`, in five kinds: lookup by ID (22), filters and counts over many items (23), vague questions with no ID ("what is holding up the onboarding review?", 24), history (8) and traps the repo cannot answer, where the right answer is null (7). One run per question, layout and model ([results/2026-12-01-questions.md](results/2026-12-01-questions.md)). The messy layout has no IDs: there a question names things by title and is answered with titles, and 7 questions are left out because the fact is not written there (the phase of a task, the date of an open decision). The `plancia` layout is the levelled one with its schema, the `plancia` command and the plugin's session-start hook.

```bash
npx tsx bench/questions.ts
CLAUDE_BIN=$(which claude) npx tsx bench/run.ts --questions bench/out/questions.json --variants flat,levelled,plancia --reps 1
npx tsx bench/report-questions.ts bench/runs/<timestamp>
```

| Model | Layout | Right | Read per question | Cost of the 84 |
|---|---|---|---|---|
| Sonnet | messy | 77/77 | 10.0k | $7.66 |
| Sonnet | flat | 84/84 | 2.0k | $3.48 |
| Sonnet | levelled | 84/84 | 1.3k | $3.04 |
| Sonnet | levelled + `plancia` | 84/84 | 1.3k | $3.39 |
| Opus | levelled | 84/84 | 0.9k | $6.30 |
| Opus | levelled + `plancia` | 84/84 | 0.9k | $6.57 |

- **Every answer right, in every layout and with both models** (497/497; 95% interval 95-100% for each row), the messy layout included. On these files a current model does not fail to find a fact even without IDs: the benchmark is at its ceiling, and what changes between layouts is the cost of getting there. Per question, messy reads 7.7 times what levelled reads (10.0k against 1.3k), takes 5.2 turns against 2.7 and costs 2.7 times as much ($0.099 against $0.036); flat reads 50% more than levelled.
- **What the method buys, then, is cost, not right answers**, on data like this. The 2 wrong answers of the messy layout on 2026-11-24 (blocked tasks, the tasks citing a decision) did not come back on the same kinds of question today, with Claude Code 2.1.332 instead of 2.1.331 and no outer `CLAUDE.md`. Where accuracy should break is in what this generator does not make: facts that contradict each other across files, a status written in three places, prose that only implies a decision.
- **The `plancia` command adds no accuracy here and costs 4-12% more**: the agent used it in 78 of 84 questions, and in almost all of them (Sonnet 76, Opus 78) also read the files with `grep` or `Read` to check. On these files `grep` already finds everything, because every fact has an ID and one home; where the command should earn its place is where `grep` cannot see: relations across files, registries merged from several files, a repo whose formats drift.
- **What the runs found to fix.** The first set had two questions with more than one fair answer ("the current decision about pricing", when six decision titles speak of prices). The only wrong answers of that first set were on those two questions, and they were the `plancia` layout's, with Sonnet (`vague-01`, `vague-04` in run `2026-12-01T08-47-37`). The generator now asks only about a word that one decision uses, and those questions were asked again everywhere: the 497/497 above is the second asking. And `plancia find --where "title~…"` matched nothing, since a table keeps its title under its own column: filters now read the title, and a field that does not exist gets the list of fields. The `plancia` rows are from after that fix.

Not measured yet: real repos (before and after adopting the method), with questions whose answers a person writes; messier data, where the ceiling above should break; longer sessions.
