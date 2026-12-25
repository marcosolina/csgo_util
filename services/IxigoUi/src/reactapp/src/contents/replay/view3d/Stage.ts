import { IRealMap, RealMapAway } from "../../../services/real-maps";
import { ICanvasSize } from "../canvas/projection";
import { IEyes } from "../playback/playerEyes";
import { ReplayIndex } from "../playback/replayIndex";
import { FIRST_HOLD, heldMoved, heldTurned, IHold } from "./camera";
import { IDrawn3d, IFloorsShown, IFrame, IView3dInputs, View3d } from "./View3d";

/** The change from one view to the other, in seconds */
const CHANGE_SECONDS = 0.6;
/** The 3D view is drawn at the most at this many pixels a CSS pixel: a phone's third one is not seen, and costs as much again */
const MOST_RATIO = 2;

/** Asked for while the browser has the graphics card's memory, the 3D view is waited for this long, in milliseconds */
const MEMORY_WAIT_MS = 3000;

/** What became of the 3D view without the person: there can be none here; its memory was taken away, does not come though asked for, was given back */
export type StageNews = "failed" | "lost" | "late" | "back";

/** How the real map comes along: so much of it is here (0 to 1), it is drawn, or it could not be */
export type RealNews = { status: "loading"; share: number } | { status: "shown" } | { status: "failed" };

/** Where a map's real walls come from: loaded when they are first shown, and again when the browser has taken the graphics card's memory */
export interface IRealSource {
  load(options: { signal: AbortSignal; onBytes: (share: number) => void }): Promise<IRealMap>;
}

/** The files are this much of the work of showing a real map, the graphics card's part the rest */
const FILES_SHARE = 0.6;
/** The memory taken away so soon after a real map was put in it, in milliseconds: it was too much for this graphics card */
const TOO_MUCH_MS = 15000;

/** While the map is turned both it and what a player sees are drawn anew: with frames longer than this on average, in seconds, the graphics card cannot do both... */
const SLOW_FRAME = 1 / 54;
/** ...and what the player sees is drawn at every second frame meanwhile, about as often as the replay has their aim, or at the worst at every third */
const EYES_EVERY_MOST = 3;
/** Judged by so many frames of turning, the first few left out: they can be the movement's own beginning. At every second frame already it is judged for longer, and more finely */
const PACE_FRAMES = { first: 6, judged: 24 };
const FINE = { judged: 90, slow: 1 / 58.6 };
/** A longer frame counts as one this long, in seconds: a slow graphics card shows in many frames, while the browser or another program can hold the page up for a tenth of a second once */
const LATE_FRAME = 1 / 30;
/** So long after the map was last moved it is still being turned, in seconds: a slow hand does not move it at every frame */
const STILL_TURNING = 0.25;

/** The real walls are worth going closer to than the ground is */
const MOST_ZOOM_REAL = 12;

/** The change starts and ends gently */
const eased = (share: number) => share * share * (3 - 2 * share);

/** Whether the browser can have a 3D view at all */
export const hasWebGl2 = (): boolean => typeof WebGL2RenderingContext !== "undefined";

/**
 * The 3D view on its canvas (IX-102): made the first time it is shown, it turns up out of the flat map and lies down into
 * it again, and it is held as the person's hand moves it. Outside React: it changes at every frame.
 */
export class Stage {
  private view: View3d | null = null;
  private hold: IHold = FIRST_HOLD;
  /** As it was held when last drawn: the hand can have moved it since */
  private holdDrawn: IHold = FIRST_HOLD;
  private isWanted = false;
  /** From 0, the flat map, to 1, evenly */
  private change = 0;
  /** Counts the hand's movements, and those already drawn */
  private moves = 0;
  private movesDrawn = 0;
  private areNamesGliding = false;
  private size: ICanvasSize = { width: 0, height: 0 };
  private isMaking = false;
  private isDisposed = false;
  /** Shown when the browser took the memory away, or asked for since: it comes back with it */
  private isMissed = false;
  private waiting = 0;
  /** The view the page opens on is there at once, without the movement */
  private isOpening = true;
  private source: IRealSource | null = null;
  /** The view the real map was last asked for, and when it was all there */
  private realFor: View3d | null = null;
  private realSince = -Infinity;
  private readonly giveUp = new AbortController();
  /** The picture of what a player sees is on the page: the view is needed also while the flat map is shown */
  private isLooking = false;
  /** At one frame in so many what a player sees is drawn while the map is turned; how many frames and seconds of turning that was judged by; and how many frames it has been left out for */
  private eyesEvery = 1;
  private paced = { frames: 0, seconds: 0 };
  /** Whether the map is another one at this frame than at the last, and for how long it has not been */
  private isMapMoved = false;
  private stillFor = Infinity;
  private eyesSkipped = 0;
  /** What the picture on the page is of: the same again is not drawn */
  private eyesKey = "";
  private eyesTarget: HTMLCanvasElement | null = null;
  /** What a player saw when it was last drawn, for the automated tests */
  eyesDrawn: IEyes | null = null;

