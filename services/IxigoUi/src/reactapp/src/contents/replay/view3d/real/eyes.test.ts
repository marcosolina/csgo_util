import { IEyes } from "../../playback/playerEyes";
import { smokeBefore, whiteOf } from "./drawEyes";
import { eyesCamera } from "./eyesCamera";

const eyes = (more: Partial<IEyes> = {}): IEyes => ({ player: 0, x: 100, y: 200, z: 64, yaw: 0, pitch: 0, fov: 90, isAlive: true, ...more });
const size = { width: 1600, height: 900 };
const place = (camera: ReturnType<typeof eyesCamera>, x: number, y: number, z: number) => camera.toScreen(x, y, z).map((v) => Math.round(v * 10) / 10);

describe("the camera in a player's eyes", () => {
  it("has what they look at in the middle, what is on their left on the left, and what is above above", () => {
    const camera = eyesCamera(eyes(), size);
    expect(place(camera, 600, 200, 64)).toEqual([800, 450, 500]);
    expect(place(camera, 600, 300, 64)[0]).toBeLessThan(800);
    expect(place(camera, 600, 200, 100)[1]).toBeLessThan(450);
    // Behind them
    expect(camera.toScreen(0, 200, 64)[2]).toBeLessThan(0);
  });

  it("turns to the left and down with them", () => {
    const camera = eyesCamera(eyes({ yaw: 90, pitch: 45 }), size);
    expect(place(camera, 100, 264, 0)).toEqual([800, 450, 90.5]);
  });

  it("sees 90 degrees of a picture of 4 to 3, and as much more at the sides as the picture is wider", () => {
    // At 45 degrees to the side: the edge of a picture of 4 to 3
    expect(place(eyesCamera(eyes(), { width: 1200, height: 900 }), 200, 300, 64)[0]).toBe(0);
    expect(place(eyesCamera(eyes(), size), 200, 300, 64)[0]).toBe(200);
    // Twice as near through a scope of half the tangent
    const scoped = eyesCamera(eyes({ fov: (Math.atan(0.5) * 360) / Math.PI }), size);
    expect(place(scoped, 600, 250, 64)[0]).toBe(800 - 2 * (800 - place(eyesCamera(eyes(), size), 600, 250, 64)[0]));
  });
});

describe("what is over a player's eyes", () => {
  it("is the smoke they are in, thinner at its edge", () => {
    const puff = (x: number, opacity = 1) => ({ at: [x, 200, 64] as [number, number, number], radius: 100, light: 1, opacity });
    expect(smokeBefore(eyes(), [])).toBe(0);
    expect(smokeBefore(eyes(), [puff(120)])).toBe(1);
    expect(smokeBefore(eyes(), [puff(400)])).toBe(0);
    const edge = smokeBefore(eyes(), [puff(400), puff(190)]);
    expect(edge).toBeGreaterThan(0.2);
    expect(edge).toBeLessThan(0.6);
    expect(smokeBefore(eyes(), [puff(100, 0.4)])).toBe(0.4);
  });

  it("is all white after a flash, and comes back", () => {
    expect([whiteOf(1), whiteOf(0.7), whiteOf(0)]).toEqual([1, 1, 0]);
    expect(whiteOf(0.3)).toBeGreaterThan(whiteOf(0.1));
    expect(whiteOf(0.3)).toBeLessThan(0.6);
  });
});
