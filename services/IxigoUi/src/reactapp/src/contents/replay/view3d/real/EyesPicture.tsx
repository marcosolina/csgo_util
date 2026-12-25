import { Box, IconButton, Paper, Tooltip, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import OpenInFullIcon from "@mui/icons-material/OpenInFull";
import CloseFullscreenIcon from "@mui/icons-material/CloseFullscreen";
import { ReactNode, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LANG_BASE_PATH, teamColor } from "../../constants";
import { PlaybackClock } from "../../playback/PlaybackClock";
import { PlayerEyes } from "../../playback/playerEyes";
import { ReplayIndex } from "../../playback/replayIndex";
import { useMoment } from "../../playback/useMoment";

interface IEyesPictureProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  player: number;
  /** Given the canvas the map's component draws on, and null when it goes */
  onCanvas: (canvas: HTMLCanvasElement | null) => void;
  onClose: () => void;
  /** Said in the picture's place until the map's real walls are there */
  waiting?: ReactNode;
}

/** The picture's width: a part of the map's, no more than so many pixels */
const SIZES = { small: "min(480px, 34%)", large: "min(1120px, 74%)" };

/** What the chosen player sees, in the map's lower left corner (IX-020): a click makes it large, and small again */
export const EyesPicture: React.FC<IEyesPictureProps> = ({ index, clock, player, onCanvas, onClose, waiting }) => {
  const { t } = useTranslation();
  const [isLarge, setIsLarge] = useState(false);
  // Who joins during a round has a card, and is in the game from the next one on
  const eyes = useMemo(() => new PlayerEyes(index), [index]);
  const isInGame = useMoment(clock, ({ tick }) => eyes.at(player, tick) !== null);
  const side = useMoment(clock, ({ tick }) => index.sideAt(player, tick));
  const name = index.replay.players[player]?.name ?? "";
  const text = (key: string) => t(`${LANG_BASE_PATH}.eyes.${key}`, { name, interpolation: { escapeValue: false } }) as string;
  const change = () => setIsLarge((large) => !large);
  // After a click the space bar plays and pauses, as after one on a floor
  const freely = (act: () => void) => (event: React.MouseEvent<HTMLElement>) => {
    if (event.detail > 0) event.currentTarget.blur();
    act();
  };
  return (
    <Paper
      data-testid="replay-eyes"
      data-player={player}
      elevation={6}
      sx={{ position: "absolute", left: 0, bottom: 0, width: SIZES[isLarge ? "large" : "small"], overflow: "hidden", backgroundImage: "none", backgroundColor: "#1c1c1c" }}
    >
      <Box sx={{ display: "flex", alignItems: "center", pl: 1, minHeight: 30 }}>
        <Typography noWrap sx={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700, color: side === null ? undefined : teamColor(side) }}>
          {name}
        </Typography>
        <Tooltip title={text(isLarge ? "smaller" : "larger")} disableInteractive>
          <IconButton size="small" data-testid="replay-eyes-size" data-keeps-space aria-label={text(isLarge ? "smaller" : "larger")} onClick={freely(change)}>
            {isLarge ? <CloseFullscreenIcon sx={{ fontSize: 16 }} /> : <OpenInFullIcon sx={{ fontSize: 16 }} />}
          </IconButton>
        </Tooltip>
        <Tooltip title={text("close")} disableInteractive>
          <IconButton size="small" data-testid="replay-eyes-close" data-keeps-space aria-label={text("close")} onClick={freely(onClose)}>
            <CloseIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Tooltip>
      </Box>
      <Box sx={{ position: "relative", aspectRatio: "16 / 9", backgroundColor: "#121212" }}>
        <canvas ref={onCanvas} role="img" aria-label={text("label")} onClick={change} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", cursor: "pointer" }} />
        {(waiting || !isInGame) && (
          <Box sx={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
            {waiting || (
              <Typography data-testid="replay-eyes-none" variant="caption" color="text.secondary" align="center" sx={{ px: 1 }}>
                {text("none")}
              </Typography>
            )}
          </Box>
        )}
      </Box>
    </Paper>
  );
};
