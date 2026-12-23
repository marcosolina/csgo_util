import { IRadar } from "../../../services/radars";

/** One floor of a map with several, from the radar's `floors` (radars.json) */
export interface IMapFloor {
  /** What the page calls it: 0 is the game's own main floor (`default`), then 1, 2 going up and -1 going down */
  number: number;
  image: string;
  /** The heights it takes, in game units: from the first, up to and without the second */
  from: number;
  to: number;
}

const MAIN_FLOOR = "default";

/**
 * The radar's floors from the lowest up, or none for a map with one floor (or one whose entry names no main
 * floor). The heights count, not the names: Boulder's lower floor is called `higher1`.
 */
export const mapFloors = (radar: Pick<IRadar, "floors"> | null): IMapFloor[] => {
  const floors = [...(radar?.floors ?? [])].sort((a, b) => a.altitude_min - b.altitude_min);
  const main = floors.findIndex((floor) => floor.name === MAIN_FLOOR);
  if (floors.length < 2 || main < 0) return [];
  return floors.map((floor, i) => ({ number: i - main, image: floor.image, from: floor.altitude_min, to: floor.altitude_max }));
};

/** The index of the floor a height is on; below them all the lowest, above them all the highest */
export const floorIndexAt = (floors: IMapFloor[], z: number): number => {
  for (let i = floors.length - 1; i > 0; i--) if (z >= floors[i].from) return i;
  return 0;
};

/** A floor's number as the page writes it, with a true minus sign */
export const floorLabel = (number: number): string => (number < 0 ? `\u2212${-number}` : String(number));
