import { Stack, Typography } from "@mui/material";
import { useSnackbar } from "notistack";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { INotificationType } from "../../lib/constants";
import { IReplay } from "../../services/dem-manager";
import { IRadar } from "../../services/radars";
import { INavMesh } from "./floor/navMesh";
import ReplayCanvas from "./canvas/ReplayCanvas";
import { LANG_BASE_PATH, REPLAY_TOAST_ANCHOR } from "./constants";
import PlaybackControls from "./PlaybackControls";
import { addressStart } from "./playback/addressStart";
import { playWhileShown } from "./playback/autoplay";
import { PlaybackClock } from "./playback/PlaybackClock";
import { ReplayIndex } from "./playback/replayIndex";
import { createTestHook, installTestHook, noteFor } from "./playback/testHook";

interface IReplayViewerProps {
  replay: IReplay;
  radar: IRadar | null;
  /** The radar's key in radars.json, for the test hook; null with the walked area */
  radarKey: string | null;
  radarImage: HTMLImageElement | null;
  /** The UI's radar of the map does not fit this game: say so rather than "no radar" */
  radarMismatch: boolean;
  /** The radar is still loading: say so rather than "no radar"; it takes the walked area's place when it comes */
  radarLoading: boolean;
  navMesh: INavMesh | null;
  /** The address's query string: `?round=7&t=83` opens there (IX-048) */
  search: string;
}

/**
 * The map with the players and the playback controls under it; it plays as it shows and while its tab is shown, from
 * the round and time its address names, and the space bar plays and pauses
 */
const ReplayViewer: React.FC<IReplayViewerProps> = ({ replay, radar, radarKey, radarImage, radarMismatch, radarLoading, navMesh, search }) => {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();
  const index = useMemo(() => new ReplayIndex(replay), [replay]);
  const start = useMemo(() => addressStart(index, search), [index, search]);
  // Made at the address's tick, so the first frame, autoplay and the test hook all start there
  const clock = useMemo(() => {
    const made = new PlaybackClock(index.firstTick, index.lastTick, replay.demo.tickRate);
    made.seek(start.tick);
    return made;
  }, [index, replay.demo.tickRate, start.tick]);

  useEffect(() => {
    if (start.warning) {
      const { key, values } = start.warning;
      // React escapes the text: the values from the address are shown as typed, not as HTML entities
      enqueueSnackbar(t(`${LANG_BASE_PATH}.address.${key}`, { ...values, interpolation: { escapeValue: false } }), { variant: INotificationType.warning, anchorOrigin: REPLAY_TOAST_ANCHOR, preventDuplicate: true });
    }
  }, [start.warning, enqueueSnackbar, t]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Not while typing in a text field (the timeline's range input does nothing with the space bar), nor inside a
      // dialog (Share's): there the space bar presses the dialog's buttons, and the replay stays at the moment shared
      const typing = event.target instanceof HTMLInputElement && event.target.type !== "range";
      const inDialog = event.target instanceof Element && event.target.closest(".MuiDialog-root") !== null;
      if (event.code === "Space" && !typing && !inDialog) {
        event.preventDefault();
        clock.toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    // The page shows the viewer once the map has loaded, or 10 seconds after the replay came: play at once, from where the address says
    const stopWatching = playWhileShown(clock);
    return () => {
      window.removeEventListener("keydown", onKey);
      stopWatching();
      clock.pause();
    };
  }, [clock]);

  const note = noteFor(radar !== null, radarMismatch, radarLoading);
  // What an automated test reads instead of the page's insides (tools/automated-tests)
  useEffect(
    () => installTestHook(window, createTestHook({ file: replay.demo.file, index, clock, radar: radar ? radarKey : null, note })),
    [replay.demo.file, index, clock, radar, radarKey, note]
  );

  return (
    <Stack spacing={1} alignItems="center" sx={{ width: "100%", flex: 1, minHeight: 0 }}>
      {note && (
        <Typography data-testid="replay-walked-area" data-note={note} variant="caption" color="text.secondary" align="center">
          {t(`${LANG_BASE_PATH}.${note}`, { map: replay.demo.map })}
        </Typography>
      )}
      <ReplayCanvas index={index} clock={clock} radar={radar} radarImage={radarImage} navMesh={navMesh} />
      <PlaybackControls index={index} clock={clock} />
    </Stack>
  );
};

export default ReplayViewer;
