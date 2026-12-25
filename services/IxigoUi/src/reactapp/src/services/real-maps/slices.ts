/** Work on the page is stopped after so many milliseconds, for the browser to draw */
const SLICE_MS = 7;

/** Lets the browser draw a frame when the work since the last one has taken its share: `await pause()` between two pieces of it */
export type Pause = () => Promise<void>;

/** `share`: how many such slices to a frame; more while the person waits for the work, fewer while they watch */
export const slices = (share: () => number = () => 1): Pause => {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < SLICE_MS * share()) return;
    await new Promise<void>((go) => {
      // A tab in the background draws nothing, and gets no frame
      const timer = window.setTimeout(done, 100);
      const frame = requestAnimationFrame(done);
      function done() {
        window.clearTimeout(timer);
        cancelAnimationFrame(frame);
        // After the frame is drawn, not before it
        window.setTimeout(go);
      }
    });
    since = performance.now();
  };
};
