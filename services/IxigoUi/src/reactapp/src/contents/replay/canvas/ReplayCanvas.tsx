import { Box } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { IRadar } from "../../../services/radars";
import { useGetWeapons } from "../../../services/weapons";
import { bombStateAt } from "../playback/bombState";
import { grenadeMomentAt } from "../playback/grenadeMoment";
import { momentAt } from "../playback/moment";
import { PlaybackClock } from "../playback/PlaybackClock";
import { ReplayIndex } from "../playback/replayIndex";
import { drawBombOnMap, drawBombOnPlayers } from "./drawBomb";
import { INavMesh } from "../floor/navMesh";
import { IFloorView } from "../floors/FloorView";
import { drawEffects, EffectPictures } from "./drawEffects";
import { drawHits, drawShotsAndKills } from "./drawEvents";
import { drawBurstsAndBlinded, drawGrenadeFlights } from "./drawGrenades";
import { drawDeaths } from "./drawDeath";
import { drawRadar, drawWalkedArea, RadarImage } from "./drawMap";
import { drawPlayers, labelInsets } from "./drawPlayers";
import { FloorShapes } from "./floorShapes";
import { boundsProjection, floorBounds, ICanvasSize, IProjection, radarProjection, radarView, worldBounds } from "./projection";
import { WeaponIcons } from "./weaponIcons";

/** The smokes' and fires' shapes are worked out in slices of this many milliseconds, this far apart */
const PREPARE_SLICE_MS = 4;
const PREPARE_PAUSE_MS = 50;

interface IReplayCanvasProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  /** The map's radar and its loaded picture; both null for the walked area */
  radar: IRadar | null;
  radarImage: RadarImage | null;
  /** The floor the picture shows, on a map with several: its number, for the automated tests, and what is on it */
  floor: number;
  floorView: IFloorView;
  /** The map's navigation mesh, which smokes and fires spread over; null draws them as discs */
  navMesh: INavMesh | null;
  /** What lies on the map under the players (the floor switch): no control may hide a player */
  children?: React.ReactNode;
}

/**
 * Two stacked canvases filling the space the page leaves them: the map, drawn again only when the size
 * or the radar changes, and the players with their shots, hits and kills, drawn again on the animation
 * frames where the clock's time, play state or speed has changed (nothing while paused). The map is
 * fitted inside, as large as the space allows: the area of play, not the radar's whole picture (IX-054).
 * The weapon icons come when their file has loaded; until then, or without it, the players are drawn
 * without them. `children` go between the two: the players are drawn over them, and clicks pass through to them.
 */
