import { IconButton, Tooltip } from "@mui/material";
import ShareIcon from "@mui/icons-material/Share";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LANG_BASE_PATH } from "../constants";
import { clockLabelAt } from "../playback/clockLabel";
import { PlaybackClock } from "../playback/PlaybackClock";
import { ReplayIndex } from "../playback/replayIndex";
import ShareDialog, { IShareLink } from "./ShareDialog";
import { momentLink, momentOf, replayLink } from "./shareLinks";

interface IShareButtonProps {
  index: ReplayIndex;
  clock: PlaybackClock;
}

/**
 * Share, beside the speeds (IX-048): pauses the replay, so the map shows the moment shared, and opens the dialog
 * with the replay's link and the moment's (5 seconds before the tick shown, not before its round's start)
 */
const ShareButton: React.FC<IShareButtonProps> = ({ index, clock }) => {
  const { t } = useTranslation();
  // Kept while the dialog closes, so its content does not empty during the animation
  const [links, setLinks] = useState<IShareLink[]>([]);
  const [shown, setShown] = useState(false);
  const { file, map } = index.replay.demo;

  const openDialog = () => {
    clock.pause();
    const origin = window.location.origin;
    const found: IShareLink[] = [{ key: "replay", label: t(`${LANG_BASE_PATH}.share.replay`), url: replayLink(origin, file) }];
    const moment = momentOf(index, clock.getTick());
    if (moment) {
      const label = clockLabelAt(index, moment.tick);
      const clockText = label.freezeTime ? t(`${LANG_BASE_PATH}.share.freezeTime`, { time: label.time }) : label.time;
      found.push({ key: "moment", label: t(`${LANG_BASE_PATH}.share.moment`, { round: moment.round, clock: clockText }), url: momentLink(origin, file, moment) });
    }
    setLinks(found);
    setShown(true);
  };

  return (
    <>
      <Tooltip title={t(`${LANG_BASE_PATH}.share.button`) as string}>
        <IconButton data-testid="replay-share" color="primary" aria-label={t(`${LANG_BASE_PATH}.share.button`) as string} onClick={openDialog}>
          <ShareIcon />
        </IconButton>
      </Tooltip>
      <ShareDialog open={shown} onClose={() => setShown(false)} title={`${map} · ${file}`} links={links} />
    </>
  );
};

export default ShareButton;
