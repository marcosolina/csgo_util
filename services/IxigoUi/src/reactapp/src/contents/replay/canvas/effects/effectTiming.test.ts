import { FIRE_TIMING, SMOKE_TIMING } from "../../floor/floorConstants";
import { SCORCH_LOOK, SMOKE_LOOK } from "./effectLook";
import { fireState, scorchAlpha, smokeState } from "./effectTiming";

describe("effect timing", () => {
  it("rolls a smoke out over about a second and a half", () => {
    expect(SMOKE_TIMING.growSeconds).toBe(1.5);
    expect(smokeState(0, 22).grow).toBe(0);
    expect(smokeState(0.3, 22).grow).toBeLessThan(0.5);
    expect(smokeState(1.5, 22).grow).toBe(1);
    expect(smokeState(10, 22)).toEqual({ grow: 1, thin: 0, opacity: 1 });
  });

  it("thins a smoke from its full time to its end, and leaves nothing at its end", () => {
    const total = 22;
    const early = smokeState(SMOKE_TIMING.fullSeconds + 0.5, total);
    const late = smokeState(total - 0.5, total);
    expect(early.thin).toBeGreaterThan(0);
    expect(late.thin).toBeGreaterThan(early.thin);
    expect(late.opacity).toBeLessThan(early.opacity);
    expect(smokeState(total, total).opacity).toBe(0);
    // Its last second fades it out: half way, half of what the thinning leaves
    expect(smokeState(total - 0.5, total).opacity).toBeCloseTo(0.5 * (1 - (1 - SMOKE_LOOK.thinAlpha) * late.thin));
    expect(smokeState(total, total).thin).toBe(1);
  });

  it("keeps a smoke cut short by its round full until it goes", () => {
    expect(smokeState(9.9, 10)).toEqual({ grow: 1, thin: 0, opacity: 1 });
  });

  it("spreads a fire over a second and fades it over its last half second", () => {
    expect(fireState(0.5, 7).grow).toBeLessThan(1);
    expect(fireState(FIRE_TIMING.growSeconds, 7).grow).toBe(1);
    expect(fireState(3, 7).opacity).toBe(1);
    expect(fireState(6.75, 7).opacity).toBeCloseTo(0.5);
    expect(fireState(7, 7).opacity).toBe(0);
  });

  it("brings the scorch in under the flames and fades it over 4 s after the fire", () => {
    expect(scorchAlpha(-1, 7)).toBe(0);
    expect(scorchAlpha(0.5, 7)).toBeCloseTo(SCORCH_LOOK.alpha / 2);
    expect(scorchAlpha(5, 7)).toBe(SCORCH_LOOK.alpha);
    expect(FIRE_TIMING.scorchSeconds).toBe(4);
    expect(scorchAlpha(7 + 2, 7)).toBeCloseTo(SCORCH_LOOK.alpha / 2);
    expect(scorchAlpha(7 + 4, 7)).toBe(0);
  });
});
