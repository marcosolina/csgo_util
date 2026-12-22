import { IReplay } from "../../../services/dem-manager";
import { PlaybackClock } from "./PlaybackClock";
import { ReplayIndex } from "./replayIndex";
import { createTestHook, installTestHook, noteFor, TEST_HOOK } from "./testHook";

// Ticks 100 to 1100: a warmup, round 1 from 200 to 600, round 2 from 600 to the end
const index = new ReplayIndex({
  format: 2,
  demo: { file: "a.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 100,
  frameCount: 126,
  rounds: [
    { number: 1, startTick: 200, freezeEndTick: 300, endTick: 500, officialEndTick: 600, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0, timeLimits: [] },
    { number: 2, startTick: 600, freezeEndTick: 700, endTick: 1000, officialEndTick: null, winner: "T", reason: "ct_killed", scoreCT: 1, scoreT: 1, timeLimits: [] },
  ],
  players: [],
  grenadeSets: [],
  shots: [],
  hits: [],
  kills: [],
  grenades: [],
  blinds: [],
  bombCarrier: [],
  bombEvents: [],
} as IReplay);

describe("the replay's test hook", () => {
  let now = 0;
  const clock = () => new PlaybackClock(100, 1100, 64, () => now);

  beforeEach(() => {
    now = 0;
  });

  it("tells the clock's state and moves it as the controls do", () => {
    const c = clock();
    const hook = createTestHook({ file: "a.dem", index, clock: c, radar: "de_lake@3070563536", note: null });
    expect(hook.firstTick).toBe(100);
    expect(hook.lastTick).toBe(1100);
    expect(hook.radar).toBe("de_lake@3070563536");
    expect(hook.tick()).toBe(100);
    expect(hook.playing()).toBe(false);

    hook.play();
    now = 1000;
    expect(hook.playing()).toBe(true);
    expect(hook.tick()).toBe(164);

    hook.pause();
    hook.seek(500);
    expect(hook.tick()).toBe(500);
    expect(hook.playing()).toBe(false);
    expect(hook.speed()).toBe(1);

    hook.seek(5000);
    expect(hook.tick()).toBe(1100);
  });

  it("tells the rounds with their timelines, and the round shown", () => {
    const c = clock();
    const hook = createTestHook({ file: "a.dem", index, clock: c, radar: null, note: "walkedArea" });
    expect(hook.rounds).toEqual([
      { number: 1, startTick: 200, endTick: 600 },
      { number: 2, startTick: 600, endTick: 1100 },
    ]);
    expect(hook.round()).toBe(0);
    hook.seek(200);
    expect(hook.round()).toBe(1);
    hook.seek(599);
    expect(hook.round()).toBe(1);
    hook.seek(600);
    expect(hook.round()).toBe(2);
  });

  it("is put on the window and taken off again, but never takes off another page's", () => {
    const host: Record<string, unknown> = {};
    const first = createTestHook({ file: "a.dem", index, clock: clock(), radar: null, note: "walkedArea" });
    const second = createTestHook({ file: "b.dem", index, clock: clock(), radar: null, note: "walkedArea" });
    const removeFirst = installTestHook(host, first);
    expect(host[TEST_HOOK]).toBe(first);
    const removeSecond = installTestHook(host, second);
    removeFirst();
    expect(host[TEST_HOOK]).toBe(second);
    removeSecond();
    expect(TEST_HOOK in host).toBe(false);
  });

  it("names the note the page shows", () => {
    expect(noteFor(true, false, false)).toBeNull();
    expect(noteFor(false, true, false)).toBe("radarMismatch");
    expect(noteFor(false, true, true)).toBe("radarMismatch");
    expect(noteFor(false, false, true)).toBe("radarLoading");
    expect(noteFor(false, false, false)).toBe("walkedArea");
  });
});
