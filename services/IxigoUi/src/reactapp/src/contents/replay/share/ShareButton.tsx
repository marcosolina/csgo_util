import { IconButton, Tooltip } from "@mui/material";
import ShareIcon from "@mui/icons-material/Share";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LANG_BASE_PATH } from "../constants";
import { floorLabel } from "../floors/mapFloors";
import { clockLabelAt } from "../playback/clockLabel";
import { PlaybackClock } from "../playback/PlaybackClock";
import { ReplayIndex } from "../playback/replayIndex";
import ShareDialog, { IShareLink } from "./ShareDialog";
import { ISharedView, momentLink, momentOf, replayLink } from "./shareLinks";

interface IShare {
  /** Pauses the replay, so the map shows the moment shared, and opens the dialog */
  open: () => void;
  /** The dialog, to render where it stays mounted when the controls are arranged anew (a phone turned, IX-062) */
  dialog: JSX.Element;
}

/**
 * Share (IX-048): the dialog with the replay's link and the moment's (the tick shown, in the view
 * shown). Kept apart from its button, so the dialog stays open while the button moves to another arrangement
 */
export const useShare = (index: ReplayIndex, clock: PlaybackClock, view: ISharedView): IShare => {
  const { t } = useTranslation();
  // Kept while the dialog closes, so its content does not empty during the animation
  const [links, setLinks] = useState<IShareLink[]>([]);
  const [shown, setShown] = useState(false);
  const { file, map } = index.replay.demo;

  const open = () => {
    clock.pause();
    const origin = window.location.origin;
    const found: IShareLink[] = [{ key: "replay", label: t(`${LANG_BASE_PATH}.share.replay`), url: replayLink(origin, file) }];
    const moment = momentOf(index, clock.getTick());
    if (moment) {
      const label = clockLabelAt(index, moment.tick);
      const clockText = label.phase === "freeze" || label.phase === "bomb" ? t(`${LANG_BASE_PATH}.share.${label.phase}Time`, { time: label.time }) : label.time;
      found.push({ key: "moment", label: t(`${LANG_BASE_PATH}.share.${view.isThree ? "momentInThree" : view.floor === 0 ? "moment" : "momentOnFloor"}`, { round: moment.round, clock: clockText, floor: floorLabel(view.floor) }), url: momentLink(origin, file, moment, view) });
    }
    setLinks(found);
    setShown(true);
  };

  return { open, dialog: <ShareDialog open={shown} onClose={() => setShown(false)} title={`${map} · ${file}`} links={links} /> };
};

/** Share's button, beside the speeds, or at the top of the column on a phone held sideways */
export const ShareButton: React.FC<{ onClick: () => void; size?: "small" | "medium" }> = ({ onClick, size }) => {
  const { t } = useTranslation();
  return (
    // Not interactive, as play's: an open tooltip would sit over the round and the clock in the column
    <Tooltip title={t(`${LANG_BASE_PATH}.share.button`) as string} disableInteractive>
      <IconButton data-testid="replay-share" color="primary" size={size} aria-label={t(`${LANG_BASE_PATH}.share.button`) as string} onClick={onClick}>
        <ShareIcon />
      </IconButton>
    </Tooltip>
  );
};
