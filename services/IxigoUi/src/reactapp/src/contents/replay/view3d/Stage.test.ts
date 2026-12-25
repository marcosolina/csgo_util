import { ReplayIndex } from "../playback/replayIndex";
import { IRealMap, RealMapAway } from "../../../services/real-maps";
import { IRealSource, RealNews, Stage } from "./Stage";
import { IFloorsShown, IFrame, IView3dInputs } from "./View3d";

const mockMade: unknown[] = [];
/** The real maps the views were given */
const mockReal: unknown[] = [];
let mockFails = false;
/** Whose eyes were drawn, and when; and how the view says the map is */
const mockEyes: [number, number][] = [];
const mockMap = { hasReal: true, isRealWhole: true, realVersion: 7 };
/** Who has a card and is not in the game */
const mockAbsent = 9;
jest.mock("./View3d", () => ({
  View3d: function MockView3d(this: Record<string, unknown>, gl: unknown) {
    mockMade.push(gl);
    this.dispose = () => undefined;
    this.pull = () => false;
    this.prepareReal = () => undefined;
    Object.defineProperties(this, { hasReal: { get: () => mockMap.hasReal }, isRealWhole: { get: () => mockMap.isRealWhole }, realVersion: { get: () => mockMap.realVersion } });
    this.drawEyes = (_target: unknown, player: number, { tick }: { tick: number }) => {
      mockEyes.push([player, tick]);
      return player === mockAbsent ? null : { player };
    };
    this.setReal = async (map: unknown, _isWaitedFor: unknown, { onShown }: { onShown: () => void }) => {
      if (mockFails) throw new Error("no room on the graphics card");
      mockReal.push(map);
      onShown();
      return true;
    };
  },
}));
const FLOORS: IFloorsShown = { areApart: false, isFollowing: true, floor: 0 };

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
      stage.advance(1, FLOORS);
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

