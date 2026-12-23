import { Box, Typography } from "@mui/material";
import { useSnackbar } from "notistack";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { INotificationType } from "../../lib/constants";
import { IReplay } from "../../services/dem-manager";
import { IRadar } from "../../services/radars";
import { INavMesh } from "./floor/navMesh";
import ReplayCanvas from "./canvas/ReplayCanvas";
import { FloorSwitch } from "./floors/FloorSwitch";
import { IFloorPictures } from "./floors/floorPicture";
import { IMapFloor } from "./floors/mapFloors";
import { useFloors } from "./floors/useFloors";
import { LANG_BASE_PATH, REPLAY_TOAST_ANCHOR } from "./constants";
import { KillFeed } from "./panels/KillFeed";
import { Scoreboard } from "./panels/Scoreboard";
import { TeamPanels } from "./panels/TeamPanels";
import PlaybackControls, { IBackAction } from "./PlaybackControls";
import { addressFloor, addressStart, IAddressWarning } from "./playback/addressStart";
import { playWhileShown } from "./playback/autoplay";
import { PlaybackClock } from "./playback/PlaybackClock";
import { ReplayIndex } from "./playback/replayIndex";
import { createTestHook, installTestHook, noteFor } from "./playback/testHook";
import { useWide } from "./useWide";

interface IReplayViewerProps {
  replay: IReplay;
  radar: IRadar | null;
  /** The radar's key in radars.json, for the test hook; null with the walked area */
  radarKey: string | null;
  radarImage: HTMLImageElement | null;
  /** The map's floors, from the lowest up, and their pictures; null with one missing, or with one floor */
  floors: IMapFloor[];
  floorPictures: IFloorPictures | null;
  /** The UI's radar of the map does not fit this game: say so rather than "no radar" */
  radarMismatch: boolean;
  /** The radar is still loading: say so rather than "no radar"; it takes the walked area's place when it comes */
  radarLoading: boolean;
  navMesh: INavMesh | null;
  /** The address's query string: `?round=7&t=83` opens there (IX-048), `&floor=-1` on that floor (IX-103) */
  search: string;
  /** A phone held sideways (IX-062): the controls in a column beside the map, with the way back and the title */
  sideways?: boolean;
  /** The page's way back, shown in the column when the header is left out */
  back?: IBackAction;
  /** The place of the score and the clock in the page's header; null without one (a phone held sideways) */
  scoreSlot?: HTMLElement | null;
}

/** The kill feed's lines at the most: on a phone they lie over the map */
const FEED_LINES = 5;
const FEED_LINES_PHONE = 3;
/** The room the feed takes above the panels on a PC: five lines of it, fewer in a low window, whose cards need it more */
const FEED_HEIGHT = "min(128px, 15vh)";

/** Where everything goes: a PC, an upright phone or a tablet, a phone held sideways (the note is in its column) */
const LAYOUTS = {
  wide: {
    // As narrow as a card can be: a wide map (Nuke) loses its size to them
    gridTemplateColumns: "212px minmax(0, 1fr) 212px",
    gridTemplateRows: "minmax(0, 1fr) auto",
    gridTemplateAreas: '"t map ct" "controls controls controls"',
  },
  upright: {
    gridTemplateColumns: "minmax(0, 1fr)",
    gridTemplateRows: "minmax(0, 1fr) auto auto",
    gridTemplateAreas: '"map" "players" "controls"',
  },
  sideways: {
    gridTemplateColumns: "minmax(0, 1fr) auto",
    gridTemplateRows: "minmax(0, 1fr)",
    gridTemplateAreas: '"map controls"',
  },
};
/** The note's line above them, only when there is a note: an empty one would still cost the map its gap */
const NOTE_ROWS = { wide: '"note note note"', upright: '"note"' };

/** Says once what the address asked for and the replay or its map does not have */
const useAddressWarning = (warning: IAddressWarning | null) => {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();
  useEffect(() => {
    if (!warning) return;
    // React escapes the text: the values from the address are shown as typed, not as HTML entities
    const text = t(`${LANG_BASE_PATH}.address.${warning.key}`, { ...warning.values, interpolation: { escapeValue: false } });
    enqueueSnackbar(text, { variant: INotificationType.warning, anchorOrigin: REPLAY_TOAST_ANCHOR, preventDuplicate: true });
  }, [warning, enqueueSnackbar, t]);
};

/**
 * The map with the players and the playback controls under it, or beside it on a phone held sideways, and the players'
 * panels with the score, the clock and the kill feed; it plays as it shows and while its tab is shown, from the round and
 * time its address names, and the space bar plays and pauses
 */
