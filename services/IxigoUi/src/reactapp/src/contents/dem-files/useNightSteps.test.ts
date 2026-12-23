import { act, renderHook } from "@testing-library/react";
import { startTransition, useState } from "react";
import { useNightSteps } from "./useNightSteps";

/** The frames the hook asked for, run by hand */
let frames: Map<number, FrameRequestCallback>;
const runFrames = () => {
  const now = Array.from(frames.values());
  frames.clear();
  now.forEach((callback) => callback(0));
};
const nextFrame = () => act(runFrames);

beforeEach(() => {
  frames = new Map();
  let id = 0;
  jest.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    frames.set(++id, callback);
    return id;
  });
  jest.spyOn(window, "cancelAnimationFrame").mockImplementation((handle) => void frames.delete(handle));
});
afterEach(() => jest.restoreAllMocks());

const night = (start: boolean) => {
  const onOpen = jest.fn();
  const { result } = renderHook(() => {
    const [expanded, setExpanded] = useState(start);
    return { ...useNightSteps(expanded, onOpen), setExpanded };
  });
  const shown = () => ({ hasRows: result.current.hasRows, isOpen: result.current.isOpen });
  // As the router does with a new address
  const go = (to: boolean) => startTransition(() => result.current.setExpanded(to));
  return { result, onOpen, shown, go, tap: (to: boolean) => act(() => go(to)) };
};

const GONE = { hasRows: false, isOpen: false };
const SHUT = { hasRows: true, isOpen: false };
const OPEN = { hasRows: true, isOpen: true };

describe("useNightSteps", () => {
  it("brings the rows into the shut panel, and opens it a frame later", () => {
    const { onOpen, shown, tap } = night(false);
    expect(shown()).toEqual(GONE);
    tap(true);
    expect(shown()).toEqual(SHUT);
    expect(onOpen).not.toHaveBeenCalled();
    nextFrame();
    expect(shown()).toEqual(OPEN);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("is open at once when the page opens on the night", () => {
    expect(night(true).shown()).toEqual(OPEN);
  });

  it("keeps the rows until the panel has slid shut", () => {
    const { result, shown, tap } = night(true);
    tap(false);
    expect(shown()).toEqual(SHUT);
    act(() => result.current.onShut());
    expect(shown()).toEqual(GONE);
  });

  it("lets the rows go when it is closed before it opened", () => {
    const { onOpen, shown, tap } = night(false);
    tap(true);
    tap(false);
    expect(shown()).toEqual(GONE);
    nextFrame();
    expect(shown()).toEqual(GONE);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it.each([false, true])("lets the rows go when it is closed in the very step that would open it (open before: %s)", (wasOpen) => {
    const { result, onOpen, shown, go, tap } = night(wasOpen);
    tap(false);
    act(() => result.current.onShut());
    onOpen.mockClear();
    tap(true);
    act(() => {
      runFrames();
      go(false);
    });
    expect(shown()).toEqual(GONE);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("opens again while it slides shut, and says so", () => {
    const { onOpen, shown, tap } = night(true);
    tap(false);
    onOpen.mockClear();
    tap(true);
    expect(shown()).toEqual(OPEN);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
