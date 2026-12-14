import { Box } from "@mui/material";
import { useEffect, useMemo, useRef, useState } from "react";
import { IRadar } from "../../../services/radars";
import { PlaybackClock } from "../playback/PlaybackClock";
import { ReplayIndex } from "../playback/replayIndex";
import { drawRadar, drawWalkedArea } from "./drawMap";
import { drawDeaths, drawPlayers } from "./drawPlayers";
import { boundsProjection, ICanvasSize, IProjection, radarProjection, worldBounds } from "./projection";

interface IReplayCanvasProps {
  index: ReplayIndex;
  clock: PlaybackClock;
  /** The map's radar and its loaded picture; both null for the walked area */
  radar: IRadar | null;
  radarImage: HTMLImageElement | null;
}

/**
 * Two stacked canvases filling the space the page leaves them: the map, drawn again only when the size
 * or the radar changes, and the players, drawn again on the animation frames where the clock's time has
 * moved (nothing while paused). The map is fitted inside, as large as the space allows.
 */
const ReplayCanvas: React.FC<IReplayCanvasProps> = ({ index, clock, radar, radarImage }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const playersRef = useRef<HTMLCanvasElement>(null);
  const [canvas, setCanvas] = useState<ICanvasSize>({ width: 0, height: 0 });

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
  }, [canvas, projection, radar, radarImage, index]);

  useEffect(() => {
    const ctx = prepare(playersRef.current, canvas);
    if (!ctx || !projection) return;
    let frame = 0;
    let drawnTick = Number.NaN;
    const draw = () => {
      const tick = clock.getTick();
      if (tick !== drawnTick) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        drawDeaths(ctx, index.deathsAt(tick), projection, canvas);
        drawPlayers(ctx, index.samplesAt(tick), projection, canvas);
        drawnTick = tick;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [canvas, projection, clock, index]);

  return (
    <Box ref={containerRef} data-testid="replay-canvas" sx={{ position: "relative", width: "100%", flex: 1, minHeight: 0 }}>
      <canvas ref={mapRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
      <canvas ref={playersRef} data-testid="replay-players" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
    </Box>
  );
};

/** Sizes the canvas for the screen's pixel density and returns its context in CSS pixels */
function prepare(element: HTMLCanvasElement | null, canvas: ICanvasSize): CanvasRenderingContext2D | null {
  if (!element || canvas.width === 0 || canvas.height === 0) return null;
  const ratio = window.devicePixelRatio || 1;
  element.width = Math.round(canvas.width * ratio);
  element.height = Math.round(canvas.height * ratio);
  const ctx = element.getContext("2d");
  ctx?.setTransform(ratio, 0, 0, ratio, 0, 0);
  return ctx;
}

export default ReplayCanvas;
