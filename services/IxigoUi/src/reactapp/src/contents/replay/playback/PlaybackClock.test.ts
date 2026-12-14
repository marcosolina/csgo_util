import { PlaybackClock } from "./PlaybackClock";

const fakeTime = () => {
  let now = 0;
  return { now: () => now, advance: (ms: number) => (now += ms) };
};

describe("PlaybackClock", () => {
  it("advances 64 ticks a second at 1x and 256 at 4x", () => {
    const time = fakeTime();
    const clock = new PlaybackClock(0, 10000, 64, time.now);
    clock.play();
    time.advance(1000);
    expect(clock.getTick()).toBe(64);
    clock.setSpeed(4);
    time.advance(1000);
    expect(clock.getTick()).toBe(320);
  });

  it("keeps the tick while paused", () => {
    const time = fakeTime();
    const clock = new PlaybackClock(0, 10000, 64, time.now);
    clock.play();
    time.advance(500);
    clock.pause();
    time.advance(5000);
    expect(clock.getTick()).toBe(32);
    expect(clock.isPlaying()).toBe(false);
  });

  it("stops at the end, and starts again from the beginning", () => {
    const time = fakeTime();
    const clock = new PlaybackClock(100, 164, 64, time.now);
    const changes: boolean[] = [];
    clock.subscribe(() => changes.push(clock.isPlaying()));
    clock.play();
    time.advance(2000);
    expect(clock.getTick()).toBe(164);
    expect(clock.isPlaying()).toBe(false);
    clock.play();
    expect(clock.getTick()).toBe(100);
    expect(changes).toEqual([true, false, true]);
  });

  it("seeks within its bounds", () => {
    const clock = new PlaybackClock(100, 200, 64, () => 0);
    clock.seek(50);
    expect(clock.getTick()).toBe(100);
    clock.seek(150);
    expect(clock.getTick()).toBe(150);
    clock.seek(500);
    expect(clock.getTick()).toBe(200);
  });
});
