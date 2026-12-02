---
title: /today
description: "Opens the working day: what is due, blocked and to decide, the last log's next steps and git, and proposes two to four things to do."
sidebar:
  order: 7
---

`/today` opens the day, or picks the work up after a pause. It runs in a subagent: the reading stays there, and the session gets only the summary.

## What it reads

In one go:

- `plancia today`: deadlines, blockers, decisions to take, items in progress, notes left in `.plancia/inbox/`, commits since yesterday and what others changed; at the end, [your other projects](commands.md#your-other-projects) if you turned them on;
- `plancia check`: how many problems, and the first three;
- the last entry of the log, its "Next steps" first;
- git, after a fetch: what others pushed, what is not committed, whether the branch is behind or ahead.

Then the indexes only: the first lines of `CLAUDE.md` and the panel or roadmap index, if the repo has one. A whole phase or a whole to-do is never opened: for one item, `plancia show <ID>`.

## What it cross-checks

- Deadlines within a week, or already past.
- Contradictions: a next step of the log that the roadmap does not have, a blocker that no longer blocks, a decision the log says was taken and the decisions file still has open. It reports them and does not pick one.
- Commits to pull, or work left uncommitted by an earlier session.
- A repo still to set up from the template: it proposes [/setup](skill-setup.md).
- On Monday, the weekly review of the panel.

## What it answers

```markdown
## Today, Tuesday 1 December

<2-4 lines: the phase in progress, what just happened, what blocks>

## To fix
<only if there is something>

## Other projects
<only when plancia today showed them>

## Proposal for today
1. A concrete action, with the ID and the file it comes from
```

Every proposal comes from the log, the roadmap, the panel or the to-do. New ideas are never proposed as today's work.
