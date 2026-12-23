import { Stage } from "./Stage";

/** A drag across the canvas turns the map this much, and one down it tilts it this much, in radians per CSS pixel */
const TURN = 0.006;
const TILT = 0.005;
/** A step of the wheel zooms by e to this, times its pixels; a wheel that counts in lines counts this many pixels each */
const WHEEL = 0.0015;
const LINE_PIXELS = 16;
/** A press of a key: radians, pixels, times */
const KEY = { turn: 0.12, tilt: 0.08, move: 40, zoom: 1.2 };

type Place = [number, number];
const middleOf = (a: Place, b: Place): Place => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** Two fingers closer than this count as this far apart: a pixel between them would be half the zoom */
const apart = (a: Place, b: Place) => Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1]));

/**
 * Lets a person hold the 3D map: a drag turns and tilts it, the wheel and a pinch zoom where they point, two fingers, the
 * right button and a drag with Shift move it; with the keyboard the arrows turn and tilt, or move with Shift, plus and
 * minus zoom, and Home shows it as it was at first. Returns what takes it off the canvas again.
 */
export const holdWithHand = (element: HTMLCanvasElement, stage: Stage): (() => void) => {
  const fingers = new Map<number, Place>();
  const placeOf = (event: MouseEvent): Place => {
    const box = element.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const onDown = (event: PointerEvent) => {
    // A third finger does nothing
    if (fingers.size === 2) return;
    fingers.set(event.pointerId, placeOf(event));
    element.setPointerCapture(event.pointerId);
    element.style.cursor = "grabbing";
  };
  const onMove = (event: PointerEvent) => {
    const from = fingers.get(event.pointerId);
    if (!from) return;
    const to = placeOf(event);
    const other = Array.from(fingers.entries()).find(([id]) => id !== event.pointerId)?.[1];
    if (other) stage.move(middleOf(from, other), middleOf(to, other), apart(to, other) / apart(from, other));
    else if (event.shiftKey || (event.buttons & 2) !== 0) stage.move(from, to);
    else stage.turn((to[0] - from[0]) * TURN, (to[1] - from[1]) * TILT);
    fingers.set(event.pointerId, to);
  };
  const onUp = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    if (fingers.size === 0) element.style.cursor = "grab";
  };
  const onWheel = (event: WheelEvent) => {
    // The page would scroll or zoom too
    event.preventDefault();
    const place = placeOf(event);
    stage.move(place, place, Math.exp(-event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PIXELS : 1) * WHEEL));
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const [x, y] = stage.middle;
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Place>)[event.key];
    if (arrow && event.shiftKey) stage.move([x, y], [x + arrow[0] * KEY.move, y + arrow[1] * KEY.move]);
    else if (arrow) stage.turn(arrow[0] * KEY.turn, arrow[1] * KEY.tilt);
    else if (event.key === "+" || event.key === "=") stage.move([x, y], [x, y], KEY.zoom);
    else if (event.key === "-" || event.key === "_") stage.move([x, y], [x, y], 1 / KEY.zoom);
    else if (event.key === "Home") stage.reset();
    else return;
    event.preventDefault();
  };
  const onMenu = (event: Event) => event.preventDefault();
  element.addEventListener("pointerdown", onDown);
  element.addEventListener("pointermove", onMove);
  element.addEventListener("pointerup", onUp);
  element.addEventListener("pointercancel", onUp);
  element.addEventListener("wheel", onWheel, { passive: false });
  element.addEventListener("keydown", onKey);
  element.addEventListener("contextmenu", onMenu);
  return () => {
    element.removeEventListener("pointerdown", onDown);
    element.removeEventListener("pointermove", onMove);
    element.removeEventListener("pointerup", onUp);
    element.removeEventListener("pointercancel", onUp);
    element.removeEventListener("wheel", onWheel);
    element.removeEventListener("keydown", onKey);
    element.removeEventListener("contextmenu", onMenu);
  };
};