const ReplayViewer: React.FC<IReplayViewerProps> = ({ replay, radar, radarKey, radarImage, floors, floorPictures, radarMismatch, radarLoading, navMesh, search, sideways = false, back, scoreSlot = null }) => {
  const { t } = useTranslation();
  const isWide = useWide() && !sideways;
  const layout = sideways ? "sideways" : isWide ? "wide" : "upright";
  const index = useMemo(() => new ReplayIndex(replay), [replay]);
  const start = useMemo(() => addressStart(index, search), [index, search]);
  // Made at the address's tick, so the first frame, autoplay and the test hook all start there
  const clock = useMemo(() => {
    const made = new PlaybackClock(index.firstTick, index.lastTick, replay.demo.tickRate);
    made.seek(start.tick);
    return made;
  }, [index, replay.demo.tickRate, start.tick]);

  // The floors there are to choose from: none on a map with one, and not known (null) while the map or its pictures can still come
  const wanted = useMemo(() => {
    const isKnown = floors.length > 0 ? floorPictures !== null : !radarLoading;
    return addressFloor(search, isKnown ? floors.map((f) => f.number) : null);
  }, [search, floors, floorPictures, radarLoading]);
  // The floor the person chose; until they do, the address's, whose pictures can come after the page
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => setChosen(null), [index, search]);
  const floor = useFloors({ replay, radar, radarImage, floors, floorPictures, navMesh, floor: chosen ?? wanted.floor });

  useAddressWarning(start.warning);
  useAddressWarning(wanted.warning);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Not while typing in a text field (the timeline's range input does nothing with the space bar), nor inside a
      // dialog (Share's): there the space bar presses the dialog's buttons, and the replay stays at the moment shared
      const typing = event.target instanceof HTMLInputElement && event.target.type !== "range";
      const inDialog = event.target instanceof Element && event.target.closest(".MuiDialog-root") !== null;
      // The floor switch keeps the space bar too, for whoever chooses a floor with the keyboard
      const onFloors = event.target instanceof Element && event.target.closest('[data-testid="replay-floors"]') !== null;
      if (event.code === "Space" && !typing && !inDialog && !onFloors) {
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

  const noteText = note && (
    <Typography data-testid="replay-walked-area" data-note={note} variant="caption" color="text.secondary" align="center">
      {t(`${LANG_BASE_PATH}.${note}`, { map: replay.demo.map })}
    </Typography>
  );

  const score = <Scoreboard index={index} clock={clock} size={isWide ? "large" : "small"} />;
  const feed = (
    <KillFeed index={index} clock={clock} most={isWide ? FEED_LINES : FEED_LINES_PHONE} size={isWide ? "large" : "small"} align={sideways ? "left" : "right"} />
  );
  const inTwoColumns = (terrorists: React.ReactNode, counterTerrorists: React.ReactNode) => (
    <Box sx={{ gridArea: "players", display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "4px", alignItems: "start" }}>
      {terrorists}
      {counterTerrorists}
    </Box>
  );

  const areas = LAYOUTS[layout];
  const withNote = noteText && layout !== "sideways" ? { gridTemplateRows: `auto ${areas.gridTemplateRows}`, gridTemplateAreas: `${NOTE_ROWS[layout]} ${areas.gridTemplateAreas}` } : null;

  // The map's box and the canvas in it keep their place (and key) in every arrangement, so turning the phone keeps the
  // canvas and its pictures: it is only fitted again to its new box
  return (
    <>
      {!sideways && scoreSlot && createPortal(score, scoreSlot)}
      <Box data-testid="replay-viewer" data-layout={layout} sx={{ display: "grid", gap: 1, width: "100%", flex: 1, minHeight: 0, ...areas, ...withNote }}>
        {!sideways && noteText && <Box key="note" sx={{ gridArea: "note", textAlign: "center" }}>{noteText}</Box>}
        <Box key="map" sx={{ gridArea: "map", position: "relative", display: "flex", minWidth: 0, minHeight: 0 }}>
          <ReplayCanvas index={index} clock={clock} radar={radar} radarImage={floor.image} floor={floor.shown} floorView={floor.view} navMesh={navMesh}>
            {/* On a phone the map reaches the bottom right corner: on Train a player would be over the numbers a seventh of the
                time, and in the bottom left one hardly ever, on any map measured (IX-015) */}
            <Box sx={{ position: "absolute", bottom: 0, ...(isWide ? { right: 0 } : { left: 0 }) }}>
              <FloorSwitch numbers={floor.numbers} shown={floor.shown} onChange={setChosen} small={!isWide} />
            </Box>
          </ReplayCanvas>
          {layout === "upright" && <Box sx={{ position: "absolute", top: 0, right: 0, maxWidth: "100%" }}>{feed}</Box>}
          {sideways && (
            <Box sx={{ position: "absolute", top: 0, left: 0, maxWidth: "100%", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5, pointerEvents: "none" }}>
              {score}
              {feed}
            </Box>
          )}
        </Box>
        {isWide && (
          <TeamPanels key="players" index={index} clock={clock} size="full">
            {(terrorists, counterTerrorists) => (
              <>
                <Box sx={{ gridArea: "t", display: "flex", flexDirection: "column", minHeight: 0, pt: FEED_HEIGHT }}>{terrorists}</Box>
                <Box sx={{ gridArea: "ct", display: "flex", flexDirection: "column", minHeight: 0 }}>
                  {/* The lines keep to the window's edge, and a long one reaches over the map's empty corner */}
                  <Box sx={{ height: FEED_HEIGHT, flexShrink: 0, position: "relative", zIndex: 1, display: "flex", justifyContent: "flex-end" }}>{feed}</Box>
                  {counterTerrorists}
                </Box>
              </>
            )}
          </TeamPanels>
        )}
        {layout === "upright" && (
          <TeamPanels key="players" index={index} clock={clock} size="small">
            {inTwoColumns}
          </TeamPanels>
        )}
        <Box key="controls" sx={{ gridArea: "controls", minWidth: 0, minHeight: 0, display: "flex", justifyContent: "center" }}>
          <PlaybackControls
            index={index}
            clock={clock}
            floor={floor.shown}
            layout={sideways ? "column" : "rows"}
            back={back}
            title={replay.demo.map}
            fullTitle={`${replay.demo.map} · ${replay.demo.file}`}
            note={sideways ? noteText : null}
            players={
              sideways ? (
                <TeamPanels index={index} clock={clock} size="narrow">
                  {inTwoColumns}
                </TeamPanels>
              ) : null
            }
          />
        </Box>
      </Box>
    </>
  );
};

export default ReplayViewer;
