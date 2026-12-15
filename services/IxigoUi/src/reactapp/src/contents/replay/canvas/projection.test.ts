import { IReplayPlayer } from "../../../services/dem-manager";
import { IRadar } from "../../../services/radars";
import { TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { boundsProjection, radarProjection, radarRect, worldBounds } from "./projection";

const inferno: IRadar = { image: "de_inferno.png", pos_x: -2087, pos_y: 3870, scale: 4.9, width: 1024, height: 1024, source: "official" };

const expectPoint = ([x, y]: [number, number], ex: number, ey: number) => {
  expect(x).toBeCloseTo(ex);
  expect(y).toBeCloseTo(ey);
};

const player = (values: Partial<IReplayPlayer>): IReplayPlayer => ({
  id: 1,
  name: "p",
  steamId: "0",
  isBot: true,
  x: [],
  y: [],
  z: [],
  yaw: [],
  pitch: [],
  health: [],
  alive: [],
  team: [],
  weapon: [],
  ...values,
});

describe("radarProjection", () => {
  it("fills a square canvas with a square radar", () => {
    const projection = radarProjection(inferno, { width: 512, height: 512 });
    expectPoint(projection.toCanvas(-2087, 3870), 0, 0);
    expectPoint(projection.toCanvas(-2087 + 4.9 * 1024, 3870 - 4.9 * 1024), 512, 512);
    expect(projection.pixelsPerUnit).toBeCloseTo(0.5 / 4.9);
  });

  it("centres the radar in a wide canvas, as tall as the canvas", () => {
    expect(radarRect(inferno, { width: 1600, height: 800 })).toEqual([400, 0, 800, 800]);
    expectPoint(radarProjection(inferno, { width: 1600, height: 800 }).toCanvas(-2087, 3870), 400, 0);
  });

  it("centres a wide radar in a tall canvas", () => {
    const wide: IRadar = { ...inferno, width: 2048, height: 1024 };
    expect(radarRect(wide, { width: 1000, height: 1000 })).toEqual([0, 250, 1000, 500]);
    expectPoint(radarProjection(wide, { width: 1000, height: 1000 }).toCanvas(-2087, 3870), 0, 250);
  });
});

describe("boundsProjection", () => {
  it("fits the area into the canvas with the north up", () => {
    const projection = boundsProjection({ minX: 0, maxX: 100, minY: 0, maxY: 50 }, { width: 220, height: 220 }, 0);
    expectPoint(projection.toCanvas(0, 50), 0, 55);
    expectPoint(projection.toCanvas(100, 0), 220, 165);
  });

  it("uses the whole width of a wide canvas for a wide area", () => {
    const projection = boundsProjection({ minX: 0, maxX: 200, minY: 0, maxY: 50 }, { width: 400, height: 100 }, 0);
    expectPoint(projection.toCanvas(0, 50), 0, 0);
    expectPoint(projection.toCanvas(200, 0), 400, 100);
  });
});

describe("worldBounds", () => {
  it("counts only living players on CT or T", () => {
    const joiner = player({
      x: [0, null, -3, 5, 1000],
      y: [0, null, 9, 2, 1000],
      alive: [0, null, 1, 1, 0],
      team: [0, null, TEAM_T, TEAM_CT, TEAM_CT],
    });
    expect(worldBounds([joiner])).toEqual({ minX: -3, maxX: 5, minY: 2, maxY: 9 });
  });

  it("is null without any position in play", () => {
    expect(worldBounds([player({ x: [null], y: [null], alive: [null], team: [null] })])).toBeNull();
  });
});
