import { Button } from "@mui/material";
import { useTranslation } from "react-i18next";
import { LANG_BASE_PATH } from "../constants";

interface IViewSwitchProps {
  isThree: boolean;
  onChange: (isThree: boolean) => void;
  /** Smaller on a phone, where it lies over a small map */
  small?: boolean;
}

/** From the flat map to the 3D view and back (IX-102): one button that never moves and names the other view */
export const ViewSwitch: React.FC<IViewSwitchProps> = ({ isThree, onChange, small = false }) => {
  const { t } = useTranslation();
  return (
    <Button
      data-testid="replay-view"
      variant="outlined"
      aria-label={t(`${LANG_BASE_PATH}.view.${isThree ? "toFlat" : "toThree"}`) as string}
      onClick={(event) => {
        // After a click or a tap the space bar plays and pauses, as after one on a floor
        if (event.detail > 0) event.currentTarget.blur();
        onChange(!isThree);
      }}
      sx={{
        minWidth: 0,
        width: small ? 44 : 46,
        height: small ? 40 : 44,
        p: 0,
        fontSize: 16,
        fontWeight: 700,
        backgroundColor: "rgba(30, 30, 30, 0.85)",
        "&:hover": { backgroundColor: "rgba(50, 50, 50, 0.95)" },
      }}
    >
      {isThree ? "2D" : "3D"}
    </Button>
  );
};
