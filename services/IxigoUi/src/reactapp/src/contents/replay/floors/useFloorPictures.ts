import { useEffect, useMemo, useState } from "react";
import { IRadar, RADARS_BASE_PATH } from "../../../services/radars";
import { IFloorPictures } from "./floorPicture";
import { IMapFloor, mapFloors } from "./mapFloors";
import { pixelsOf } from "./paintPicture";

export interface ILoadedFloors {
  /** The map's floors, from the lowest up; none on a map with one floor */
  floors: IMapFloor[];
  /** Their pictures: null until all have loaded, or when one fails */
  pictures: IFloorPictures | null;
  /** Every picture has loaded or one has failed; true on a map with one floor */
  done: boolean;
}

interface ILoaded {
  floors: IMapFloor[];
  pictures: IFloorPictures | null;
}

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(url));
    image.src = url;
  });

/** A picture of the radars' folder, decoded away from the page's own work where the browser can: a third of what the floors cost a replay's opening */
const loadPicture = async (name: string): Promise<HTMLImageElement | ImageBitmap> => {
  const url = `${RADARS_BASE_PATH}/${name}`;
  if (typeof createImageBitmap !== "function") return loadImage(url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return createImageBitmap(await response.blob());
};

/** Gives a decoded picture's memory back at once; an image element needs nothing */
const release = (picture: HTMLImageElement | ImageBitmap | null) => {
  if (picture && "close" in picture) picture.close();
};

/** The floors' pixels, each read as its picture comes: all together at the end they would stop the page (IX-015) */
const loadPixels = async (floors: IMapFloor[], radar: IRadar): Promise<Uint8ClampedArray[]> => {
  // The floors of one building are drawn inside its walls only: around them it is the map's own picture
  const around = radar.floors_within ? loadPicture(radar.image) : Promise.resolve(null);
  const pixels = await Promise.all(
    floors.map(async (floor) => {
      const [under, own] = await Promise.all([around, loadPicture(floor.image)]);
      const read = pixelsOf(under ? [under, own] : [own], radar.width, radar.height);
      release(own);
      if (!read) throw new Error(`${floor.image}: no pixels`);
      return read;
    })
  );
  release(await around);
  return pixels;
};

/**
 * Loads the pictures of a radar's floors, all or none: with one missing the page draws the main floor alone, as
 * it does a map with one floor. What it returns belongs to the radar it is given, as useRadarPicture's.
 */
export const useFloorPictures = (radar: IRadar | null): ILoadedFloors => {
  const floors = useMemo(() => mapFloors(radar), [radar]);
  const [loaded, setLoaded] = useState<ILoaded | null>(null);

  useEffect(() => {
    if (!radar || floors.length === 0) return;
    let current = true;
    loadPixels(floors, radar).then(
      (pixels) => current && setLoaded({ floors, pictures: { width: radar.width, height: radar.height, pixels } }),
      () => current && setLoaded({ floors, pictures: null })
    );
    return () => {
      current = false;
    };
  }, [radar, floors]);

  if (floors.length === 0) return { floors, pictures: null, done: true };
  return loaded?.floors === floors ? { floors, pictures: loaded.pictures, done: true } : { floors, pictures: null, done: false };
};
