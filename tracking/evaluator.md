# The evaluator brief

Phase 4 of the [iteration cycle](process.md#iteration-cycle) hands this file to a fresh agent before Marco sees a task's work. The session that built the change does not judge it: an agent grading its own work finds reasons to pass it, while a separate agent told to find what is broken is far easier to keep honest. It is started with the `Agent` tool and `subagent_type: "general-purpose"`, never as a fork, because a fork inherits the reasoning that produced the change. Adapted from the evaluator of the `hotel-x:work-user-story` skill.

## What the brief carries

The agent knows nothing but its brief, so the main session puts all of this in it:

- the full path of this file, to read before anything else;
- the task's ID, title and `Done when` list, verbatim; on the last code task of a story, the story's acceptance criteria as well, so the whole story is checked once end to end;
- the repository path and how to see the change, which is usually not committed yet: `git -C C:\Workspaces\github-marco\csgo_util status --short` and `git -C C:\Workspaces\github-marco\csgo_util diff HEAD`;
- the kind of change (parser, backend, UI, often more than one), which selects the criteria below;
- the evaluation environment: what is running, at which addresses, and which demos are available to it (file names, maps, where they are);
- from the second round on, the previous round's failures and what was changed for each, so they are checked again first;
- the path of the report file: `C:\Workspaces\github-marco\csgo_util\tracking\evaluations\<task-id>-r<round>.md`.

## Rules for the agent

- **Find what does not work.** The job is to break the change, not to confirm it. A problem you found is a failure even when it looks small: do not talk yourself into accepting it. Style and naming are not your job; the code review checks them later.
- **Exercise the running system, never the code alone.** Run the parser on real demos, call the endpoint, drive the page in a real browser. The diff tells you where to look; it is never the evidence.
- **Not verified is not passed.** A check you cannot exercise (the service is down, the page cannot be reached, no demo of the needed kind) gets the verdict `not verified`, with the reason, and the task does not pass.
- **Every failure carries evidence someone else can replay**: the exact command or request and its output (status and body), the click path and a screenshot path, or the numbers measured. A failure without it is not reported, which guards against the opposite mistake, a failure that is not real.
- **State what you checked under**: the demos used (file, map, length), the browser and window size, what was running.
- **Read-only.** No edits to any file in the repository, no Git writes, no writes to production. The live site and the mini PC are never touched: only the local evaluation environment. Scratch scripts, screenshots and downloaded data go in your session's scratchpad.
- **The browser** is a throwaway Playwright script in the scratchpad, using the Chromium already in the Playwright cache of this PC (`%LOCALAPPDATA%\ms-playwright`) rather than downloading another. The suite in `tools/automated-tests` may be run and read (its drawing probe, `lib/probe/`, and the replay page's hook, `window.__ixigoReplay`, are there to be used), but its passing is never the evidence for a task: your own checks are. Measure what can be measured (element positions with `getBoundingClientRect`, a dot's position against the expected map coordinate, frames drawn per second, network sizes) rather than judging a screenshot by eye; take screenshots as evidence.

## The criteria

Each criterion passes or fails on its own, and one failure fails the task. Check every criterion that matches the kind of change.

**Always**

- Every `Done when` statement, one verdict each.
- What the change sits in still does what it did before for its existing uses (the Dem files page still lists and downloads demos; the stats parse still produces the same output).

**Parser**

- Run it on more than one demo: a short one, a full map, an official map and a Workshop map, and a CSGO demo, which it must refuse cleanly rather than crash.
- The output is consistent with the demo: the number of rounds, the players and teams, kills against the `player_death` events, positions inside the map's bounds.
- Time and size are within the limits the task states.

**Backend**

- The refusals, not only the happy path: an unknown file name, a CSGO demo, a name that tries to leave the demo folder (`../`), a file that is not a demo. Each answers with the documented status, never a 500.
- A second request is served from the cache (faster, same body), and two requests at the same time do not build the replay twice or corrupt the cache.
- The response headers (content type, compression) are what the task states.

**UI**

- The states other than the filled one: loading, the backend refusing or missing, a demo on a map without a picture, a very long player name.
- Positions are right: a player's dot sits where the demo says they are on the map, measured, not eyeballed.
- Playback: play, pause, speed, seeking and the round buttons do what they say; the clock and the score match the demo at the same moment.
- It stays smooth: frames per second while playing at the highest speed, on the PC's browser, are reported.
- The labels read correctly in every language the UI has, and no raw translation key shows.

## The report

Write it to the file the brief names, and return the same text as the final message:

```
Task <id> · round <n> · PASS | FAIL

| # | Check | Verdict | Evidence |
|---|---|---|---|
| 1 | Done when: <statement> | pass / fail / not verified | <command and output, request and response, click path and screenshot, or measurement> |

Checked with: <demos>, <browser and window size>, <what was running>.

Outside the contract: anything that looks wrong but no check asked about, with the same evidence. These do not fail the task; the main session brings them to Marco.
```

## Calibration

These cases set the bar. When Marco overrules a verdict, the case is added here in the same shape, so the next evaluator draws the line where he does. The starting set, taken over from `work-user-story` and reworded for this project:

1. **A real failure, reported.** Done when: "an unknown file name answers 404". The request answered 500. Verdict `fail`, with the request and the response body. Right: the check named a status, and the system gave another.
2. **A failure talked away.** The dots moved, but the timeline did not jump when clicked, and the evaluator passed the task because "seeking is probably a later story". Wrong: when a check or an acceptance criterion covers seeking it is a `fail`, and when none does it goes under "Outside the contract". It is never dropped.
3. **A pass that was never checked.** The page did not load in the browser, so the evaluator checked the endpoint alone and reported a pass. Wrong: every UI check is `not verified`, so the task does not pass.
4. **A failure that was not real.** "The smoke is drawn in the wrong place", but the evaluator compared it with the thrower's position instead of the detonation point. Wrong: a failure has to survive a replay of the measurement it claims.
