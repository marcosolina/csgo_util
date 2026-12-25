import { IRadar } from "../../../../services/radars";
import { INavArea } from "../../floor/navMesh";

/** The picture's side, in pixels, and how much wider than the mesh it is */
const SIDE = 512;
const ROOM = 1.1;
const GREY = [74, 78, 84, 255];

/**
 * A ground of one colour, as large as the map's mesh, for a map without a radar: the 3D view stands on it while the map's
 * real walls come (IX-130)
 */
export const plainGround = (areas: Pick<INavArea, "minX" | "maxX" | "minY" | "maxY">[]): { radar: IRadar; picture: ImageData } => {
  const box = areas.reduce((b, a) => ({ minX: Math.min(b.minX, a.minX), maxX: Math.max(b.maxX, a.maxX), minY: Math.min(b.minY, a.minY), maxY: Math.max(b.maxY, a.maxY) }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
  const side = Math.max(box.maxX - box.minX, box.maxY - box.minY) * ROOM;
  const pixels = new Uint8ClampedArray(SIDE * SIDE * 4);
  for (let i = 0; i < pixels.length; i++) pixels[i] = GREY[i % 4];
  return {
    radar: { image: "", source: "official", pos_x: (box.minX + box.maxX - side) / 2, pos_y: (box.minY + box.maxY + side) / 2, scale: side / SIDE, width: SIDE, height: SIDE },
    picture: new ImageData(pixels, SIDE, SIDE),
  };
};
