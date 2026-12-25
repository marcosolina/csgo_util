import { Box, Typography } from "@mui/material";
import { useSnackbar } from "notistack";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { INotificationType } from "../../lib/constants";
import { IReplay } from "../../services/dem-manager";
import { IRadar } from "../../services/radars";
import { fetchRealMap, useRealMapState } from "../../services/real-maps";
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
import { addressFloor, addressIsThree, addressStart, FLOOR_PARAM, IAddressWarning } from "./playback/addressStart";
import { playWhileShown } from "./playback/autoplay";
import { PlaybackClock } from "./playback/PlaybackClock";
import { ReplayIndex } from "./playback/replayIndex";
import { createTestHook, installTestHook, noteFor } from "./playback/testHook";
import { useWide } from "./useWide";
import { isInPieces } from "./view3d/ground";
import { EyesPicture } from "./view3d/real/EyesPicture";
import { RealFloors } from "./view3d/real/RealFloors";
import { plainGround } from "./view3d/real/plainGround";
import { RealNote } from "./view3d/real/RealNote";
import { hasWebGl2, IRealSource, RealNews, StageNews } from "./view3d/Stage";
import { IFloorsShown, IView3dInputs } from "./view3d/View3d";
import { ViewSwitch } from "./view3d/ViewSwitch";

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
  /** The mesh is still loading: there can still be a 3D view */
  navMeshLoading?: boolean;
  /** The map's name for its real walls, in the 3D view; null when there can be none */
  realMapName?: string | null;
  /** The address's query string: `?round=7&t=83` opens there (IX-048), `&floor=-1` on that floor (IX-103), `&view=3d` in 3D (IX-102) */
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

/** The real map's floors as it is first shown: one open, the chosen player's (Marco, 2026-12-25) */
const FIRST_FLOORS: IFloorsShown = { areApart: false, isFollowing: true, floor: 0 };

