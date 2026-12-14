import { asWeapons } from "../../../services/weapons";
import { WeaponIcons } from "./weaponIcons";

const weapons = { game_version: "1.42.0.1", items: { "7": "ak47" }, icons: { ak47: { w: 10, h: 4, paths: [{ d: "M0 0h10v4z", evenodd: true }] } } };

describe("WeaponIcons", () => {
  it("draws nothing for a weapon the file does not know, or for no weapon", () => {
    const icons = new WeaponIcons(weapons);
    const ctx = { drawImage: jest.fn() } as unknown as CanvasRenderingContext2D;
    expect(icons.draw(ctx, 9999, 50, 50, 20, 8, "#fff")).toBe(false);
    expect(icons.draw(ctx, null, 50, 50, 20, 8, "#fff")).toBe(false);
    expect((ctx.drawImage as jest.Mock).mock.calls).toHaveLength(0);
  });
});

describe("WeaponIcons with a canvas", () => {
  const globals = global as unknown as Record<string, unknown>;
  const spriteCtx = { scale: jest.fn(), translate: jest.fn(), stroke: jest.fn(), fill: jest.fn() };
  let getContext: jest.SpyInstance;

  // In beforeEach: the app's Jest setup resets mock implementations before every test
  beforeEach(() => {
    globals.Path2D = class {};
    getContext = jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => spriteCtx as unknown as RenderingContext);
  });
  afterEach(() => {
    delete globals.Path2D;
    getContext.mockRestore();
  });

  it("copies the icon pixel for pixel onto the screen's pixel grid, so it is never resampled", () => {
    const icons = new WeaponIcons(weapons);
    const drawImage = jest.fn();
    const ctx = { drawImage } as unknown as CanvasRenderingContext2D;
    for (const ratio of [1, 3]) {
      Object.defineProperty(window, "devicePixelRatio", { value: ratio, configurable: true });
      drawImage.mockClear();
      expect(icons.draw(ctx, 7, 100.37, 50.81, 20.3, 9.1, "#fff")).toBe(true);
      const [sprite, x, y, w, h] = drawImage.mock.calls[0];
      expect(Math.abs(x * ratio - Math.round(x * ratio))).toBeLessThan(1e-9);
      expect(Math.abs(y * ratio - Math.round(y * ratio))).toBeLessThan(1e-9);
      expect(w * ratio).toBeCloseTo(sprite.width);
      expect(h * ratio).toBeCloseTo(sprite.height);
    }
  });

  it("an icon the file describes in another shape, or at an absurd size, draws nothing and throws nothing", () => {
    const ctx = { drawImage: jest.fn() } as unknown as CanvasRenderingContext2D;
    const shapes = [{ w: 10, h: 4 }, { w: Infinity, h: 4, paths: [] }, { w: 1e-320, h: 1e-320, paths: [] }, { w: "10", h: 4, paths: [] }, { w: 10, h: 0, paths: [] }];
    for (const shape of shapes) {
      const broken = { ...weapons, icons: { ak47: shape } } as unknown as typeof weapons;
      expect(new WeaponIcons(broken).draw(ctx, 7, 50, 50, 20, 8, "#fff")).toBe(false);
    }
    expect((ctx.drawImage as jest.Mock).mock.calls).toHaveLength(0);
  });

  it("an opacity of another type in the file counts as 1 and throws nothing", () => {
    const odd = { ...weapons, icons: { ak47: { w: 10, h: 4, paths: [{ d: "M0 0h10v4z", opacity: { toString: 0 } }] } } } as unknown as typeof weapons;
    const ctx = { drawImage: jest.fn() } as unknown as CanvasRenderingContext2D;
    expect(new WeaponIcons(odd).draw(ctx, 7, 50, 50, 20, 8, "#fff")).toBe(true);
  });

  it("a drawing error is no icon, not an error in the draw loop", () => {
    const ctx = {
      drawImage: jest.fn(() => {
        throw new Error("InvalidStateError");
      }),
    } as unknown as CanvasRenderingContext2D;
    expect(new WeaponIcons(weapons).draw(ctx, 7, 50, 50, 20, 8, "#fff")).toBe(false);
  });
});

describe("asWeapons", () => {
  it("takes the file only with its expected shape, so a broken file means no icons", () => {
    expect(asWeapons(weapons)).toBe(weapons);
    expect(asWeapons({ game_version: "x", items: {} })).toBeNull();
    expect(asWeapons({ items: [], icons: {} })).toBeNull();
    expect(asWeapons(null)).toBeNull();
    expect(asWeapons("weapons")).toBeNull();
  });
});