  /** `onNews`: the page shows the flat map with its controls when there is no 3D view, or none for now, and the 3D view when it is back */
  constructor(private readonly element: HTMLCanvasElement, private readonly index: ReplayIndex, private readonly inputs: IView3dInputs, private readonly onNews: (news: StageNews) => void, private readonly onReal: (news: RealNews) => void = () => undefined) {
    element.addEventListener("webglcontextlost", this.lost);
    element.addEventListener("webglcontextrestored", this.restored);
  }

  /** Shows the 3D view, or the flat map again */
  show(isThree: boolean) {
    this.isWanted = isThree;
    const atOnce = this.isOpening;
    this.isOpening = false;
    // The person's own choice again, not the browser's
    if (isThree) this.isMissed = false;
    this.bringReal();
    if (isThree) this.begin(atOnce);
  }

  /** Whether the page shows what a player sees: that needs the view, and the real map, whichever map is shown */
  look(isLooking: boolean) {
    this.isLooking = isLooking;
    if (!isLooking) this.eyesDrawn = null;
    this.forgetEyes();
    this.bringReal();
    if (isLooking) this.begin(false);
  }

  /** Draws what a player sees on a canvas of its own; before draw, since it goes through this one's */
  drawEyes(target: HTMLCanvasElement, player: number, frame: IFrame) {
    if (!this.view || !this.isLooking) return;
    const ratio = Math.min(MOST_RATIO, window.devicePixelRatio || 1);
    const [width, height] = [Math.round(target.clientWidth * ratio), Math.round(target.clientHeight * ratio)];
    if (width === 0 || height === 0) return;
    const { tick, playing, speed, since } = frame;
    const key = [player, tick, playing, speed, width, height, this.view.realVersion].join();
    const isLeftOut = this.isLeftOut(since);
    if (target === this.eyesTarget && key === this.eyesKey) return;
    // Only of a game that goes on, whose next frames make up for it: paused, or of another player, it is drawn at once
    if (isLeftOut && playing && target === this.eyesTarget && this.eyesDrawn?.player === player) return;
    this.eyesSkipped = 0;
    this.fit(frame.canvas);
    if (target.width !== width || target.height !== height) {
      target.width = width;
      target.height = height;
    }
    this.eyesDrawn = this.view.drawEyes(target, player, frame);
    this.eyesTarget = target;
    this.eyesKey = this.eyesDrawn || this.view.hasReal ? key : "";
    // Who has joined and is not in the round yet sees nothing: not what the player before them saw
    if (!this.eyesDrawn) target.getContext("2d")?.clearRect(0, 0, width, height);
  }

  /** The canvases of the page are empty again: what a player sees is drawn at the next frame, whatever it was */
  forgetEyes() {
    this.eyesKey = "";
  }

  /** Whether what a player sees can be left as it is for this frame, `since` so many seconds after the last one: the map is being turned, and the graphics card does not do both at every frame */
  private isLeftOut(since: number): boolean {
    const { paced } = this;
    // While the map's pictures still come, frames are long for another reason
    this.stillFor = this.isMapMoved ? 0 : this.stillFor + since;
    if (!this.isShown || !this.view?.isRealWhole || this.stillFor > STILL_TURNING) {
      paced.frames = paced.seconds = 0;
      return false;
    }
    paced.frames++;
    if (paced.frames > PACE_FRAMES.first) paced.seconds += Math.min(since, LATE_FRAME);
    const [judged, slow] = this.eyesEvery > 1 ? [FINE.judged, FINE.slow] : [PACE_FRAMES.judged, SLOW_FRAME];
    if (paced.frames === PACE_FRAMES.first + judged) {
      // Once too much, it stays so: else it would go to and fro
      if (paced.seconds / judged > slow) this.eyesEvery = Math.min(EYES_EVERY_MOST, this.eyesEvery + 1);
      paced.frames = paced.seconds = 0;
    }
    return this.isMapMoved && ++this.eyesSkipped < this.eyesEvery;
  }

