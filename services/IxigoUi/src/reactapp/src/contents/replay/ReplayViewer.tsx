import { Stack, Typography } from "@mui/material";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { IReplay } from "../../services/dem-manager";
import { IRadar } from "../../services/radars";
import { INavMesh } from "./floor/navMesh";
import ReplayCanvas from "./canvas/ReplayCanvas";
import { LANG_BASE_PATH } from "./constants";
import PlaybackControls from "./PlaybackControls";
import { playWhileShown } from "./playback/autoplay";
import { PlaybackClock } from "./playback/PlaybackClock";
import { ReplayIndex } from "./playback/replayIndex";

interface IReplayViewerProps {
  replay: IReplay;
  radar: IRadar | null;
  radarImage: HTMLImageElement | null;
  /** The UI's radar of the map does not fit this game: say so rather than "no radar" */
  radarMismatch: boolean;
  /** The radar is still loading: say so rather than "no radar"; it takes the walked area's place when it comes */
  radarLoading: boolean;
  navMesh: INavMesh | null;
}

/** The map with the players and the playback controls under it; it plays as it shows and while its tab is shown, and the space bar plays and pauses */
const ReplayViewer: React.FC<IReplayViewerProps> = ({ replay, radar, radarImage, radarMismatch, radarLoading, navMesh }) => {
  const { t } = useTranslation();
  const index = useMemo(() => new ReplayIndex(replay), [replay]);
  const clock = useMemo(() => new PlaybackClock(index.firstTick, index.lastTick, replay.demo.tickRate), [index, replay.demo.tickRate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Not while typing in a text field; the timeline's range input does nothing with the space bar
      const typing = event.target instanceof HTMLInputElement && event.target.type !== "range";
      if (event.code === "Space" && !typing) {
        event.preventDefault();
        clock.toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    // The page shows the viewer once the map has loaded, or 10 seconds after the replay came: play from the start at once
    const stopWatching = playWhileShown(clock);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopWatching();
      clock.pause();
    };
  }, [clock]);

  return (
    <Stack spacing={1} alignItems="center" sx={{ width: "100%", flex: 1, minHeight: 0 }}>
      {!radar && (
        <Typography data-testid="replay-walked-area" variant="caption" color="text.secondary" align="center">
          {t(`${LANG_BASE_PATH}.${radarMismatch ? "radarMismatch" : radarLoading ? "radarLoading" : "walkedArea"}`, { map: replay.demo.map })}
        </Typography>
      )}
      <ReplayCanvas index={index} clock={clock} radar={radar} radarImage={radarImage} navMesh={navMesh} />
      <PlaybackControls index={index} clock={clock} />
    </Stack>
  );
};

export default ReplayViewer;
