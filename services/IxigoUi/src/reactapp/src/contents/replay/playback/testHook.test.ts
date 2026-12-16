import { PlaybackClock } from "./PlaybackClock";
import { createTestHook, installTestHook, noteFor, TEST_HOOK } from "./testHook";

describe("the replay's test hook", () => {
  let now = 0;
  const clock = () => new PlaybackClock(100, 1100, 64, () => now);

  beforeEach(() => {
    now = 0;
  });

  it("tells the clock's state and moves it as the controls do", () => {
    const c = clock();
    const hook = createTestHook({ file: "a.dem", clock: c, radar: "de_lake@3070563536", note: null });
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

  it("is put on the window and taken off again, but never takes off another page's", () => {
    const host: Record<string, unknown> = {};
    const first = createTestHook({ file: "a.dem", clock: clock(), radar: null, note: "walkedArea" });
    const second = createTestHook({ file: "b.dem", clock: clock(), radar: null, note: "walkedArea" });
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