/** There is no 3D view here: the map has no heights, or the browser no WebGL2 */
const NO_THREE: IAddressWarning = { key: "noThree", values: {} };
/** There is one, but the browser needs its memory for now */
const NO_THREE_NOW: IAddressWarning = { key: "noThreeNow", values: {} };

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
const ReplayViewer: React.FC<IReplayViewerProps> = ({ replay, radar, radarKey, radarImage, floors, floorPictures, radarMismatch, radarLoading, navMesh, navMeshLoading = false, realMapName = null, search, sideways = false, back, scoreSlot = null }) => {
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

  // The map's real walls (IX-130), on a PC only: a phone gets what it had, and loads nothing of them (Marco, 2026-12-25).
  // Asked for as the replay opens, so that a map that is not there is made meanwhile; loaded when the 3D view is shown
  const [isForReal, setIsForReal] = useState(isWide);
  useEffect(() => {
    // A window made narrow later keeps what it has
    if (isWide) setIsForReal(true);
  }, [isWide]);
  const [hasThreeFailed, setHasThreeFailed] = useState(false);
  const hasGround = useMemo(() => navMesh !== null && !isInPieces(navMesh.areas) && hasWebGl2(), [navMesh]);
  // A map without a radar has a 3D view only with its real walls
  const isBare = hasGround && radar === null && !radarLoading;
  const realName = isForReal && hasGround && !hasThreeFailed && (radarImage !== null || isBare) ? realMapName : null;
  const realState = useRealMapState(realName);
  const isOnPlain = isBare && realState !== null && realState.status !== "none";

  // The 3D view needs the map's picture and the heights of its ground
  const three = useMemo<IView3dInputs | null>(() => {
    if (!navMesh || !hasGround) return null;
    if (isOnPlain) {
      const plain = plainGround(navMesh.areas);
      return { radar: plain.radar, floors: [], pictures: [plain.picture], mesh: navMesh };
    }
    if (!radar || !radarImage) return null;
    if (!floorPictures) return { radar, floors: [], pictures: [radarImage], mesh: navMesh };
    return { radar, floors, pictures: floorPictures.pixels.map((pixels) => new ImageData(pixels, floorPictures.width, floorPictures.height)), mesh: navMesh };
  }, [radar, radarImage, navMesh, hasGround, isOnPlain, floors, floorPictures]);
  // What the person chose, at first the address's; and whether the browser could not make it after all
  const [wantsThree, setWantsThree] = useState(() => addressIsThree(search));
  useEffect(() => {
    setWantsThree(addressIsThree(search));
    setHasThreeFailed(false);
  }, [index, search]);
  const hasThree = three !== null && !hasThreeFailed;
  const isThree = hasThree && wantsThree;
  // While the browser has its memory (a phone takes it from a page in the background) the page is the flat map's, its button too
  const [isThreeLate, setIsThreeLate] = useState(false);
  const onThreeNews = (news: StageNews) => {
    if (news === "failed") setHasThreeFailed(true);
    else setWantsThree(news === "back");
    setIsThreeLate(news === "late");
  };
  const chooseView = (wanted: boolean) => {
    setWantsThree(wanted);
    setIsThreeLate(false);
  };

  const realStamp = realState?.status === "ready" ? realState.stamp : null;
  const real = useMemo<IRealSource | null>(() => (realName && realStamp ? { load: (options) => fetchRealMap(realName, options) } : null), [realName, realStamp]);
  const [realNews, setRealNews] = useState<RealNews | null>(null);
  useEffect(() => setRealNews(null), [index, real]);
  const isReal = isThree && realNews?.status === "shown";
  const [realFloors, setRealFloors] = useState<IFloorsShown>(FIRST_FLOORS);
  useEffect(() => setRealFloors(new URLSearchParams(search).get(FLOOR_PARAM) === null ? FIRST_FLOORS : { ...FIRST_FLOORS, isFollowing: false, floor: wanted.floor }), [index, search, wanted.floor]);
  const [openFloor, setOpenFloor] = useState<number | null>(null);
  const showFloors = (floors: IFloorsShown) => {
    setRealFloors(floors);
    // The flat map shows the same floor when it comes back
    if (!floors.isFollowing) setChosen(floors.floor);
  };

  // The player the page looks at: the one whose card was clicked, until then nobody, in 3D too (Marco, 2026-12-25)
  const [player, setPlayer] = useState<number | null>(null);
  // What they see is in the corner until it is closed
  const [areEyesClosed, setAreEyesClosed] = useState(false);
  const [eyesCanvas, setEyesCanvas] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    setPlayer(null);
    setAreEyesClosed(false);
  }, [index]);
  const choosePlayer = (wanted: number) => {
    setPlayer(wanted);
    setAreEyesClosed(false);
  };
  const hasRealWalls = realNews?.status === "shown";
  const canComeReal = hasRealWalls || (realState !== null && realState.status !== "none" && realNews?.status !== "failed");
  const hasEyes = isWide && hasThree && player !== null && canComeReal && !areEyesClosed;

  useAddressWarning(start.warning);
  useAddressWarning(wanted.warning);
  useAddressWarning(wantsThree && !hasThree && !radarLoading && !navMeshLoading && !(realName && !realState) ? NO_THREE : null);
  useAddressWarning(isThreeLate ? NO_THREE_NOW : null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Not while typing in a text field (the timeline's range input does nothing with the space bar), nor inside a
      // dialog (Share's): there the space bar presses the dialog's buttons, and the replay stays at the moment shared
      const typing = event.target instanceof HTMLInputElement && event.target.type !== "range";
      const inDialog = event.target instanceof Element && event.target.closest(".MuiDialog-root") !== null;
      // The floor switch and the players' names keep the space bar too, for whoever chooses one with the keyboard
      const isKept = event.target instanceof Element && event.target.closest('[data-testid="replay-floors"], [data-keeps-space]') !== null;
      if (event.code === "Space" && !typing && !inDialog && !isKept) {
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

  // Not over the real map, which is no walked area
  const noteText = note && !isReal && (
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
          <ReplayCanvas index={index} clock={clock} radar={radar} radarImage={floor.image} floor={floor.shown} floorView={floor.view} navMesh={navMesh} three={hasThree ? three : null} isThree={isThree} onThreeNews={onThreeNews} real={real} onRealNews={setRealNews} floors={realFloors} onOpenFloor={setOpenFloor} chosen={player} eyesCanvas={hasEyes ? eyesCanvas : null}
            over={
              hasEyes &&
              player !== null && (
                <EyesPicture
                  index={index}
                  clock={clock}
                  player={player}
                  onCanvas={setEyesCanvas}
                  onClose={() => setAreEyesClosed(true)}
                  waiting={!hasRealWalls && <RealNote state={realState} news={realNews} />}
                />
              )
            }
          >
            {/* On a phone the map reaches the bottom right corner: on Train a player would be over the numbers a seventh of the
                time, and in the bottom left one hardly ever, on any map measured (IX-015) */}
            {!isThree && (
              <Box sx={{ position: "absolute", bottom: isWide && hasThree ? 52 : 0, ...(isWide ? { right: 0 } : { left: 0 }) }}>
                <FloorSwitch numbers={floor.numbers} shown={floor.shown} onChange={setChosen} small={!isWide} />
              </Box>
            )}
            {isReal && isWide && (
              <Box sx={{ position: "absolute", bottom: 52, right: 0 }}>
                <RealFloors numbers={floors.map((f) => f.number).reverse()} open={openFloor} floors={realFloors} onChange={showFloors} />
              </Box>
            )}
            {isThree && !hasEyes && (
              <Box sx={{ position: "absolute", bottom: 0, left: 0 }}>
                <RealNote state={realState} news={realNews} />
              </Box>
            )}
            {/* In the corner in both views, on every screen: it never moves (Marco, 2026-12-22) */}
            {hasThree && (
              <Box sx={{ position: "absolute", bottom: 0, right: 0 }}>
                <ViewSwitch isThree={isThree} onChange={chooseView} small={!isWide} />
              </Box>
            )}
          </ReplayCanvas>
          {layout === "upright" && <Box sx={{ position: "absolute", top: 0, right: 0, maxWidth: "100%", pointerEvents: "none" }}>{feed}</Box>}
          {sideways && (
            <Box sx={{ position: "absolute", top: 0, left: 0, maxWidth: "100%", display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5, pointerEvents: "none" }}>
              {score}
              {feed}
            </Box>
          )}
        </Box>
        {isWide && (
          <TeamPanels key="players" index={index} clock={clock} size="full" chosen={player} onChoose={realName && canComeReal ? choosePlayer : undefined}>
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
            isThree={isThree}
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