describe("the map's real walls", () => {
  const map = { head: {} } as IRealMap;
  /** A stage with a source of real walls that counts how often it is asked */
  const staged = (load: IRealSource["load"] = async () => map) => {
    const canvas = canvasWithMemory();
    const real: RealNews["status"][] = [];
    const asked: AbortSignal[] = [];
    const stage: Stage = new Stage(canvas.element, {} as ReplayIndex, {} as IView3dInputs, (now) => stage.show(now === "back"), ({ status }) => {
      if (real[real.length - 1] !== status) real.push(status);
    });
    const source: IRealSource = {
      load: (options) => {
        asked.push(options.signal);
        return load(options);
      },
    };
    const settle = async () => {
      jest.advanceTimersByTime(100);
      for (let i = 0; i < 10; i++) await Promise.resolve();
      stage.advance(1, FLOORS);
    };
    return { ...canvas, stage, source, real, asked, settle };
  };
  beforeEach(() => {
    jest.useFakeTimers();
    mockMade.length = mockReal.length = 0;
    mockFails = false;
  });
  afterEach(() => jest.useRealTimers());

  it("are loaded when the 3D view is first shown, not before, and once", async () => {
    const { stage, source, real, asked, settle } = staged();
    stage.setReal(source);
    await settle();
    expect(asked).toHaveLength(0);
    stage.show(true);
    await settle();
    expect([asked.length, mockReal, real]).toEqual([1, [map], ["loading", "shown"]]);
    stage.show(false);
    stage.show(true);
    stage.setReal(source);
    await settle();
    expect(asked).toHaveLength(1);
  });

  it("take the ground's place when they are ready later", async () => {
    const { stage, source, real, settle } = staged();
    stage.show(true);
    await settle();
    expect([stage.isShown, real]).toEqual([true, []]);
    stage.setReal(source);
    await settle();
    expect([stage.isShown, real]).toEqual([true, ["loading", "shown"]]);
  });

  it("leave the 3D view as it was when they cannot be loaded or shown", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const lost = staged(async () => {
      throw new Error("404");
    });
    lost.stage.setReal(lost.source);
    lost.stage.show(true);
    await lost.settle();
    expect([lost.stage.isShown, lost.real]).toEqual([true, ["loading", "failed"]]);
    mockFails = true;
    const full = staged();
    full.stage.setReal(full.source);
    full.stage.show(true);
    await full.settle();
    expect([full.stage.isShown, full.real]).toEqual([true, ["loading", "failed"]]);
    error.mockRestore();
  });

  it("are not put back when the graphics card gave up under them, and are when the browser only took its memory", async () => {
    const tooMuch = staged();
    tooMuch.stage.setReal(tooMuch.source);
    tooMuch.stage.show(true);
    await tooMuch.settle();
    tooMuch.lose();
    tooMuch.giveBack();
    await tooMuch.settle();
    expect([tooMuch.stage.isShown, tooMuch.asked.length]).toEqual([true, 1]);
    // The page is told, or its floor buttons would stay
    expect(tooMuch.real).toEqual(["loading", "shown", "failed"]);
    const later = staged();
    later.stage.setReal(later.source);
    later.stage.show(true);
    await later.settle();
    jest.advanceTimersByTime(60_000);
    later.lose();
    later.giveBack();
    await later.settle();
    expect([later.stage.isShown, later.asked.length]).toEqual([true, 2]);
    expect(later.real).toEqual(["loading", "shown", "loading", "shown"]);
  });

  it("are asked for again when the 3D view is next shown, if their files did not come", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => undefined);
    let isAway = true;
    const { stage, source, real, asked, settle } = staged(async () => {
      if (isAway) throw new RealMapAway("Failed to fetch");
      return map;
    });
    stage.setReal(source);
    stage.show(true);
    await settle();
    await settle();
    expect([asked.length, real]).toEqual([1, ["loading", "failed"]]);
    isAway = false;
    stage.show(false);
    stage.show(true);
    await settle();
    expect([asked.length, real]).toEqual([2, ["loading", "failed", "loading", "shown"]]);
    error.mockRestore();
  });

  it("come back for what a player sees beside the flat map, when the browser took the memory", async () => {
    const { stage, source, real, settle, lose, giveBack } = staged();
    stage.setReal(source);
    stage.show(false);
    stage.look(true);
    await settle();
    expect([mockMade.length, stage.isShown, real]).toEqual([1, false, ["loading", "shown"]]);
    jest.advanceTimersByTime(60_000);
    lose();
    giveBack();
    await settle();
    expect([mockMade.length, stage.isShown, real]).toEqual([2, false, ["loading", "shown", "loading", "shown"]]);
  });

  it("are no longer loaded once the page is left", async () => {
    const { stage, source, real, asked, settle } = staged(() => new Promise(() => undefined));
    stage.setReal(source);
    stage.show(true);
    await settle();
    stage.dispose();
    await settle();
    expect([asked[0].aborted, real]).toEqual([true, ["loading"]]);
  });
});

