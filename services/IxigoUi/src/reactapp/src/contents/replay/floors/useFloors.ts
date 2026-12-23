import { useMemo } from "react";
import { IReplay } from "../../../services/dem-manager";
import { IRadar } from "../../../services/radars";
import { BACKGROUND_RGB, RadarImage } from "../canvas/drawMap";
import { INavMesh } from "../floor/navMesh";
import { alikeCells, cellGrid, composeFloor, IFloorPictures } from "./floorPicture";
import { pixelCanvas } from "./paintPicture";
import { FloorView, IFloorView, ONE_FLOOR_VIEW } from "./FloorView";
import { IMapFloor } from "./mapFloors";
import { meshCells, sameGround } from "./meshCells";

export interface IFloors {
  /** The numbers of the floors to choose from, from the highest down; none on a map with one floor */
  numbers: number[];
  /** The floor shown: the one asked for, or 0 when the map does not have it */
  shown: number;
  /** The picture to draw: the floor's own, or the radar's */
  image: RadarImage | null;
  view: IFloorView;
}

interface IFloorsInputs {
  replay: IReplay;
  radar: IRadar | null;
  radarImage: HTMLImageElement | null;
  floors: IMapFloor[];
  floorPictures: IFloorPictures | null;
  navMesh: INavMesh | null;
  /** The number of the floor asked for */
  floor: number;
}

/**
 * What the page draws of a map with several floors: the floor chosen, in colour with the others darker, and who
 * and what is on it (IX-015). A map with one floor, or whose floors' pictures did not all load, is its radar.
 */
export const useFloors = ({ replay, radar, radarImage, floors, floorPictures: pictures, navMesh, floor }: IFloorsInputs): IFloors => {
  const alike = useMemo(() => (radar && pictures ? alikeCells(pictures, radar.floors_within) : null), [radar, pictures]);
  const grounds = useMemo(() => (radar && navMesh && pictures ? meshCells(navMesh.areas, radar, floors) : null), [radar, navMesh, pictures, floors]);
  const asked = floors.findIndex((f) => f.number === floor);
  const index = asked >= 0 ? asked : floors.findIndex((f) => f.number === 0);

  const same = useMemo(() => (radar && alike ? sameGround(alike, grounds, cellGrid(radar.width, radar.height).columns, radar.floors_within) : null), [radar, alike, grounds]);

  // Each floor's picture is composed the first time it is shown
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new cache for new pictures or a new mesh
  const composedPictures = useMemo(() => new Map<number, HTMLCanvasElement>(), [pictures, grounds]);
  const image = useMemo(() => {
    if (!radarImage || !pictures || !alike) return null;
    const made = composedPictures.get(index);
    if (made) return made;
    const ctx = pixelCanvas(pictures.width, pictures.height);
    if (!ctx) return null;
    const composed = ctx.createImageData(pictures.width, pictures.height);
    composeFloor(pictures, alike, grounds, index, BACKGROUND_RGB, composed.data);
    ctx.putImageData(composed, 0, 0);
    composedPictures.set(index, ctx.canvas);
    return ctx.canvas;
  }, [radarImage, pictures, alike, grounds, index, composedPictures]);

  const view = useMemo(() => (radar && same && image ? new FloorView(replay, radar, floors, same, grounds, index) : ONE_FLOOR_VIEW), [replay, radar, floors, same, grounds, image, index]);
  const numbers = useMemo(() => (image ? floors.map((f) => f.number).reverse() : []), [image, floors]);

  return image ? { numbers, shown: floors[index].number, image, view } : { numbers, shown: 0, image: radarImage, view };
};
