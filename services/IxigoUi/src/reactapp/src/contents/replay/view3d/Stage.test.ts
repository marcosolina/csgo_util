import { ReplayIndex } from "../playback/replayIndex";
import { Stage } from "./Stage";
import { IView3dInputs } from "./View3d";

const mockMade: unknown[] = [];
jest.mock("./View3d", () => ({
  View3d: function MockView3d(this: { dispose: () => void }, gl: unknown) {
    mockMade.push(gl);
    this.dispose = () => undefined;
  },
}));

/** A canvas whose browser can take the graphics card's memory away and give it back */
const canvasWithMemory = () => {
  const element = document.createElement("canvas");
  const memory = { isLost: false };
  element.getContext = (() => ({ isContextLost: () => memory.isLost })) as unknown as typeof element.getContext;
  return {
    element,
    lose: () => {
      memory.isLost = true;
      element.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    },
    giveBack: () => {
      memory.isLost = false;
      element.dispatchEvent(new Event("webglcontextrestored"));
    },
  };
};

describe("the 3D view while the browser has its memory", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockMade.length = 0;
  });
  afterEach(() => jest.useRealTimers());

  /** A stage in the page's hands: as ReplayViewer does, it shows what the news says */
  const shown = () => {
    const canvas = canvasWithMemory();
    const news: string[] = [];
    const stage: Stage = new Stage(canvas.element, {} as ReplayIndex, {} as IView3dInputs, (now) => {
      news.push(now);
      stage.show(now === "back");
    });
    const settle = (ms = 100) => {
      jest.advanceTimersByTime(ms);
      // Nothing is drawn here: only the change of view goes on
      stage.advance(1);
    };
    stage.show(true);
    settle();
    expect([mockMade.length, stage.isShown]).toEqual([1, true]);
    return { ...canvas, stage, news, settle };
  };

  it("is the flat map, and comes back with it", () => {
    const { stage, news, settle, lose, giveBack } = shown();
    lose();
    settle(60_000);
    expect([news, stage.isShown]).toEqual([["lost"], false]);
    giveBack();
    settle();
    expect([news, stage.isShown, mockMade.length]).toEqual([["lost", "back"], true, 2]);
  });

  it("is waited for when asked for again, and shown as soon as it can be", () => {
    const { stage, news, settle, lose, giveBack } = shown();
    lose();
    stage.show(true);
    settle(2000);
    expect([news, stage.isShown]).toEqual([["lost"], false]);
    giveBack();
    settle();
    expect([news, stage.isShown]).toEqual([["lost"], true]);
    settle(10_000);
    expect(news).toEqual(["lost"]);
  });

  it("is given up after three seconds, not for good", () => {
    const { stage, news, settle, lose, giveBack } = shown();
    lose();
    stage.show(true);
    settle(3500);
    expect([news, stage.isShown]).toEqual([["lost", "late"], false]);
    giveBack();
    settle();
    expect([news, stage.isShown]).toEqual([["lost", "late", "back"], true]);
  });

  it("does not come back to somebody who went to the flat map meanwhile", () => {
    const { stage, news, settle, lose, giveBack } = shown();
    lose();
    stage.show(true);
    stage.show(false);
    settle(5000);
    giveBack();
    settle();
    expect([news, stage.isShown]).toEqual([["lost"], false]);
    // Lost and given back while the flat map was shown: nothing to say
    lose();
    giveBack();
    settle();
    expect([news, stage.isShown]).toEqual([["lost"], false]);
  });

  it("has nothing left to do once it is let go", () => {
    const { stage, news, settle, lose, giveBack } = shown();
    lose();
    stage.show(true);
    settle(100);
    stage.dispose();
    settle(5000);
    giveBack();
    settle();
    expect([news, stage.isShown]).toEqual([["lost"], false]);
  });
});
