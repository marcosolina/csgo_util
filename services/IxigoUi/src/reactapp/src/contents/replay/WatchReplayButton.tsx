import { IconButton, Tooltip } from "@mui/material";
import SmartDisplayIcon from "@mui/icons-material/SmartDisplay";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useOptionalPageMemory } from "../../common/material-table/page-memory";
import { LANG_BASE_PATH } from "./constants";
import { IWatchReplayButtonProps } from "./interfaces";
import { IReplayNavigationState, replayPath } from "./navigation";

/** CS2 demos are named auto-<date>-<time>-<map>-Counter-Strike_2.dem; CSGO ones start with auto0- */
export const isCs2DemFileName = (fileName: string): boolean => /^auto-.*Counter-Strike_2\.dem$/.test(fileName);

/**
 * Opens the replay page of a CS2 demo, at a round when its query names one, telling the replay which page it came
 * from so its back button goes back there. A page that remembers its tables is remembered first; `onOpen` lets
 * another page remember itself
 */
const WatchReplayButton: React.FC<IWatchReplayButtonProps> = ({ fileName, from, query = "", label, testId = "watch-replay", onOpen }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const memory = useOptionalPageMemory();
  const text = label ?? (t(`${LANG_BASE_PATH}.watch`) as string);
  const state: IReplayNavigationState = { from };
  return (
    <Tooltip title={text}>
      <IconButton
        data-testid={testId}
        color="primary"
        aria-label={text}
        onClick={(event) => {
          memory?.remember(event.currentTarget);
          onOpen?.(event.currentTarget);
          navigate(replayPath(fileName, query), { state });
        }}
      >
        <SmartDisplayIcon />
      </IconButton>
    </Tooltip>
  );
};

export default WatchReplayButton;
