import { alikeCells, cellGrid, composeFloor, FLOOR_CELL_PIXELS, IFloorPictures, OTHER_FLOOR_LIGHT } from "./floorPicture";

type Colour = [number, number, number];
const BACKGROUND: Colour = [18, 18, 18];
const YELLOW: Colour = [110, 105, 55];
const PURPLE: Colour = [62, 35, 50];
const GREY: Colour = [38, 38, 38];

/** Pictures of one row of squares, each square in one colour */
const picturesOf = (...floors: Colour[][]): IFloorPictures => {
  const width = floors[0].length * FLOOR_CELL_PIXELS;
  const height = FLOOR_CELL_PIXELS;
  const pixels = floors.map((squares) => {
    const out = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) out.set([...squares[Math.floor((i % width) / FLOOR_CELL_PIXELS)], 255], i * 4);
    return out;
  });
  return { width, height, pixels };
};

/** The composed picture's colour in each square */
const composed = (pictures: IFloorPictures, shown: number, onMesh?: number[][]): Colour[] => {
  const meshes = onMesh?.map((cells) => ({ ...cellGrid(pictures.width, pictures.height), cells: Uint8Array.from(cells) })) ?? null;
  const out = new Uint8ClampedArray(pictures.pixels[0].length);
  composeFloor(pictures, alikeCells(pictures), meshes, shown, BACKGROUND, out);
  return Array.from({ length: pictures.width / FLOOR_CELL_PIXELS }, (_, square) => Array.from(out.slice(square * FLOOR_CELL_PIXELS * 4, square * FLOOR_CELL_PIXELS * 4 + 3)) as Colour);
};

const darker = (colour: Colour): Colour => colour.map((v, c) => Math.round(BACKGROUND[c] + (v - BACKGROUND[c]) * OTHER_FLOOR_LIGHT)) as Colour;

describe("a floor's picture", () => {
  it("is the floor's own where it is lit, and the other floor's, darker, where it is not", () => {
    const pictures = picturesOf([YELLOW, BACKGROUND, GREY], [GREY, YELLOW, YELLOW]);
    expect(composed(pictures, 0)).toEqual([YELLOW, darker(YELLOW), darker(YELLOW)]);
    expect(composed(pictures, 1)).toEqual([GREY, YELLOW, YELLOW].map((c, i) => (i === 0 ? darker(YELLOW) : c)));
  });

  it("keeps a dark floor in its colours where the mesh has floor of that storey", () => {
    const pictures = picturesOf([PURPLE], [YELLOW]);
    expect(composed(pictures, 0)).toEqual([darker(YELLOW)]);
    expect(composed(pictures, 0, [[1], [1]])).toEqual([PURPLE]);
  });

  it("does not darken what the floors draw alike, and leaves the empty ground as it is", () => {
    const pictures = picturesOf([YELLOW, BACKGROUND, PURPLE], [YELLOW, BACKGROUND, PURPLE]);
    expect(composed(pictures, 0)).toEqual([YELLOW, BACKGROUND, PURPLE]);
    expect(composed(pictures, 1)).toEqual([YELLOW, BACKGROUND, PURPLE]);
  });

  it("takes the brightest of the other floors", () => {
    const TEAL: Colour = [40, 90, 90];
    expect(composed(picturesOf([BACKGROUND], [TEAL], [YELLOW]), 0)).toEqual([darker(YELLOW)]);
  });
});

describe("where two floors are drawn alike", () => {
  it("is told square by square, both ways, and a floor is always like itself", () => {
    const alike = alikeCells(picturesOf([YELLOW, YELLOW, BACKGROUND], [YELLOW, GREY, BACKGROUND]));
    expect(Array.from(alike[0][1])).toEqual([1, 0, 1]);
    expect(Array.from(alike[1][0])).toEqual([1, 0, 1]);
    expect(Array.from(alike[0][0])).toEqual([1, 1, 1]);
  });
});
