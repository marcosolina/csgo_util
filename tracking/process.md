# Way of working

How this work is run: who does what, the iteration cycle, work items, the independent evaluator, and the rules that keep the repository and these files in order. It combines the tracking of the jellyfin-quest3 project (iterations, backlog, board, research, ADRs) with the phases and the evaluator of the `hotel-x:work-user-story` skill. Agreed with Marco on 2026-12-13.

## Roles

| Who | Role | Responsibilities |
|---|---|---|
| Marco | Product owner, tester, user | Gives the wish list and the priorities, approves each iteration plan, tests in the browser, reports bugs and feedback, gives the go-ahead for commits, pull requests and merges. |
| Claude (main session) | Developer, orchestrator | Researches, proposes plans and decisions, writes code and tests, runs the builds, starts the evaluator, keeps these files up to date. |
| Evaluator (separate agent) | Independent checker | Checks each task it is given against its `Done when` list on the running system, looking for what is broken. Never edits the code. See [evaluator.md](evaluator.md). |

## Iteration cycle

The work moves in iterations, each with one clear goal that Marco can see working at the end. Each goes through these phases in order; a phase with nothing to do is marked as skipped in the iteration file.

| Phase | What happens | Output | Exit gate |
|---|---|---|---|
| 1. Research | Investigate what the iteration touches and is still unknown. An unknown that decides the design becomes the first task, settled by measurement. | Files in [research/](research/), terms in the [glossary](glossary.md). | The open questions are answered, or turned into spikes. |
| 2. Plan | Choose the stories, write their acceptance criteria, split them into tasks in pick-up order, each with a `Done when` list and whether the evaluator runs on it; record significant choices as ADRs. | Iteration file in [iterations/](iterations/), items in the [backlog](backlog.md), ADRs in [decisions/](decisions/). | **Marco approves the plan.** No application code before this. |
| 3. Code | Implement one task at a time, with automated tests where the code allows. | Code and tests on the branch. | Builds pass, tests pass. |
| 4. Evaluate | For each task the plan gave one, a fresh evaluator agent checks the `Done when` list on the running system; Claude fixes what it finds, at most three rounds. | Reports in [evaluations/](evaluations/), verdicts in the iteration file. | Every evaluated task passes, or its open failure is shown to Marco first. |
| 5. Test | Marco checks in the browser what only a person can judge, following the checklist in the iteration file. | Results in the iteration file, bugs in the backlog. | **Marco accepts the stories.** |
| 6. Release | The automated suite (`tools/automated-tests`) passes on the local stack; commit, pull request and merge into `main` with Marco's go-ahead; Jenkins deploys; a check on the live site. | A passing suite run, merged pull request, deployed images. | The feature works on the live site. |
| 7. Review | A code structure review with a fresh eye and a short retrospective. | Findings in the iteration file, refactoring tasks in the backlog. | Goal of the next iteration agreed. |

Rules: iterations are sized by goal, small enough to finish in a few sessions. The first coding iteration is a **walking skeleton**: the thinnest viewer that goes through the whole chain (demo, parser, dem-manager, UI) and proves the riskiest parts before features are added. If something cannot be finished, it goes back to the backlog instead of stretching the iteration.

## Work items

All work is in the [backlog](backlog.md); the [board](board.md) is the dashboard of the current iteration.

**IDs.** One sequence for every item: `IX-001`, `IX-002`, and so on (IX = IxiGo). Never reused; the next free ID is at the top of the backlog. Commits, research files and ADRs reference them.

**Types.** Epic (a large capability), Story (a slice Marco can see, with acceptance criteria), Spike (research with a clear question, its output is a research file), Task (technical work: tooling, refactoring, a step of a story), Bug (does not behave as accepted, with steps to reproduce).

**States** (Azure DevOps Agile process): New, Active, Resolved (done by Claude, waiting for Marco), Closed (accepted by Marco), Removed (dropped, kept with the reason). An item that cannot progress is marked **Blocked** on the board with what it waits for.

### How a story is split into tasks

From `work-user-story`, rules that keep earning their place:

