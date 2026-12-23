/** One floor of a map with several: its own picture, at the same place and scale, and the heights it takes */
export interface IRadarFloor {
  /** `default` for the main one */
  name: string;
  image: string;
  altitude_min: number;
  altitude_max: number;
}

/** One map's radar picture and where it sits in game coordinates (from the game's overview file) */
export interface IRadar {
  image: string;
  /** Game coordinate of the picture's left edge */
  pos_x: number;
  /** Game coordinate of the picture's top edge */
  pos_y: number;
  /** Game units per pixel of the picture */
  scale: number;
  width: number;
  height: number;
  source: "official" | "workshop";
  game_version?: string;
  workshop_id?: string;
  /** Only on maps whose overview names its floors, a single one at times */
  floors?: IRadarFloor[];
  /** When the floors are of one building of the map only (Lake's house): its walls on the picture, in pixels: left, top, right, bottom */
  floors_within?: number[];
}

export type IRadars = Record<string, IRadar>;
