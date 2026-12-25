import { StillMap } from "./StillMap";

/** A graphics card that takes everything, and notes where it was told to draw */
const card = () => {
  const said: string[] = [];
  const size = { pixels: 100 };
  const gl = new Proxy({} as Record<string, unknown>, {
    get: (_, name: string) => {
      if (name === "drawingBufferWidth" || name === "drawingBufferHeight") return size.pixels;
      if (name === name.toUpperCase()) return name;
      return (...all: unknown[]) => {
        if (name === "blitFramebuffer") said.push("kept");
        if (name === "drawArrays") said.push("laid");
        if (name.startsWith("create")) return { name, all };
        return name === "getProgramParameter" ? true : 4;
      };
    },
  }) as unknown as WebGL2RenderingContext;
  return { gl, said, size };
};

describe("the map seen from above", () => {
  const setUp = () => {
    const { gl, said, size } = card();
    const still = new StillMap(gl);
    const draw = (key: string, waves: number | null = null) => {
      said.length = 0;
      still.draw({ key, waves }, () => said.push("walls"));
      return [...said];
    };
    return { draw, size };
  };

  it("is drawn once for each view of it, and only laid on the canvas while that stays the same", () => {
    const { draw } = setUp();
    expect(draw("a")).toEqual(["walls", "kept", "laid"]);
    expect([draw("a"), draw("a")]).toEqual([["laid"], ["laid"]]);
    // Turned, and back: not the one kept before
    expect(draw("b")).toEqual(["walls", "kept", "laid"]);
    expect(draw("a")).toEqual(["walls", "kept", "laid"]);
  });

  it("is drawn anew on a screen of another scale, where the canvas has other pixels and the page the same size", () => {
    const { draw, size } = setUp();
    draw("a");
    size.pixels = 150;
    expect([draw("a"), draw("a")]).toEqual([["walls", "kept", "laid"], ["laid"]]);
  });

  it("has its water's waves go on, not at every frame, and not while the replay is paused", () => {
    let now = 1000;
    const clock = jest.spyOn(performance, "now").mockImplementation(() => now);
    const { draw } = setUp();
    draw("a", 1.01);
    now += 16;
    expect(draw("a", 1.02)).toEqual(["laid"]);
    now += 60;
    expect(draw("a", 1.08)).toEqual(["walls", "kept", "laid"]);
    now += 500;
    expect(draw("a", 1.08)).toEqual(["laid"]);
    clock.mockRestore();
  });
});
