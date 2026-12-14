import { test } from "node:test";
import assert from "node:assert/strict";
import { eventsInReplay, fillTicks, frameTicks, needsFillRead, replayTimeline } from "../timeline";
import { RoundEvent } from "../rounds";

const roundStart = (tick: number, started: boolean): RoundEvent => ({ event_name: "round_start", tick, is_match_started: started });

test("the replay starts at the match start, not at the first round_start, and its last frame reaches the last event", () => {
  const events = [roundStart(100, false), roundStart(200, false), roundStart(300, true), { event_name: "player_death", tick: 413 }];
  const timeline = replayTimeline(events, 8);
  assert.equal(timeline.firstTick, 200);
  assert.equal(timeline.lastTick, 413);
  // (413 - 200) / 8 = 26.6: 28 frames, the last at 416
  assert.equal(timeline.frameCount, 28);
  assert.equal(timeline.lastFrameTick, 416);
  assert.deepEqual(frameTicks(timeline, 8).slice(0, 3), [200, 208, 216]);
});

test("without a warmup the replay starts at the demo's first event; without events it fails", () => {
  assert.equal(replayTimeline([{ event_name: "player_footstep", tick: 50 }, roundStart(60, true)], 8).firstTick, 50);
  assert.throws(() => replayTimeline([], 8), /no game events/);
});

test("the fill read runs only above 1% of the frame ticks missing", () => {
  assert.equal(needsFillRead(0, 1000), false);
  assert.equal(needsFillRead(10, 1000), false);
  assert.equal(needsFillRead(11, 1000), true);
  assert.equal(needsFillRead(733, 3910), true);
  assert.deepEqual(fillTicks([216], 8), [215, 214, 213, 212, 211, 210, 209]);
});

test("the events of the replay: nothing of the warmup, up to the last frame's tick", () => {
  const timeline = replayTimeline([roundStart(100, false), roundStart(200, false), roundStart(300, true), { event_name: "player_death", tick: 413 }], 8);
  const events = [150, 199, 200, 300, 413, 416, 417].map((tick) => ({ tick }));
  assert.deepEqual(eventsInReplay(events, timeline).map((e) => e.tick), [200, 300, 413, 416]);
});
