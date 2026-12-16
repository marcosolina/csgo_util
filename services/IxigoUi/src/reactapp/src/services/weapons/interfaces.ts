/**
 * public/weapons/weapons.json, written by tools/weapons/extract-weapons.ts from the game's HUD icons
 * (see its README): the weapon each item definition index shows, and each icon as SVG path data.
 */
export interface IWeapons {
  game_version: string;
  /** Item definition index (as a string) to icon name */
  items: Record<string, string>;
  icons: Record<string, IWeaponIcon>;
}

export interface IWeaponIcon {
  /** The icon's size in its own units; it faces right, its origin is the top left corner */
  w: number;
  h: number;
  /** Drawn in order: fill each with its rule and opacity */
  paths: IWeaponIconPath[];
}

export interface IWeaponIconPath {
  d: string;
  /** Fill with the even-odd rule */
  evenodd?: boolean;
  /** 0 to 1 when not 1 */
  opacity?: number;
}
