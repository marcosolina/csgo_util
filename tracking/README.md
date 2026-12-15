# Tracking

Where the work in progress on IxiGo Util is planned and followed: the current goal is a 2D replay viewer for the CS2 demos, in the IxiGo UI. Marco is the product owner and the tester; Claude is the developer. Any new session starts from the [board](board.md).

## Files

| What | Where |
|---|---|
| Way of working: roles, iteration cycle, work items, definitions of ready and done, the evaluator, Git rules | [process.md](process.md) |
| Dashboard: current iteration and phase, what is in progress, what waits on Marco, the next step | [board.md](board.md) |
| Backlog: every epic, story, spike, task and bug, with state, `Done when` checks and the next free ID | [backlog.md](backlog.md) |
| Iteration logs: goal, scope, tasks, phase log, evaluator results, test checklist, review | [iterations/](iterations/) |
| Research results, one file per spike | [research/](research/) |
| Architecture decision records | [decisions/](decisions/) |
| The brief of the independent evaluator | [evaluator.md](evaluator.md) |
| Evaluator reports, one file per task and round | [evaluations/](evaluations/) |
| Glossary of the terms this work uses | [glossary.md](glossary.md) |

## Rules in short

- Board, backlog and the iteration file are updated in the same change as the work they describe.
- No application code before Marco approves the iteration plan.
- No commit, push, pull request or merge without Marco's go-ahead. A merge into `main` deploys to the mini PC (see [process.md](process.md#source-control-and-deploy)).
- One topic per file; link instead of copying.
- Markdown: one line per paragraph (no hard wrap); no spaced dashes in prose.
