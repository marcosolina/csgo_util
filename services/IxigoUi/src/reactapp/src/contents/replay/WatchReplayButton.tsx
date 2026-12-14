import { IconButton, Tooltip } from "@mui/material";
import SmartDisplayIcon from "@mui/icons-material/SmartDisplay";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { UI_CONTEXT_PATH } from "../../lib/constants/paths";
import { LANG_BASE_PATH } from "./constants";
import { IWatchReplayButtonProps } from "./interfaces";

/** CS2 demos are named auto-<date>-<time>-<map>-Counter-Strike_2.dem; CSGO ones start with auto0- */
export const isCs2DemFileName = (fileName: string): boolean => /^auto-.*Counter-Strike_2\.dem$/.test(fileName);

/** Opens the replay page of a CS2 demo */
const WatchReplayButton: React.FC<IWatchReplayButtonProps> = ({ fileName }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <Tooltip title={t(`${LANG_BASE_PATH}.watch`) as string}>
      <IconButton
        data-testid="watch-replay"
        color="primary"
        aria-label={t(`${LANG_BASE_PATH}.watch`) as string}
        onClick={() => navigate(`${UI_CONTEXT_PATH}/replay/${encodeURIComponent(fileName)}`)}
      >
        <SmartDisplayIcon />
      </IconButton>
    </Tooltip>
  );
};

export default WatchReplayButton;
