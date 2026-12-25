import { PlaybackClock } from "./PlaybackClock";
import { ReplayIndex } from "./replayIndex";

/** The note over a map drawn as the walked area, by its text's key; null with a radar */
export type ReplayNote = "walkedArea" | "radarLoading" | "radarMismatch";

/** A round of the replay, with its timeline: from its start (freeze time included) to the next round's first tick */
export interface IHookRound {
  number: number;
  startTick: number;
  endTick: number;
}

/** The name of the hook on `window` */
export const TEST_HOOK = "__ixigoReplay";

/**
 * What the replay page tells an automated test (tools/automated-tests), on `window.__ixigoReplay` while a
 * replay is shown: the clock, which radar entry is drawn and which note is shown, and the moves a person
 * makes with the controls. Nothing in it is not already in the replay or on the screen; it saves the tests
 * from reading React's insides or copying the page's logic.
 */
export interface IReplayTestHook {
  /** The demo file */
  readonly file: string;
  readonly firstTick: number;
  readonly lastTick: number;
  /** The radars.json entry drawn (`<map>` or `<map>@<item>`), null for the walked area */
  readonly radar: string | null;
  /** The note shown over the walked area, null with a radar */
  readonly note: ReplayNote | null;
  /** The replay's rounds and their timelines, as the round buttons and the timeline use them */
  readonly rounds: IHookRound[];
  /** The tick shown now */
  tick(): number;
  /** The number of the round shown now, 0 before the first (the warmup) */
  round(): number;
  playing(): boolean;
  speed(): number;
  /** Shows a tick, as dragging the timeline there does */
  seek(tick: number): void;
  play(): void;
  pause(): void;
}

export interface ITestHookInputs {
  file: string;
  index: ReplayIndex;
  clock: PlaybackClock;
  radar: string | null;
  note: ReplayNote | null;
}

/** The hook for a shown replay */
export const createTestHook = ({ file, index, clock, radar, note }: ITestHookInputs): IReplayTestHook => ({
  file,
  firstTick: clock.minTick,
  lastTick: clock.maxTick,
  radar,
  note,
  rounds: index.rounds.map((round, i) => {
    const span = index.roundSpan(i);
    return { number: round.number, startTick: span.start, endTick: span.end };
  }),
  tick: () => clock.getTick(),
  round: () => index.roundIndexAt(clock.getTick()) + 1,
  playing: () => clock.isPlaying(),
  speed: () => clock.getSpeed(),
  seek: (tick) => clock.seek(tick),
  play: () => clock.play(),
  pause: () => clock.pause(),
});

/**
 * The 3D view's hook on `window` (IX-102): a function that gives what it drew last, null while the flat map is shown. The
 * tests cannot read the drawing from the graphics card, as they do from the players' canvas.
 */
export const TEST_HOOK_3D = "__ixigoReplay3d";
/** The same for what the chosen player sees (IX-020): their eyes, as the picture in the corner was last drawn from them */
export const TEST_HOOK_EYES = "__ixigoReplayEyes";

/** Puts a hook on the window; the returned function takes it off again, unless another replaced it */
const install = (host: object, name: string, hook: unknown): (() => void) => {
  const target = host as Record<string, unknown>;
  target[name] = hook;
  return () => {
    if (target[name] === hook) delete target[name];
  };
};

export const installTestHook = (host: object, hook: IReplayTestHook): (() => void) => install(host, TEST_HOOK, hook);
export const installTestHook3d = (host: object, drawn: () => unknown): (() => void) => install(host, TEST_HOOK_3D, drawn);
export const installTestHookEyes = (host: object, drawn: () => unknown): (() => void) => install(host, TEST_HOOK_EYES, drawn);

/** The note shown over the walked area for a page's map state */
export const noteFor = (radarShown: boolean, radarMismatch: boolean, radarLoading: boolean): ReplayNote | null => {
  if (radarShown) return null;
  if (radarMismatch) return "radarMismatch";
  return radarLoading ? "radarLoading" : "walkedArea";
};
