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
}

export type IRadars = Record<string, IRadar>;
