import { ReplayPlayer, TEAM_CT, TEAM_T, Track } from "./format";

/** The player properties read every frame, as demoparser2 names them. */
export const FRAME_PROPS = ["user_id", "X", "Y", "Z", "yaw", "pitch", "health", "is_alive", "team_num"];

/** One row of parseTicks for FRAME_PROPS (demoparser2 adds tick, name and steamid). */
export interface FrameRow {
  tick: number;
  name: string;
  steamid: string | null;
  user_id: number | null;
  X: number | null;
  Y: number | null;
  Z: number | null;
  yaw: number | null;
  pitch: number | null;
  health: number | null;
  is_alive: boolean | null;
  team_num: number | null;
}

/**
 * Turns the rows into one player per user id, each value an array with one entry per frame. A frame
 * takes the newest row of its window (its tick and the ticks before it, back to the previous frame).
 * A row without a position is a player not in the game (disconnected): the frame stays null. Players
 * who never were on CT or T (spectators, the SourceTV bot) are left out.
 */
export function buildPlayers(rows: FrameRow[], firstTick: number, sampleEvery: number, frameCount: number): ReplayPlayer[] {
  const byId = new Map<number, ReplayPlayer>();
  const sourceTicks = new Map<number, Float64Array>();
  const nameTicks = new Map<number, number>();
  const played = new Set<number>();

  for (const row of rows) {
    if (row.user_id === null || row.user_id === undefined) continue;
    if (row.X === null || row.X === undefined || row.Y === null || row.Y === undefined) continue;
    // Ticks just before a frame's tick belong to that frame
    const frame = Math.ceil((row.tick - firstTick) / sampleEvery);
    if (frame < 0 || frame >= frameCount) continue;

    let player = byId.get(row.user_id);
    let ticks = sourceTicks.get(row.user_id);
    if (!player || !ticks) {
      player = newPlayer(row, frameCount);
      ticks = new Float64Array(frameCount).fill(-Infinity);
      byId.set(row.user_id, player);
      sourceTicks.set(row.user_id, ticks);
    }
    if (row.tick < ticks[frame]) continue;
    ticks[frame] = row.tick;
    // A renamed player keeps the latest name (the rows of filled frames come after newer ones)
    if (row.tick >= (nameTicks.get(row.user_id) ?? -Infinity)) {
      player.name = row.name;
      nameTicks.set(row.user_id, row.tick);
    }
    player.x[frame] = whole(row.X);
    player.y[frame] = whole(row.Y);
    player.z[frame] = whole(row.Z);
    player.yaw[frame] = whole(row.yaw);
    player.pitch[frame] = whole(row.pitch);
    player.health[frame] = row.health ?? null;
    player.alive[frame] = row.is_alive === null || row.is_alive === undefined ? null : row.is_alive ? 1 : 0;
    player.team[frame] = row.team_num ?? null;
    if (row.team_num === TEAM_T || row.team_num === TEAM_CT) played.add(row.user_id);
  }

  return [...byId.values()].filter((p) => played.has(p.id)).sort((a, b) => a.id - b.id);
}

function newPlayer(row: FrameRow, frameCount: number): ReplayPlayer {
  const track = (): Track => new Array<number | null>(frameCount).fill(null);
  const steamId = row.steamid ?? "0";
  return {
    id: row.user_id as number,
    name: row.name,
    steamId,
    isBot: steamId === "0",
    x: track(),
    y: track(),
    z: track(),
    yaw: track(),
    pitch: track(),
    health: track(),
    alive: track(),
    team: track(),
  };
}

function whole(value: number | null | undefined): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : Math.round(value);
}
