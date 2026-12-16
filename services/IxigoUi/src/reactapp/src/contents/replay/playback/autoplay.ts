import { PlaybackClock } from "./PlaybackClock";

/** The part of the document autoplay looks at: whether the page is shown, and when that changes */
export type PageVisibility = Pick<Document, "visibilityState" | "addEventListener" | "removeEventListener">;

/**
 * Plays the replay as the viewer shows (IX-043), and only while the page is shown, so the game never runs unseen:
 * a page opened in a background tab starts when it is first shown, and a replay playing when its tab is hidden
 * (another tab, the window minimised, the phone locked) pauses and carries on from there when the tab is shown
 * again. A replay paused by hand stays paused. Returns what stops listening, for the viewer's cleanup.
 */
export const playWhileShown = (clock: Pick<PlaybackClock, "play" | "pause" | "isPlaying">, page: PageVisibility = document): (() => void) => {
  let playWhenShown = page.visibilityState === "hidden";
  if (!playWhenShown) clock.play();
  const onChange = () => {
    if (page.visibilityState === "hidden") {
      if (!clock.isPlaying()) return;
      clock.pause();
      playWhenShown = true;
    } else if (playWhenShown) {
      playWhenShown = false;
      clock.play();
    }
  };
  page.addEventListener("visibilitychange", onChange);
  return () => page.removeEventListener("visibilitychange", onChange);
};
