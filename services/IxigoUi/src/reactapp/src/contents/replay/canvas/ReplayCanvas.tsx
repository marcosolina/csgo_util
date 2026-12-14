import { Box } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { IRadar } from "../../../services/radars";
import { useGetWeapons } from "../../../services/weapons";
import { momentAt } from "../playback/moment";
import { PlaybackClock } from "../playback/PlaybackClock";
import { ReplayIndex } from "../playback/replayIndex";
import { drawHits, drawShotsAndKills } from "./drawEvents";
import { drawRadar, drawWalkedArea } from "./drawMap";
import { drawDeaths, drawPlayers } from "./drawPlayers";
import { boundsProjection, ICanvasSize, IProjection, radarProjection, worldBounds } from "./projection";
import { WeaponIcons } from "./weaponIcons";

interface IReplayCanvasProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  /** The map's radar and its loaded picture; both null for the walked area */
  radar: IRadar | null;
  radarImage: HTMLImageElement | null;
}

/**
 * Two stacked canvases filling the space the page leaves them: the map, drawn again only when the size
 * or the radar changes, and the players with their shots, hits and kills, drawn again on the animation
 * frames where the clock's time, play state or speed has changed (nothing while paused). The map is
 * fitted inside, as large as the space allows. The weapon icons come when their file has loaded; until
 * then, or without it, the players are drawn without them.
 */
const ReplayCanvas: React.FC<IReplayCanvasProps> = ({ index, clock, radar, radarImage }) => {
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

  const projection: IProjection | null = useMemo(() => {
    if (canvas.width === 0 || canvas.height === 0) return null;
    if (radar && radarImage) return radarProjection(radar, canvas);
    return bounds ? boundsProjection(bounds, canvas) : null;
  }, [canvas, radar, radarImage, bounds]);

  useEffect(() => {
    const ctx = prepare(mapRef.current, canvas);
    if (!ctx || !projection) return;
    if (radar && radarImage) drawRadar(ctx, radarImage, radar, canvas);
    else drawWalkedArea(ctx, index.replay, projection, canvas);
  }, [canvas, projection, radar, radarImage, index, ratio]);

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
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          drawDeaths(ctx, index.deathsAt(tick), projection, canvas);
          drawShotsAndKills(ctx, moment, projection, canvas);
          drawPlayers(ctx, index.samplesAt(tick), projection, canvas, icons, moment.shooting);
          drawHits(ctx, moment, projection, canvas);
        }
      } finally {
        // An error in one frame's drawing must not stop the replay: the next frame is always asked for
        frame = requestAnimationFrame(draw);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [canvas, projection, clock, index, icons, ratio]);

  return (
    <Box ref={containerRef} data-testid="replay-canvas" sx={{ position: "relative", width: "100%", flex: 1, minHeight: 0 }}>
      <canvas ref={mapRef} style={{ position: "absolute", left: 0, top: 0 }} />
      <canvas ref={playersRef} data-testid="replay-players" style={{ position: "absolute", left: 0, top: 0 }} />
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
