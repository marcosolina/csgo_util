import { startTransition, useCallback, useEffect, useRef, useState } from "react";

/** The rows are not on the page; they are, in a panel still shut; the night is open, or sliding open or shut */
type Step = "gone" | "shut" | "open";

interface INightSteps {
  hasRows: boolean;
  isOpen: boolean;
  /** To call once the panel has slid shut: its rows can go */
  onShut: () => void;
}

/**
 * How a night opens: its rows are on the page only while it is open, and come in steps, each a piece of work of its
 * own. First the tap's answer without them (the address, the page's tabs), then the rows, drawn a few milliseconds at a
 * time into the panel still shut, then, once the browser has laid them out, the night slides open. MUI's own way
 * (`unmountOnExit`) does it all in one go, which stopped a slow phone for 50 to 75 ms at a page's first tap (IX-104).
 * A night open from the start is there at its full height at once. `onOpen` is called as the night starts to open.
 */
export const useNightSteps = (expanded: boolean, onOpen: () => void): INightSteps => {
  const [step, setStep] = useState<Step>(expanded ? "open" : "gone");
  const isOpen = expanded && step === "open";
  // The panel has slid open, or started to: only then will it slide shut, and `onShut` be called
  const hasOpened = useRef(expanded);

  useEffect(() => {
    if (!isOpen) return;
    hasOpened.current = true;
    onOpen();
  }, [isOpen, onOpen]);

  useEffect(() => {
    if (!expanded) {
      // Closed again before it opened
      if (!hasOpened.current) setStep("gone");
      return;
    }
    if (step === "gone") startTransition(() => setStep("shut"));
    if (step !== "shut") return;
    // As a transition, it waits for the second draw that MUI's buttons ask for as they come
    const frame = requestAnimationFrame(() => startTransition(() => setStep("open")));
    return () => cancelAnimationFrame(frame);
  }, [expanded, step]);

  const onShut = useCallback(() => {
    hasOpened.current = false;
    setStep("gone");
  }, []);
  return { hasRows: step !== "gone", isOpen, onShut };
};
