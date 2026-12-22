import { IReplayPlayer } from "../../../services/dem-manager";
import { IRadar } from "../../../services/radars";
import { IReplayGrenade, TEAM_CT, TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { labelInsets } from "./drawPlayers";
import { boundsProjection, MAX_ZOOM, MIN_WALKED_SPAN, radarProjection, radarRect, radarView, VIEW_MARGIN, worldBounds } from "./projection";
import { NO_PANEL_TRACKS } from "../playback/testTracks";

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
  ...NO_PANEL_TRACKS,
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
    const projection = boundsProjection({ minX: 0, maxX: 1000, minY: 0, maxY: 500 }, { width: 220, height: 220 }, 0);
    expectPoint(projection.toCanvas(0, 500), 0, 55);
    expectPoint(projection.toCanvas(1000, 0), 220, 165);
  });

  it("uses the whole width of a wide canvas for a wide area", () => {
    const projection = boundsProjection({ minX: 0, maxX: 2000, minY: 0, maxY: 600 }, { width: 400, height: 120 }, 0);
    expectPoint(projection.toCanvas(0, 600), 0, 0);
    expectPoint(projection.toCanvas(2000, 0), 400, 120);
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

describe("the radar fitted to the area of play (IX-054)", () => {
  // A quarter of Inferno's picture (pixels 256 to 512 across and down), and its middle half (256 to 768)
  const quarter = { minX: -2087 + 4.9 * 256, maxX: -2087 + 4.9 * 512, minY: 3870 - 4.9 * 512, maxY: 3870 - 4.9 * 256 };
  const half = { minX: -2087 + 4.9 * 256, maxX: -2087 + 4.9 * 768, minY: 3870 - 4.9 * 768, maxY: 3870 - 4.9 * 256 };

  it("draws the view as large as the canvas allows, the rest of the picture outside it", () => {
    // 512 picture pixels fill 512 canvas pixels: the picture is drawn at its own size, twice the whole fit
    const [left, top, width, height] = radarRect(inferno, { width: 512, height: 512 }, half);
    expect(left).toBeCloseTo(-256);
    expect(top).toBeCloseTo(-256);
    expect(width).toBeCloseTo(1024);
    expect(height).toBeCloseTo(1024);
    const projection = radarProjection(inferno, { width: 512, height: 512 }, half);
    expectPoint(projection.toCanvas(half.minX, half.maxY), 0, 0);
    expectPoint(projection.toCanvas(half.maxX, half.minY), 512, 512);
    expect(projection.pixelsPerUnit).toBeCloseTo(1 / 4.9);
  });

  it("centres a wide view in a tall canvas and a tall one in a wide canvas", () => {
    const wide = { ...half, minY: half.maxY - 4.9 * 256 };
    const inTall = radarProjection(inferno, { width: 512, height: 1024 }, wide);
    expectPoint(inTall.toCanvas(wide.minX, wide.maxY), 0, 384);
    expectPoint(inTall.toCanvas(wide.maxX, wide.minY), 512, 640);
    const inWide = radarProjection(inferno, { width: 1600, height: 800 }, half);
    expectPoint(inWide.toCanvas(half.minX, half.maxY), 400, 0);
    expectPoint(inWide.toCanvas(half.maxX, half.minY), 1200, 800);
  });

  it("puts a position on the same picture pixel, view or not", () => {
    const [x, y] = [-500, 1200];
    const pixel = ([cx, cy]: [number, number], [left, top, width]: [number, number, number, number]) => [((cx - left) / width) * 1024, ((cy - top) / width) * 1024];
    const canvas = { width: 1350, height: 560 };
    const whole = pixel(radarProjection(inferno, canvas).toCanvas(x, y), radarRect(inferno, canvas));
    const fitted = pixel(radarProjection(inferno, canvas, quarter).toCanvas(x, y), radarRect(inferno, canvas, quarter));
    expect(fitted[0]).toBeCloseTo(whole[0]);
    expect(fitted[1]).toBeCloseTo(whole[1]);
  });

  // A picture 1000 units square from (0, 0) to (1000, 1000), in game units
  const square: IRadar = { image: "x.png", pos_x: 0, pos_y: 1000, scale: 1, width: 1000, height: 1000, source: "official" };
  const grenade = (x: number | null, y: number | null) => ({ x, y } as IReplayGrenade);

  it("is the positions, the floor and the bursts on the picture, with a margin of its larger side", () => {
    const view = radarView(square, { minX: 300, maxX: 600, minY: 300, maxY: 500 }, [grenade(700, 400), grenade(null, null), grenade(500, 200)], { minX: 250, maxX: 650, minY: 350, maxY: 450 });
    // The box: x 250 to 700, y 200 to 500; its larger side 450, so the margin is 22.5
    const margin = VIEW_MARGIN * 450;
    expect(view).toEqual({ minX: 250 - margin, maxX: 700 + margin, minY: 200 - margin, maxY: 500 + margin });
    expect(radarView(square, null, [grenade(1, 1)])).toBeNull();
  });

  it("leaves out bursts off the picture: a decoy under the map does not shrink it", () => {
    const view = radarView(square, { minX: 300, maxX: 600, minY: 300, maxY: 500 }, [grenade(-900, 400), grenade(500, 1800)]);
    const margin = VIEW_MARGIN * 300;
    expect(view).toEqual({ minX: 300 - margin, maxX: 600 + margin, minY: 300 - margin, maxY: 500 + margin });
  });

  it("keeps the margin inside the picture, unless players stood past its edge", () => {
    // Players from the picture's left edge to its middle: no margin past x = 0
    expect(radarView(square, { minX: 0, maxX: 500, minY: 400, maxY: 600 })?.minX).toBe(0);
    // A player past the edge: the view keeps them, with no margin past them either
    expect(radarView(square, { minX: -40, maxX: 500, minY: 400, maxY: 600 })?.minX).toBe(-40);
  });

  it("never draws the picture more than MAX_ZOOM times its whole size: a game where nobody moved", () => {
    const point = radarView(square, { minX: 500, maxX: 500, minY: 500, maxY: 500 });
    const canvas = { width: 800, height: 600 };
    const [, , width] = radarRect(square, canvas, point);
    const whole = radarRect(square, canvas)[2];
    expect(width / whole).toBeCloseTo(MAX_ZOOM);
    // The point stays in the middle of the canvas
    expectPoint(radarProjection(square, canvas, point).toCanvas(500, 500), 400, 300);
  });

  it("keeps the insets free around players who stood at the view's edges", () => {
    const insets = { top: 40, right: 10, bottom: 10, left: 10 };
    const view = { minX: 0, maxX: 1000, minY: 0, maxY: 1000 };
    const projection = radarProjection(square, { width: 1000, height: 1050 }, view, insets, view);
    // 980 pixels across between the side insets; down, the top inset kept free and the rest below it
    expectPoint(projection.toCanvas(0, 1000), 10, 40);
    expectPoint(projection.toCanvas(1000, 0), 990, 40 + 980);
  });

  it("costs no size for the labels when the players stood away from the view's edges", () => {
    const insets = { top: 40, right: 10, bottom: 10, left: 10 };
    const view = { minX: 0, maxX: 1000, minY: 0, maxY: 1000 };
    const players = { minX: 300, maxX: 700, minY: 300, maxY: 700 };
    const canvas = { width: 1000, height: 1000 };
    expect(radarRect(square, canvas, view, insets, players)).toEqual([0, 0, 1000, 1000]);
    // Without the players' box the insets are not used at all
    expect(radarRect(square, canvas, view, insets)).toEqual([0, 0, 1000, 1000]);
  });

  it("gives up only the room the labels need when players stood at the view's top edge", () => {
    const insets = { top: 40, right: 0, bottom: 0, left: 0 };
    const view = { minX: 0, maxX: 1000, minY: 0, maxY: 1000 };
    const players = { minX: 300, maxX: 700, minY: 300, maxY: 1000 };
    const projection = radarProjection(square, { width: 1000, height: 1000 }, view, insets, players);
    expect(projection.pixelsPerUnit).toBeCloseTo(0.96);
    expectPoint(projection.toCanvas(500, 1000), 20 + 480, 40);
    expectPoint(projection.toCanvas(500, 0), 500, 1000);
  });

  it("counts only the floor the picture draws: a mesh reaching past the picture does not shrink it", () => {
    const players = { minX: 300, maxX: 600, minY: 300, maxY: 500 };
    const view = radarView(square, players, [], { minX: -500, maxX: 650, minY: 350, maxY: 1400 });
    // The floor on the picture: x 0 to 650, y 350 to 1000; with the players, x 0 to 650 and y 300 to 1000
    const margin = VIEW_MARGIN * 700;
    expect(view).toEqual({ minX: 0, maxX: 650 + margin, minY: 300 - margin, maxY: 1000 });
    // A floor wholly off the picture is left out
    expect(radarView(square, players, [], { minX: 2000, maxX: 3000, minY: 0, maxY: 1000 })).toEqual(radarView(square, players));
  });

  it("makes room above the top dot for its name and icon, more on a larger canvas", () => {
    const phone = labelInsets({ width: 374, height: 536 });
    const pc = labelInsets({ width: 1888, height: 897 });
    expect(phone.top).toBeGreaterThan(phone.bottom);
    expect(pc.top).toBeGreaterThan(phone.top);
    // On the PC the name and the icon reach about 43 pixels above the dot
    expect(pc.top).toBeGreaterThanOrEqual(43);
  });
});

describe("boundsProjection, the walked area (IX-054)", () => {
  it("is at least MIN_WALKED_SPAN across when nobody moved, the point in the middle", () => {
    const projection = boundsProjection({ minX: 100, maxX: 100, minY: 200, maxY: 200 }, { width: 600, height: 400 }, 0);
    expect(projection.pixelsPerUnit).toBeCloseTo(400 / MIN_WALKED_SPAN);
    expectPoint(projection.toCanvas(100, 200), 300, 200);
  });

  it("keeps the insets free", () => {
    const projection = boundsProjection({ minX: 0, maxX: 1000, minY: 0, maxY: 1000 }, { width: 1000, height: 1040 }, 0, { top: 40, right: 0, bottom: 0, left: 0 });
    expectPoint(projection.toCanvas(0, 1000), 0, 40);
    expectPoint(projection.toCanvas(1000, 0), 1000, 1040);
  });

  it("keeps its size when the insets fit in the margin, moving the area down only as far as the labels need", () => {
    const area = { minX: 0, maxX: 1000, minY: 0, maxY: 1000 };
    const canvas = { width: 1000, height: 1000 };
    // A 4% margin is 40 pixels: an inset of 30 fits in it, one of 48 moves the area 8 pixels down
    const narrow = boundsProjection(area, canvas, 0.04, { top: 30, right: 6, bottom: 6, left: 6 });
    expect(narrow.pixelsPerUnit).toBeCloseTo(0.92);
    expectPoint(narrow.toCanvas(0, 1000), 40, 40);
    const tall = boundsProjection(area, canvas, 0.04, { top: 48, right: 6, bottom: 6, left: 6 });
    expect(tall.pixelsPerUnit).toBeCloseTo(0.92);
    expectPoint(tall.toCanvas(0, 1000), 40, 48);
  });
});
