import { ICanvasSize } from "../canvas/projection";
import { ReplayIndex } from "../playback/replayIndex";
import { FIRST_HOLD, heldMoved, heldTurned, IHold } from "./camera";
import { IDrawn3d, IFrame, IView3dInputs, View3d } from "./View3d";

/** The change from one view to the other, in seconds */
const CHANGE_SECONDS = 0.6;
/** The 3D view is drawn at the most at this many pixels a CSS pixel: a phone's third one is not seen, and costs as much again */
const MOST_RATIO = 2;

/** Asked for while the browser has the graphics card's memory, the 3D view is waited for this long, in milliseconds */
const MEMORY_WAIT_MS = 3000;

/** What became of the 3D view without the person: there can be none here; its memory was taken away, does not come though asked for, was given back */
export type StageNews = "failed" | "lost" | "late" | "back";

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

  /** `onNews`: the page shows the flat map with its controls when there is no 3D view, or none for now, and the 3D view when it is back */
  constructor(private readonly element: HTMLCanvasElement, private readonly index: ReplayIndex, private readonly inputs: IView3dInputs, private readonly onNews: (news: StageNews) => void) {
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
    if (!isThree || this.view || this.isMaking) return;
    // After the browser has drawn the button pressed: on a slow phone the making takes a second
    this.isMaking = true;
    window.requestAnimationFrame(() => window.setTimeout(() => this.make(atOnce)));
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
  advance(seconds: number): boolean {
    const goal = this.isWanted && this.view ? 1 : 0;
    const isChanging = this.change !== goal;
    if (isChanging) {
      const step = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 1 : seconds / CHANGE_SECONDS;
      this.change = goal > this.change ? Math.min(1, this.change + step) : Math.max(0, this.change - step);
    }
    const isMoved = this.moves !== this.movesDrawn;
    this.movesDrawn = this.moves;
    return isChanging || isMoved || (this.isShown && this.areNamesGliding);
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
    this.hold = heldMoved(this.view.world, this.size, this.hold, from, to, times);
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
    this.view?.dispose();
    this.view = null;
    this.hide();
  }

  private make(atOnce: boolean) {
    this.isMaking = false;
    window.clearTimeout(this.waiting);
    if (this.view || !this.isWanted || this.isDisposed) return;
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
    } catch (error) {
      console.error(error);
      this.isWanted = false;
      this.onNews("failed");
    }
  }

  /** The browser took the graphics card's memory away (a phone does from a page in the background): the flat map until it gives it back */
  private readonly lost = (event: Event) => {
    // Without this it never does
    event.preventDefault();
    this.isMissed = this.isWanted;
    this.view = null;
    this.change = 0;
    this.moves++;
    if (this.isMissed) this.onNews("lost");
  };

  private readonly late = () => {
    if (!this.isWanted) return;
    this.isWanted = false;
    this.isMissed = true;
    this.onNews("late");
  };

  private readonly restored = () => {
    // Asked for again meanwhile, it is only waited for
    if (this.isWanted) this.make(true);
    else if (this.isMissed) {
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
