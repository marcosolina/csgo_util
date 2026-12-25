import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useTranslation } from "react-i18next";
import { LANG_BASE_PATH } from "../constants";
import { floorLabel } from "./mapFloors";

interface IFloorSwitchProps {
  /** The floors to choose from, from the highest down */
  numbers: number[];
  shown: number;
  onChange: (floor: number) => void;
  /** Smaller on a phone, where it lies over a small map */
  small?: boolean;
}

/** The floors of the map as plain numbers, one above the other as they are in it (IX-015); nothing on a map with one floor */
export const FloorSwitch: React.FC<IFloorSwitchProps> = ({ numbers, shown, onChange, small = false }) => {
  const { t } = useTranslation();
  if (numbers.length === 0) return null;
  const width = small ? 38 : 46;
  const height = small ? 34 : 42;
  return (
    <ToggleButtonGroup
      data-testid="replay-floors"
      orientation="vertical"
      exclusive
      value={shown}
      onChange={(event: React.MouseEvent<HTMLElement>, floor: number | null) => {
        // After a click or a tap the space bar plays and pauses, as it does after one on a speed or a round: the button
        // keeps it only for whoever came to it with the keyboard (whose press counts no clicks)
        if (event.detail > 0) event.currentTarget.blur();
        // Pressed again, the floor shown is chosen by hand: it stays, also where the page followed a player to it
        onChange(floor ?? shown);
      }}
      aria-label={t(`${LANG_BASE_PATH}.floors.label`) as string}
      sx={{ backgroundColor: "rgba(30, 30, 30, 0.85)" }}
    >
      {numbers.map((number) => (
        <ToggleButton
          key={number}
          data-testid={`replay-floor-${number}`}
          value={number}
          color="primary"
          aria-label={t(`${LANG_BASE_PATH}.floors.floor`, { number: floorLabel(number) }) as string}
          sx={{ width, height, p: 0, fontSize: small ? 15 : 17, lineHeight: 1, "&.Mui-selected, &.Mui-selected:hover": { backgroundColor: "primary.main", color: "primary.contrastText" } }}
        >
          {floorLabel(number)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
};
