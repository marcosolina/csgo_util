import { MutableRefObject, useEffect, useRef } from "react";

/** `click` and `input` for the ones a screen reader, dictation or another tool makes, with no pointer or key before them */
const MOVES = ["wheel", "touchstart", "pointerdown", "keydown", "click", "input"];

/** On their way down to the element: the tables' library stops some of them (a sort, a row's Expand) on their way up */
const CAPTURE = { capture: true, passive: true };

/**
 * Whether the person has scrolled, clicked, tapped or typed since the page came back: until then a page may keep a
 * row where it was on the screen, after that the page is theirs. Listens only when there is a row to keep.
 */
export const usePersonMoved = (listening: boolean): MutableRefObject<boolean> => {
  const moved = useRef(false);
  useEffect(() => {
    if (!listening) return;
    const onMove = () => {
      moved.current = true;
    };
    MOVES.forEach((name) => window.addEventListener(name, onMove, CAPTURE));
    return () => MOVES.forEach((name) => window.removeEventListener(name, onMove, CAPTURE));
  }, [listening]);
  return moved;
};