1. **Measurement first.** When a design decision depends on an unknown, the first task settles it by measurement and records the answer before anything is built on it.
2. **One task per layer** when the work spans parser, dem-manager and UI, ordered so a dependency is built before its consumer.
3. **A docs task** whenever the change alters something documented (the repo's `CLAUDE.md`, `docs/`).
4. **Numbered by pick-up order.** A task found mid-iteration goes in its real position.
5. **Done is a list of checks, agreed before the work starts.** Every task carries a `Done when` list: three to six statements that someone who never saw the code can test against the running system. "Opening `/replay/<file>` of a demo on de_inferno shows ten dots that move when Play is pressed" is a check; "the viewer works" is not. The evaluator grades exactly these.
6. **Resumable.** A task names the files it touches and the decisions already made, so a fresh session can pick it up. When a task changes a decision later tasks assumed, their text is updated before moving on.

### Definition of Ready (story)

- Acceptance criteria are written and Marco agrees with them.
- Unknowns are resolved, or a spike exists for them.
- It fits in one iteration.

### Definition of Done (story)

- Every task's `Done when` list passes; the evaluator's verdicts are in the iteration file.
- Marco has checked it in the browser and accepted it.
- Automated tests cover what the code allows; what stays manual is listed in the iteration file with the reason.
- Board, backlog, iteration file, and when needed ADRs, glossary, the repo's `CLAUDE.md` and `docs/roadmap.md` are updated.

## The independent evaluator

An agent checking what it has just built finds reasons to pass it. So a separate agent, briefed with the task's `Done when` list instead of Claude's reasoning and told to find what is broken, checks the change against the running system before Marco sees it. Its brief is [evaluator.md](evaluator.md).

**Which tasks get one is decided in the plan**, because it costs time and tokens: behaviour that can be exercised and has edges (a screen with interaction, an endpoint with refusals, the parser's output on several demos, a change across two layers). Not on a docs task, a measurement task (the measurement is the check), or a refactor without behaviour change.

**The loop.** Claude starts the evaluation environment, launches one `general-purpose` agent (never a fork) with the brief; when it fails the task, Claude fixes what it reports and runs a fresh agent with the previous failures, at most three rounds in all. A failure still open after the third round goes to Marco first. A verdict Claude believes is wrong is never dropped quietly: Marco decides, and an overruled verdict is added to the calibration list at the end of [evaluator.md](evaluator.md). The evaluator's findings outside the contract go to Marco as notes or new backlog items, never as quiet extra edits.

## Automated tests

New code comes with tests where they are cheap and useful, decided in each plan: the replay builder's pure functions (`node:test`), the coordinate and timing logic of the viewer (Jest, which `react-scripts` already ships), the tools' own tests. Above them, the Playwright suite in `tools/automated-tests` checks the running local stack as the evaluators did by hand (agreed with Marco on 2026-12-16, iteration 7): it runs before every release (`npm test`, about 2 minutes), and it must pass before the commit. The evaluator stays independent and keeps writing its own throwaway scripts; at the end of each iteration, in its docs task, the checks worth keeping move into the suite, each seen failing once (its expectation, or the answer it checks, made wrong) before it is trusted. What a person must see (how the replay looks and feels) stays on Marco's checklist.

## Parallel work

Independent pieces (research, separate files or layers, documentation, reviews) go to agents running at the same time. The main session keeps the plan and the decisions with Marco, puts the pieces together, runs the builds and the evaluation environment, and alone touches the mini PC and Git. Each agent gets a precise brief and owns its files; two agents never edit the same file. A change of a few lines is done directly.

## Documentation rules

- One topic per file, link instead of copying. Research files and ADRs follow the formats in [research/README.md](research/README.md) and [decisions/README.md](decisions/README.md).
- Every significant technical choice is an ADR, written so that someone new to the topic can follow it.
- Markdown: one line per paragraph (no hard wrap); no spaced dashes in prose (check for U+2014 and U+2013 before finishing a file).

## Source control and deploy

- Branch `marco/2d-replay-viewer`, cut from `main` on 2026-12-13. Commit messages start with the work item ID: `IX-012 Add the replay endpoint`.
- Claude does not commit, push, open a pull request or merge without Marco's go-ahead; approval is per action.
- `main` requires changes through a pull request (a GitHub rule). The GitHub CLI is not installed on the development PC, so Claude pushes a branch and Marco opens and merges the pull request, unless the CLI is installed. A push straight to `main` bypasses the rule with Marco's rights and is not done again (it happened once, on 2026-12-13, for IX-008).
- A merge into `main` deploys: Jenkins (`IxiGoDeploy`) rebuilds the images on the mini PC and replaces only the changed containers, the database kept, when nothing that makes the statistics changed; else it recreates every container with an empty database and waits for the reparse of every demo (about 30 minutes; [how it chooses](../docs/jenkins-pipeline.md#quick-or-full)). Never on a game night: the deploy refuses all Monday and while the CS2 server has human players. A merge that changes only Markdown files (these tracking files included) does not deploy.
- Each iteration is merged into `main`, and so deployed, once Marco accepts it (Marco, 2026-12-15; iterations 1 to 3 went in together, early, on 2026-12-15, PR #204). Claude opens the pull request; the merge is Marco's, or Claude's with his go-ahead.

## Environments

| Environment | Details |
|---|---|
| Development PC | Windows 11 Pro; Docker 27.2; Node 24; Java 25 only, so Java builds run in the `maven:3.9-eclipse-temurin-11` image; Playwright's Chromium in the user cache; CS2 installed in `E:\SteamLibrary`, with 22 CS2 Workshop maps downloaded. Local clones of `csgo_props` and `ixi_go` beside this repo. |
| Production | The mini PC `marco@192.168.1.24` runs every service as containers (`~/ixigo`); dem-manager reads the demos from the NAS share over NFS. Public through `https://marco.selfip.net/ixigoui` and `/ixigoproxy`. Read only from Claude unless Marco agrees otherwise. |
| Demos | 1,448 on the NAS (533 CS2, 915 CSGO), one folder per game night. Two samples in `docker/test/`. Copies for local work go in a scratch folder, never in the repository. |
