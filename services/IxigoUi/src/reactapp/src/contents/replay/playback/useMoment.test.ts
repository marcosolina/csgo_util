import { act, renderHook } from "@testing-library/react";
import { PlaybackClock } from "./PlaybackClock";
import { useMoment } from "./useMoment";

describe("useMoment", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("draws again only when what it reads has changed, at once on a seek", () => {
    let now = 0;
    const clock = new PlaybackClock(0, 64000, 64, () => now);
    let draws = 0;
    const { result } = renderHook(() => {
      draws += 1;
      return useMoment(clock, ({ tick }) => ({ minute: Math.floor(tick / 64 / 60) }));
    });
    expect(result.current).toEqual({ minute: 0 });
    act(() => clock.play());
    const before = draws;
    // Twenty looks, a second at a time: nothing new to show
    for (let i = 0; i < 20; i++) {
      now += 1000;
      act(() => jest.advanceTimersByTime(100));
    }
    expect(draws).toBe(before);
    now += 40_000;
    act(() => jest.advanceTimersByTime(100));
    expect(result.current).toEqual({ minute: 1 });
    act(() => clock.seek(64 * 60 * 5));
    expect(result.current).toEqual({ minute: 5 });
  });
});