  private begin(atOnce: boolean) {
    if (this.view || this.isMaking) return;
    // After the browser has drawn the button pressed: on a slow phone the making takes a second
    this.isMaking = true;
    window.requestAnimationFrame(() => window.setTimeout(() => this.make(atOnce)));
  }

  /** The map's real walls, for this view to draw when it is shown; null while there are none */
  setReal(source: IRealSource | null) {
    this.source = source;
    this.bringReal();
  }

  /** Whether the map's real walls are there to be drawn */
  get hasReal(): boolean {
    return this.view?.hasReal ?? false;
  }

  /** The number of the floor the real map is open at; null without one, or with its floors apart */
  get openFloor(): number | null {
    return this.isShown ? this.view?.openFloor ?? null : null;
  }

  /** Whether there is a 3D view to draw instead of the flat one */
  get isShown(): boolean {
    return this.view !== null && this.change > 0;
  }

  /** What was drawn last, for the automated tests; null while the flat map is shown */
  get drawn(): (IDrawn3d & { hold: IHold; change: number }) | null {
    return this.isShown && this.view?.drawn ? { ...this.view.drawn, hold: this.holdDrawn, change: this.change } : null;
  }

  /** Goes on with what moves by itself, by so many seconds; whether there is something new to draw */
  advance(seconds: number, floors: IFloorsShown): boolean {
    const goal = this.isWanted && this.view ? 1 : 0;
    const isChanging = this.change !== goal;
    if (isChanging) {
      const step = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 1 : seconds / CHANGE_SECONDS;
      this.change = goal > this.change ? Math.min(1, this.change + step) : Math.max(0, this.change - step);
    }
    const isPulling = this.view?.pull(seconds, floors) ?? false;
    const isMoved = this.moves !== this.movesDrawn;
    this.movesDrawn = this.moves;
    this.isMapMoved = isChanging || isPulling || isMoved;
    return isChanging || isPulling || isMoved || (this.isShown && this.areNamesGliding);
  }

  /** Draws the moment, on its own canvas and, with `ctx`, over it on the players' */
  draw(ctx: CanvasRenderingContext2D, frame: IFrame) {
    const { element, view } = this;
    if (!view) return;
    this.fit(frame.canvas);
    element.style.visibility = "visible";
    // The flat map shows through it as it starts to rise
    element.style.opacity = String(Math.min(1, this.change * 4));
    this.holdDrawn = this.hold;
    this.areNamesGliding = view.draw(ctx, this.hold, eased(this.change), frame);
  }

  /** While the flat map is shown, this one's canvas is not in its way */
  hide() {
    this.element.style.visibility = "hidden";
  }

  /** The hand turns and tilts the map, by so many radians */
  turn(turn: number, tilt: number) {
    this.hold = heldTurned(this.hold, turn, tilt);
    this.moves++;
  }

  /** The hand moves what is at a place of the canvas to another, and zooms so many times */
  move(from: [number, number], to: [number, number], times = 1) {
    if (!this.view) return;
    this.hold = heldMoved(this.view.world, this.size, this.hold, from, to, times, this.hasReal ? MOST_ZOOM_REAL : undefined);
    this.moves++;
  }

  /** The canvas's middle, where the keyboard zooms */
  get middle(): [number, number] {
    return [this.size.width / 2, this.size.height / 2];
  }

  /** The map as it was first shown */
  reset() {
    this.hold = FIRST_HOLD;
    this.moves++;
  }

  dispose() {
    this.element.removeEventListener("webglcontextlost", this.lost);
    this.element.removeEventListener("webglcontextrestored", this.restored);
    this.isDisposed = true;
    window.clearTimeout(this.waiting);
    this.giveUp.abort();
    this.view?.dispose();
    this.view = null;
    this.hide();
  }

