import { useEffect, useState } from "react";
import { IRadar, RADARS_BASE_PATH } from "../../services/radars";

export interface IRadarPicture {
  /** The radar's picture: null without a radar, until it loads, or when it fails */
  image: HTMLImageElement | null;
  /** The picture of this radar has loaded or failed; true without a radar */
  done: boolean;
}

interface ILoaded {
  radar: IRadar | null;
  image: HTMLImageElement | null;
}

/**
 * Loads the radar's picture. What it returns always belongs to the radar it is given: in the render where a radar
 * comes, its picture is already not done. A done flag kept from the render without a radar made the page count
 * that render as ready, show the viewer with a wrong note and take it away again (the evaluator of IX-041, round 2).
 */
export const useRadarPicture = (radar: IRadar | null): IRadarPicture => {
  const [loaded, setLoaded] = useState<ILoaded>({ radar: null, image: null });

  useEffect(() => {
    if (!radar) return;
    let current = true;
    const image = new Image();
    image.onload = () => current && setLoaded({ radar, image });
    // Without its picture the radar is useless: the walked area takes its place
    image.onerror = () => current && setLoaded({ radar, image: null });
    image.src = `${RADARS_BASE_PATH}/${radar.image}`;
    return () => {
      current = false;
    };
  }, [radar]);

  if (!radar) return { image: null, done: true };
  return loaded.radar === radar ? { image: loaded.image, done: true } : { image: null, done: false };
};
