import { IReplayPlayer } from "../../../services/dem-manager";
import { FLOOR_CELL_PIXELS } from "./floorPicture";
import { FloorView, opacityOf, steady } from "./FloorView";
import { IMapFloor } from "./mapFloors";
import { IFloorGround } from "./meshCells";

const FLOORS: IMapFloor[] = [
  { number: -1, image: "lower.png", from: -1000, to: 0 },
  { number: 0, image: "main.png", from: 0, to: 1000 },
];
// Two squares of 10 units: the first drawn alike on both floors, the second not
const RADAR = { pos_x: 0, pos_y: 10, scale: 10 / FLOOR_CELL_PIXELS, width: 2 * FLOOR_CELL_PIXELS, height: FLOOR_CELL_PIXELS };
const SAME = [
  [Uint8Array.of(1, 1), Uint8Array.of(1, 0)],
  [Uint8Array.of(1, 0), Uint8Array.of(1, 1)],
];

/** A player at (x, 5) with a height on each frame; null while dead */
const playerAt = (heights: (number | null)[], x: number | number[] = 15): IReplayPlayer => {
  const at = heights.map((_, i) => (Array.isArray(x) ? x[i] : x));
  return { x: at, y: at.map(() => 5), z: heights.map((z) => z ?? 0), alive: heights.map((z) => (z === null ? 0 : 1)), team: heights.map(() => 2) } as unknown as IReplayPlayer;
};
// 8 frames a second: a mark must last 4
let grounds: IFloorGround[] | null = null;
const viewOf = (shown: number, ...players: IReplayPlayer[]) => new FloorView({ players, frameCount: players[0]?.x.length ?? 0, sampleEvery: 8, demo: { tickRate: 64 } }, RADAR, FLOORS, SAME, grounds, shown);
const marksOf = (view: FloorView, frames: number) => Array.from({ length: frames }, (_, f) => view.at(f).player(0));

describe("a point's mark", () => {
  it("is above or below the floor shown, by its height", () => {
    expect(viewOf(1).at(0).point(15, 5, -20)).toBe(-1);
    expect(viewOf(1).at(0).point(15, 5, 20)).toBe(0);
    expect(viewOf(0).at(0).point(15, 5, 20)).toBe(1);
  });

  it("is on the floor shown where both floors are drawn alike, and without a height", () => {
    expect(viewOf(1).at(0).point(5, 5, -20)).toBe(0);
    expect(viewOf(1).at(0).point(15, 5, null)).toBe(0);
  });

  it("goes by the height alone off the picture", () => {
    expect(viewOf(1).at(0).point(-50, 5, -20)).toBe(-1);
  });
});

describe("the mark of something in the air", () => {
  const ground = (...heights: number[]): IFloorGround => ({ columns: 2, rows: 1, cells: Uint8Array.from(heights, (h) => (Number.isNaN(h) ? 0 : 1)), lowest: Float32Array.from(heights), highest: Float32Array.from(heights) });
  afterEach(() => (grounds = null));

  it("is that of the ground under it, however high it flies", () => {
    grounds = [ground(NaN, -100), ground(NaN, 150)];
    // Thrown from the lower floor, over the height where the main one starts, then above the main floor's ground
    expect(viewOf(0).at(0).air(15, 5, 40)).toBe(0);
    expect(viewOf(1).at(0).air(15, 5, 40)).toBe(-1);
    expect(viewOf(0).at(0).air(15, 5, 160)).toBe(1);
  });

  it("goes by a height an arm lower where no ground is known", () => {
    expect(viewOf(0).at(0).air(15, 5, 40)).toBe(0);
    expect(viewOf(0).at(0).air(15, 5, 100)).toBe(1);
    grounds = [ground(NaN, NaN), ground(NaN, NaN)];
    expect(viewOf(0).at(0).air(15, 5, 40)).toBe(0);
    expect(viewOf(0).at(0).air(15, 5, null)).toBe(0);
  });
});

describe("a player's mark", () => {
  it("follows the player to another floor, and does not change for a jump or a step on the stairs", () => {
    expect(marksOf(viewOf(1, playerAt([5, 5, 5, 5, -5, -5, 5, 5, 5, 5, -5, -5, -5, -5, -5])), 15)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -1, -1, -1, -1, -1]);
  });

  it("takes the first mark that lasts when a stretch starts with a short one", () => {
    expect(marksOf(viewOf(1, playerAt([-5, 5, 5, 5, 5, 5])), 6)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("stays as it was while the player is dead, and starts afresh at the respawn", () => {
    expect(marksOf(viewOf(1, playerAt([-5, -5, -5, -5, null, null, 5, 5, 5, 5])), 10)).toEqual([-1, -1, -1, -1, -1, -1, 0, 0, 0, 0]);
  });

  it("does not hold a mark across a teleport", () => {
    // Moved far away between two frames, for three frames only: too short to hold, but its own stretch
    expect(marksOf(viewOf(1, playerAt([5, 5, 5, 5, -5, -5, -5], [15, 15, 15, 15, 900, 900, 900])), 7)).toEqual([0, 0, 0, 0, -1, -1, -1]);
  });

  it("is on the floor shown for a player the replay does not have", () => {
    expect(viewOf(1).at(0).player(7)).toBe(0);
  });
});

describe("steady", () => {
  it("leaves a stretch with no mark that lasts as it is", () => {
    const track = Int8Array.of(0, 1, 0);
    steady(track, 0, 3, 4);
    expect(Array.from(track)).toEqual([0, 1, 0]);
  });
});

it("draws what is on another floor fainter", () => {
  expect(opacityOf(0)).toBe(1);
  expect(opacityOf(-1)).toBeLessThan(0.5);
  expect(opacityOf(1)).toBe(opacityOf(-1));
});