const ReplayCanvas: React.FC<IReplayCanvasProps> = ({ index, clock, radar, radarImage, floor: floorShown, floorView, navMesh, children }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const playersRef = useRef<HTMLCanvasElement>(null);
  const [canvas, setCanvas] = useState<ICanvasSize>({ width: 0, height: 0 });
  // The pixel ratio can change without a resize (a window dragged to a screen with another scaling)
  const [ratio, setRatio] = useState(() => window.devicePixelRatio || 1);
  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia(`(resolution: ${ratio}dppx)`);
    const onChange = () => setRatio(window.devicePixelRatio || 1);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [ratio]);
  const { data: weapons } = useGetWeapons();
  const icons = useMemo(() => (weapons ? new WeaponIcons(weapons) : null), [weapons]);
  // Each smoke's and fire's shape is worked out once, the first time it shows
  const shapes = useMemo(() => new FloorShapes(navMesh, index.replay.grenades), [navMesh, index]);
  // Their pictures are keyed by shape: those of a mesh or replay left behind are let go at the next frame
  const pictures = useMemo(() => new EffectPictures(), []);

  // The shapes and their looks (and the textures) are worked out ahead, a few milliseconds at a time, so
  // that a smoke's first draw does not cost a frame (on a slow phone a spread takes several milliseconds)
  useEffect(() => {
    const pending = index.replay.grenades.filter((g) => g.detonateTick !== null && (g.type === "smoke" || g.type === "molotov" || g.type === "incendiary"));
    let next = 0;
    let timer = 0;
    const work = () => {
      const until = performance.now() + PREPARE_SLICE_MS;
      while (next < pending.length && performance.now() < until) {
        const grenade = pending[next++];
        const shape = shapes.shapeOf(grenade);
        if (shape) pictures.prepare(shape, grenade);
      }
      if (next < pending.length) timer = window.setTimeout(work, PREPARE_PAUSE_MS);
    };
    timer = window.setTimeout(work, PREPARE_PAUSE_MS);
    return () => window.clearTimeout(timer);
  }, [shapes, index, pictures]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setCanvas({ width: Math.floor(width), height: Math.floor(height) });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const bounds = useMemo(() => worldBounds(index.replay.players), [index]);
  const floor = useMemo(() => (navMesh ? floorBounds(navMesh.areas) : null), [navMesh]);
  // A radar is fitted to the map's floor and the area of play, not to its whole picture (IX-054)
  const view = useMemo(() => (radar ? radarView(radar, bounds, index.replay.grenades, floor) : null), [radar, bounds, index, floor]);
  // Room for the names and icons of the players near the edges
  const insets = useMemo(() => labelInsets(canvas), [canvas]);

  const projection: IProjection | null = useMemo(() => {
    if (canvas.width === 0 || canvas.height === 0) return null;
    if (radar && radarImage) return radarProjection(radar, canvas, view, insets, bounds);
    return bounds ? boundsProjection(bounds, canvas, undefined, insets) : null;
  }, [canvas, radar, radarImage, bounds, view, insets]);

  useEffect(() => {
    const ctx = prepare(mapRef.current, canvas);
    if (!ctx || !projection) return;
    if (radar && radarImage) drawRadar(ctx, radarImage, radar, canvas, view, insets, bounds);
    else drawWalkedArea(ctx, index.replay, projection, canvas);
  }, [canvas, projection, radar, radarImage, index, ratio, view, insets, bounds]);

  useEffect(() => {
    const ctx = prepare(playersRef.current, canvas);
    if (!ctx || !projection) return;
    let frame = 0;
    let drawn = "";
    const draw = () => {
      const tick = clock.getTick();
      const playing = clock.isPlaying();
      const speed = clock.getSpeed();
      // How long the shots and kills last depends on the speed and on whether it plays
      const key = `${tick}|${playing}|${speed}`;
      try {
        if (key !== drawn) {
          drawn = key;
          const moment = momentAt(index, tick, speed, playing);
          const grenades = grenadeMomentAt(index, tick, speed, playing);
          const bomb = bombStateAt(index, tick);
          const samples = index.samplesAt(tick);
          const tickRate = index.replay.demo.tickRate;
          const marks = floorView.at(Math.floor(index.playersFrameAt(tick)));
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          // Under the players: scorch marks, fires and smokes, deaths, the bomb on the ground, grenades in the air, bullets and kills
          drawEffects(ctx, grenades, projection, tickRate, shapes, pictures, marks);
          drawDeaths(ctx, index.deathsAt(tick), projection, canvas, marks);
          drawBombOnMap(ctx, bomb, icons, projection, canvas, marks);
          drawGrenadeFlights(ctx, grenades, projection, canvas, marks);
          drawShotsAndKills(ctx, moment, projection, canvas, marks);
          drawPlayers(ctx, samples, projection, canvas, icons, moment.shooting, marks);
          // Over them: hits, bursts and the blinded, the bomb's carrier and progress
          drawHits(ctx, moment, projection, canvas, marks);
          drawBurstsAndBlinded(ctx, grenades, samples, projection, canvas, marks);
          drawBombOnPlayers(ctx, bomb, samples, icons, projection, canvas, marks);
        }
      } finally {
        // An error in one frame's drawing must not stop the replay: the next frame is always asked for
        frame = requestAnimationFrame(draw);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [canvas, projection, clock, index, icons, ratio, shapes, pictures, floorView]);

  return (
    <Box ref={containerRef} data-testid="replay-canvas" sx={{ position: "relative", width: "100%", flex: 1, minHeight: 0 }}>
      {/* For the automated tests, data-view: the part of the map the radar is fitted to, in game units (minX,maxX,minY,maxY); data-floor: the floor shown */}
      <canvas
        ref={mapRef}
        data-testid="replay-map"
        data-view={view ? [view.minX, view.maxX, view.minY, view.maxY].join(",") : undefined}
        data-floor={floorShown}
        style={{ position: "absolute", left: 0, top: 0 }}
      />
      {children}
      <canvas ref={playersRef} data-testid="replay-players" style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }} />
    </Box>
  );
};

/**
 * Sizes the canvas for the screen's pixel density and returns its context in CSS pixels. The element is
 * shown exactly as large as its pixels (backing size divided by the ratio), never stretched to the
 * container's fractional size: a stretch of even one device pixel resamples everything drawn (at
 * Windows scaling of 125% or 150%, on phones, at browser zoom).
 */
function prepare(element: HTMLCanvasElement | null, canvas: ICanvasSize): CanvasRenderingContext2D | null {
  if (!element || canvas.width === 0 || canvas.height === 0) return null;
  const ratio = window.devicePixelRatio || 1;
  element.width = Math.round(canvas.width * ratio);
  element.height = Math.round(canvas.height * ratio);
  element.style.width = `${element.width / ratio}px`;
  element.style.height = `${element.height / ratio}px`;
  const ctx = element.getContext("2d");
  ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
  return ctx;
}

export default ReplayCanvas;
