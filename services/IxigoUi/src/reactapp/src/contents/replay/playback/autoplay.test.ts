import { PageVisibility, playWhileShown } from "./autoplay";
import { PlaybackClock } from "./PlaybackClock";

/** A page whose visibility the test sets, telling its listeners as a browser does */
const fakePage = (state: DocumentVisibilityState) => {
  const listeners = new Set<() => void>();
  const page = {
    visibilityState: state,
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
  };
  const show = (next: DocumentVisibilityState) => {
    page.visibilityState = next;
    listeners.forEach((listener) => listener());
  };
  return { page: page as unknown as PageVisibility, show, listeners };
};

/** A clock from tick 1000 to 2000 at 64 ticks a second, on a time the test moves */
const newClock = () => {
  let now = 0;
  const clock = new PlaybackClock(1000, 2000, 64, () => now);
  const advance = (ms: number) => {
    now += ms;
  };
  return { clock, advance };
};

describe("playWhileShown", () => {
  it("plays at once, from the first tick at 1x, on a page that is shown", () => {
    const { clock } = newClock();
    const { page } = fakePage("visible");
    playWhileShown(clock, page);
    expect(clock.isPlaying()).toBe(true);
    expect(clock.getTick()).toBe(1000);
    expect(clock.getSpeed()).toBe(1);
  });

  it("waits for a page opened in the background to be shown", () => {
    const { clock, advance } = newClock();
    const { page, show } = fakePage("hidden");
    playWhileShown(clock, page);
    advance(5000);
    expect(clock.isPlaying()).toBe(false);
    show("visible");
    expect(clock.isPlaying()).toBe(true);
    expect(clock.getTick()).toBe(1000);
  });

  it("pauses while the page is hidden and carries on from there when it is shown", () => {
    const { clock, advance } = newClock();
    const { page, show } = fakePage("visible");
    playWhileShown(clock, page);
    advance(1000);
    show("hidden");
    expect(clock.isPlaying()).toBe(false);
    expect(clock.getTick()).toBe(1064);
    advance(6000);
    expect(clock.getTick()).toBe(1064);
    show("visible");
    expect(clock.isPlaying()).toBe(true);
    advance(500);
    expect(clock.getTick()).toBe(1096);
  });

  it("leaves a replay paused by hand paused when the page is shown again", () => {
    const { clock } = newClock();
    const { page, show } = fakePage("visible");
    playWhileShown(clock, page);
    clock.pause();
    show("hidden");
    show("visible");
    expect(clock.isPlaying()).toBe(false);
  });

  it("does nothing more once stopped, shown or hidden", () => {
    const { clock } = newClock();
    const background = fakePage("hidden");
    playWhileShown(clock, background.page)();
    expect(background.listeners.size).toBe(0);
    background.show("visible");
    expect(clock.isPlaying()).toBe(false);

    const shown = fakePage("visible");
    playWhileShown(clock, shown.page)();
    expect(shown.listeners.size).toBe(0);
    shown.show("hidden");
    expect(clock.isPlaying()).toBe(true);
  });
});