  private make(atOnce: boolean) {
    this.isMaking = false;
    window.clearTimeout(this.waiting);
    if (this.view || !(this.isWanted || this.isLooking) || this.isDisposed) return;
    try {
      const gl = this.element.getContext("webgl2", { alpha: false, antialias: true, stencil: true });
      if (!gl) throw new Error("3D view: no WebGL2");
      if (gl.isContextLost()) {
        this.waiting = window.setTimeout(this.late, MEMORY_WAIT_MS);
        return;
      }
      this.view = new View3d(gl, this.index, this.inputs);
      if (atOnce) {
        this.change = 1;
        this.moves++;
      }
      this.bringReal();
    } catch (error) {
      console.error(error);
      this.isWanted = this.isLooking = false;
      this.onNews("failed");
    }
  }

  /** The browser took the graphics card's memory away (a phone does from a page in the background): the flat map until it gives it back */
  private readonly lost = (event: Event) => {
    // Without this it never does
    event.preventDefault();
    this.isMissed = this.isWanted;
    // Without the real map there is room again
    if (performance.now() - this.realSince < TOO_MUCH_MS) {
      this.source = null;
      this.onReal({ status: "failed" });
    } else if (this.view && this.realFor === this.view && this.source) {
      this.onReal({ status: "loading", share: 0 });
    }
    // What it was still loading is not to go on in the memory given back
    this.view?.dispose();
    this.view = null;
    this.change = 0;
    this.moves++;
    if (this.isMissed) this.onNews("lost");
  };

  /** Loads the real map and has the view draw it, once for each view, when the person first looks at it */
  private async bringReal() {
    const { source, view } = this;
    if (!source || !view || !(this.isWanted || this.isLooking) || this.realFor === view) return;
    this.realFor = view;
    // Told every hundredth: the page draws its line again each time
    let told = -1;
    let isShown = false;
    const tell = (share: number) => {
      const now = Math.floor(share * 100);
      if (now === told || this.view !== view || isShown) return;
      told = now;
      this.onReal({ status: "loading", share });
    };
    const isWaitedFor = () => this.isShown;
    // The pictures are unpacked while the last files still come
    let files = 0;
    let pictures = 0;
    const both = () => tell(files * FILES_SHARE + pictures * (1 - FILES_SHARE));
    try {
      tell(0);
      view.prepareReal();
      const onBytes = (share: number) => {
        files = share;
        both();
      };
      const map = await source.load({ signal: this.giveUp.signal, onBytes });
      if (this.view !== view) return;
      this.realSince = performance.now();
      const onStep = (share: number) => {
        this.realSince = performance.now();
        pictures = share;
        both();
        // A replay that stands still shows them too
        if (isShown) this.moves++;
      };
      const onShown = () => {
        if (this.view !== view) return;
        isShown = true;
        this.moves++;
        this.onReal({ status: "shown" });
      };
      await view.setReal(map, isWaitedFor, { onStep, onShown });
      if (this.view === view) this.moves++;
    } catch (error) {
      if (this.isDisposed || this.view !== view) return;
      // Files that did not come are asked for again when the 3D view is next shown
      if (error instanceof RealMapAway) this.realFor = null;
      // The ground is still there to play on
      console.error(error);
      this.onReal({ status: "failed" });
    }
  }

  private readonly late = () => {
    if (!this.isWanted) return;
    this.isWanted = false;
    this.isMissed = true;
    this.onNews("late");
  };

  private readonly restored = () => {
    // Asked for again meanwhile, it is only waited for
    if (this.isWanted || this.isLooking) this.make(this.isWanted);
    if (!this.isWanted && this.isMissed) {
      this.isOpening = true;
      this.onNews("back");
    }
  };

  private fit(canvas: ICanvasSize) {
    this.size = canvas;
    const { element } = this;
    const ratio = Math.min(MOST_RATIO, window.devicePixelRatio || 1);
    const [width, height] = [Math.round(canvas.width * ratio), Math.round(canvas.height * ratio)];
    if (element.width === width && element.height === height) return;
    element.width = width;
    element.height = height;
    element.style.width = `${canvas.width}px`;
    element.style.height = `${canvas.height}px`;
  }
}
