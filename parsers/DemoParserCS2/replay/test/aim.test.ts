import { test } from "node:test";
import assert from "node:assert/strict";
import { addAims, aimTicks } from "../aim";
import { ReplayPlayer } from "../format";

const timeline = { firstTick: 1000, lastTick: 1008, frameCount: 2, lastFrameTick: 1008 };
const player = (id: number) => ({ id }) as ReplayPlayer;

test("the aim is taken every two ticks, from the first one to the last frame's", () => {
  assert.deepEqual(aimTicks(timeline), [1000, 1002, 1004, 1006, 1008]);
});

test("each look is its difference from the one before, in tenths of a degree, yaw the short way round", () => {
  const [one, other] = [player(1), player(2)];
  addAims(
    [one, other],
    {
      tick: [1000, 1002, 1004, 1006, 1008, 1000],
      user_id: [1, 1, 1, 1, 1, 2],
      yaw: [170.04, 179.9, -179.8, -179.8, -90, 5],
      pitch: [-2, -2, 10.26, 0, 0, null],
    },
    timeline
  );
  assert.deepEqual(one.aimYaw, [1700, 99, 3, 0, 898]);
  assert.deepEqual(one.aimPitch, [-20, 0, 123, -103, 0]);
  assert.deepEqual(other.aimYaw, [50, 0, 0, 0, 0]);
  assert.deepEqual(other.aimPitch, [0, 0, 0, 0, 0]);
});

test("a tick the demo lacks, and one of nobody in the replay, change nothing", () => {
  const one = player(1);
  addAims([one], { tick: [1000, 1004, 1003, 1002], user_id: [1, 1, 1, 9], yaw: [10, 20, 300, 50], pitch: [0, 0, 0, 0] }, timeline);
  assert.deepEqual(one.aimYaw, [100, 0, 100, 0, 0]);
  addAims([one], {}, timeline);
  assert.deepEqual(one.aimYaw, [0, 0, 0, 0, 0]);
});
