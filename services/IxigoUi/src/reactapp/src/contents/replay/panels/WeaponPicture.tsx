import { memo } from "react";
import { IWeapons } from "../../../services/weapons";
import { alpha, isUsableIcon } from "../canvas/weaponIcons";

interface IWeaponPictureProps {
  weapons: IWeapons | null;
  /** The icon's name in weapons.json, or an item definition index */
  name?: string;
  item?: number | null;
  /** The icon is fitted in this box, in CSS pixels, and made smaller in a box with less room */
  height: number;
  maxWidth: number;
  color?: string;
}

/** A weapon's icon from the game's HUD, as the map draws it over the players; nothing when the file has none for it */
export const WeaponPicture: React.FC<IWeaponPictureProps> = memo(({ weapons, name, item, height, maxWidth, color = "#fff" }) => {
  const key = name ?? weapons?.items[String(item)];
  const icon = key ? weapons?.icons[key] : undefined;
  if (!isUsableIcon(icon)) return null;
  const scale = Math.min(maxWidth / icon.w, height / icon.h);
  return (
    <svg data-testid="weapon-icon" data-weapon={key} width={icon.w * scale} height={icon.h * scale} viewBox={`0 0 ${icon.w} ${icon.h}`} style={{ flex: "none", display: "block", maxWidth: "100%" }} aria-hidden>
      {icon.paths.map((path, i) => (
        <path key={i} d={path.d} fill={color} fillRule={path.evenodd === true ? "evenodd" : "nonzero"} opacity={alpha(path.opacity)} />
      ))}
    </svg>
  );
});
WeaponPicture.displayName = "WeaponPicture";
