import { Box, ToggleButton, Tooltip } from "@mui/material";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore";
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { LANG_BASE_PATH } from "../../constants";
import { FloorSwitch } from "../../floors/FloorSwitch";
import { IFloorsShown } from "../View3d";

interface IRealFloorsProps {
  /** The floors there are, from the highest down */
  numbers: number[];
  /** The one that is open; null with the floors apart */
  open: number | null;
  floors: IFloorsShown;
  onChange: (floors: IFloorsShown) => void;
}

/**
 * How the floors of the real map are shown (IX-130): open at one of them, chosen by its number; following the chosen
 * player from one to another; or all of them pulled apart.
 */
export const RealFloors: React.FC<IRealFloorsProps> = ({ numbers, open, floors, onChange }) => {
  const { t } = useTranslation();
  if (numbers.length === 0) return null;
  const way = (key: "follow" | "apart", isOn: boolean, icon: ReactNode, next: IFloorsShown) => (
    <Tooltip title={t(`${LANG_BASE_PATH}.floors.${key}`) as string} placement="left" disableInteractive>
      <ToggleButton
        data-testid={`replay-floors-${key}`}
        data-keeps-space
        value={key}
        selected={isOn}
        color="primary"
        aria-label={t(`${LANG_BASE_PATH}.floors.${key}`) as string}
        onClick={(event) => {
          // After a click the space bar plays and pauses, as after one on a floor
          if (event.detail > 0) event.currentTarget.blur();
          onChange(next);
        }}
        sx={{ width: 46, height: 42, p: 0, backgroundColor: "rgba(30, 30, 30, 0.85)", "&.Mui-selected, &.Mui-selected:hover": { backgroundColor: "primary.main", color: "primary.contrastText" } }}
      >
        {icon}
      </ToggleButton>
    </Tooltip>
  );
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
      {way("apart", floors.areApart, <UnfoldMoreIcon />, { ...floors, areApart: !floors.areApart })}
      {way("follow", floors.isFollowing && !floors.areApart, <MyLocationIcon fontSize="small" />, { ...floors, areApart: false, isFollowing: floors.areApart || !floors.isFollowing, floor: open ?? floors.floor })}
      <FloorSwitch numbers={numbers} shown={open ?? NaN} onChange={(floor) => onChange({ areApart: false, isFollowing: false, floor })} />
    </Box>
  );
};