describe("what a player sees", () => {
  const size = { width: 800, height: 600 };
  const setUp = () => {
    jest.useFakeTimers();
    mockEyes.length = 0;
    Object.assign(mockMap, { hasReal: true, isRealWhole: true, realVersion: 7 });
    const stage = new Stage(canvasWithMemory().element, {} as ReplayIndex, {} as IView3dInputs, () => undefined);
    stage.show(true);
    stage.look(true);
    jest.advanceTimersByTime(100);
    stage.advance(1, FLOORS);
    const target = document.createElement("canvas");
    Object.defineProperties(target, { clientWidth: { value: 480 }, clientHeight: { value: 270 } });
    let cleared = 0;
    target.getContext = (() => ({ clearRect: () => cleared++ })) as unknown as typeof target.getContext;
    const draw = (player: number, tick: number, { playing = false, since = 1 / 60, isTurned = false } = {}) => {
      const before = mockEyes.length;
      if (isTurned) stage.turn(0.01, 0);
      stage.advance(since, FLOORS);
      stage.drawEyes(target, player, { tick, playing, speed: 1, since, canvas: size } as unknown as IFrame);
      return mockEyes.length > before;
    };
    return { stage, draw, clearings: () => cleared };
  };
  afterEach(() => jest.useRealTimers());

  /** Turns the map while the game goes on, so many frames, or only at some of them; which of all had the picture drawn */
  const turned = (draw: ReturnType<typeof setUp>["draw"], frames: number, since: number, from = 0, isTurnedAt: (frame: number) => boolean = () => true) =>
    Array.from({ length: frames }, (_, i) => draw(1, 1000 + from + i, { playing: true, since, isTurned: isTurnedAt(i) }));
  const share = (drawn: boolean[]) => drawn.filter(Boolean).length / drawn.length;

  it("is drawn anew when anything of it changes, and not while nothing does", () => {
    const { stage, draw } = setUp();
    expect([draw(1, 500), draw(1, 500), draw(1, 508), draw(2, 508), draw(2, 508)]).toEqual([true, false, true, true, false]);
    // More of the map's pictures have come
    mockMap.realVersion++;
    expect(draw(2, 508)).toBe(true);
    // The browser has emptied the canvases
    stage.forgetEyes();
    expect(draw(2, 508)).toBe(true);
  });

  it("is drawn at every frame while the map is turned, on a graphics card that does both", () => {
    const { draw } = setUp();
    expect(share(turned(draw, 200, 1 / 60))).toBe(1);
  });

  it("is drawn less often while the map is turned when that is too much, no less than at every third frame", () => {
    const { draw } = setUp();
    turned(draw, 30, 1 / 45);
    expect(share(turned(draw, 28, 1 / 60, 30))).toBeCloseTo(1 / 2);
    turned(draw, 300, 1 / 45, 100);
    expect(share(turned(draw, 30, 1 / 45, 500))).toBeCloseTo(1 / 3);
    // The map standing still again
    expect([draw(1, 2000, { playing: true }), draw(1, 2001, { playing: true })]).toEqual([true, true]);
  });

  it("is so too when a slow hand turns the map, which does not move it at every frame", () => {
    const { draw } = setUp();
    // At two frames in three, never more than two in a row
    const slowly = (i: number) => i % 3 !== 2;
    turned(draw, 60, 1 / 45, 0, slowly);
    const drawn = turned(draw, 30, 1 / 60, 60, slowly);
    expect(share(drawn)).toBeLessThan(0.75);
    // Where the map stands still for a frame there is time for it
    expect(drawn.filter((_, i) => !slowly(i)).every(Boolean)).toBe(true);
  });

  it("is judged by the turning alone, not by a slow frame now and then while the game plays", () => {
    const { draw } = setUp();
    turned(draw, 300, 1 / 30, 0, () => false);
    expect(share(turned(draw, 28, 1 / 60, 300))).toBe(1);
  });

  it("is not judged by a frame or two in which something else held the page up", () => {
    const { draw } = setUp();
    let from = 0;
    const go = (frames: number) => turned(draw, frames, 1 / 60, (from += frames) - frames);
    const holdUp = (since: number) => draw(1, 1000 + from++, { playing: true, since, isTurned: true });
    go(10);
    for (const seconds of [0.08, 0.2, 0.12, 0.5]) {
      holdUp(seconds);
      expect(share(go(120))).toBe(1);
    }
    // Two of them, one soon after the other
    holdUp(0.2);
    go(5);
    holdUp(0.2);
    expect(share(go(120))).toBe(1);
  });

  it("is not left out more often for a frame held up, where every second frame is what the graphics card does", () => {
    const { draw } = setUp();
    turned(draw, 30, 1 / 45);
    turned(draw, 40, 1 / 60, 30);
    draw(1, 1070, { playing: true, since: 0.2, isTurned: true });
    turned(draw, 200, 1 / 60, 71);
    expect(share(turned(draw, 60, 1 / 60, 271))).toBeCloseTo(1 / 2);
  });

  it("is empty for who has joined and is not in the round yet, not what the player before saw", () => {
    const { stage, draw, clearings } = setUp();
    draw(1, 500);
    expect([draw(mockAbsent, 500), stage.eyesDrawn, clearings()]).toEqual([true, null, 1]);
    expect(draw(mockAbsent, 500)).toBe(false);
    expect([draw(1, 500), stage.eyesDrawn]).toEqual([true, { player: 1 }]);
  });

  it("is of the player chosen and of the moment shown, at once, also then", () => {
    const { draw } = setUp();
    turned(draw, 300, 1 / 45);
    expect([draw(2, 3000), draw(3, 3000), draw(3, 3100), draw(3, 3200), draw(1, 3200, { playing: true })]).toEqual([true, true, true, true, true]);
  });

  it("is not judged by the long frames of loading", () => {
    const { draw } = setUp();
    mockMap.isRealWhole = false;
    turned(draw, 300, 1 / 20);
    mockMap.isRealWhole = true;
    expect(share(turned(draw, 100, 1 / 60, 300))).toBe(1);
  });
});
