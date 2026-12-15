import { ReplayPlayer, TEAM_CT, TEAM_T, Track } from "./format";

/**
 * The player properties read at the frame ticks, as demoparser2 names them. team_rounds_total is read
 * for the scores (at the round_end ticks), item_def_idx is the weapon in hand, inventory_as_ids finds
 * the bomb's carrier, is_defusing a defuse that stops short.
 */
export const FRAME_PROPS = [
  "user_id",
  "X",
  "Y",
  "Z",
  "yaw",
  "pitch",
  "health",
  "is_alive",
  "team_num",
  "item_def_idx",
  "team_rounds_total",
  "inventory_as_ids",
  "is_defusing",
];

type Column<T> = Array<T | null>;

/**
 * parseTicks with structOfArrays: one array per property, all the same length, row i across them
 * (demoparser2 adds tick, name and steamid). toColumns makes sure every array is there.
 */
export interface FrameColumns {
  tick: number[];
  name: Column<string>;
  steamid: Column<string>;
  user_id: Column<number>;
  X: Column<number>;
  Y: Column<number>;
  Z: Column<number>;
  yaw: Column<number>;
  pitch: Column<number>;
  health: Column<number>;
  is_alive: Column<boolean>;
  team_num: Column<number>;
  item_def_idx: Column<number>;
  team_rounds_total: Column<number>;
  inventory_as_ids: Column<number[]>;
  is_defusing: Column<boolean>;
}

/** One row of the columns, the shape tests write by hand. Missing properties count as null. */
export type FrameRow = { tick: number } & Partial<{ [K in Exclude<keyof FrameColumns, "tick">]: FrameColumns[K][number] }>;

const COLUMN_NAMES = ["name", "steamid", ...FRAME_PROPS] as Array<Exclude<keyof FrameColumns, "tick">>;

/** The columns of parseTicks(..., structOfArrays = true), with every property present (null when the demo has none). */
export function toColumns(raw: unknown): FrameColumns {
  const source = (raw ?? {}) as Record<string, unknown[] | undefined>;
  const tick = (source.tick ?? []) as number[];
  const columns = { tick } as FrameColumns;
  for (const name of COLUMN_NAMES) {
    const values = source[name];
    (columns[name] as unknown[]) = Array.isArray(values) && values.length === tick.length ? values.map((v) => v ?? null) : new Array(tick.length).fill(null);
  }
  return columns;
}

export function columnsFromRows(rows: FrameRow[]): FrameColumns {
  const columns = { tick: rows.map((row) => row.tick) } as FrameColumns;
  for (const name of COLUMN_NAMES) (columns[name] as unknown[]) = rows.map((row) => row[name] ?? null);
  return columns;
}

export function concatColumns(a: FrameColumns, b: FrameColumns): FrameColumns {
  const columns = { tick: a.tick.concat(b.tick) } as FrameColumns;
  for (const name of COLUMN_NAMES) (columns[name] as unknown[]) = (a[name] as unknown[]).concat(b[name]);
  return columns;
}

/** The frame ticks the rows do not hold at all: the demo lacks them (0.1% since 2024, a fifth in October 2023). */
export function missingFrameTicks(columns: FrameColumns, firstTick: number, sampleEvery: number, frameCount: number): number[] {
  const present = new Set(columns.tick);
  const missing: number[] = [];
  for (let frame = 0; frame < frameCount; frame++) {
    const tick = firstTick + frame * sampleEvery;
    if (!present.has(tick)) missing.push(tick);
  }
  return missing;
}

/** A player's death, by user id: a held frame after it shows the player dead. */
export interface PlayerDeath {
  userId: number;
  tick: number;
}

/**
 * Turns the rows into one player per user id, each value an array with one entry per frame. A frame
 * takes the newest row of its window (its tick and the ticks before it, back to the previous frame).
 * A row without a position is a player not in the game (disconnected): the frame stays null. A frame
 * whose tick the demo lacks, with no other row in its window, holds the player's previous frame, dead
 * if the player died since (`deaths`); frames past the demo's last row are not held (the demo has
 * ended). Players who never were on CT or T (spectators, the SourceTV bot) are left out.
 */
export function buildPlayers(
  columns: FrameColumns,
  firstTick: number,
  sampleEvery: number,
  frameCount: number,
  deaths: PlayerDeath[] = []
): ReplayPlayer[] {
  const byId = new Map<number, ReplayPlayer>();
  const sourceTicks = new Map<number, Float64Array>();
  const nameTicks = new Map<number, number>();
  const played = new Set<number>();
  const present = new Set(columns.tick);

  for (let i = 0; i < columns.tick.length; i++) {
    const tick = columns.tick[i];
    const id = columns.user_id[i];
    const x = columns.X[i];
    const y = columns.Y[i];
    if (id === null || x === null || y === null) continue;
    // Ticks just before a frame's tick belong to that frame
    const frame = Math.ceil((tick - firstTick) / sampleEvery);
    if (frame < 0 || frame >= frameCount) continue;

    let player = byId.get(id);
    let ticks = sourceTicks.get(id);
    if (!player || !ticks) {
      player = newPlayer(id, columns.name[i] ?? "", columns.steamid[i], frameCount);
      ticks = new Float64Array(frameCount).fill(-Infinity);
      byId.set(id, player);
      sourceTicks.set(id, ticks);
    }
    if (tick < ticks[frame]) continue;
    ticks[frame] = tick;
    // A renamed player keeps the latest name (the rows of filled frames come after newer ones)
    if (tick >= (nameTicks.get(id) ?? -Infinity)) {
      player.name = columns.name[i] ?? player.name;
      nameTicks.set(id, tick);
    }
    const alive = columns.is_alive[i];
    const team = columns.team_num[i];
    player.x[frame] = whole(x);
    player.y[frame] = whole(y);
    player.z[frame] = whole(columns.Z[i]);
    player.yaw[frame] = whole(columns.yaw[i]);
    player.pitch[frame] = whole(columns.pitch[i]);
    player.health[frame] = columns.health[i];
    player.alive[frame] = alive === null ? null : alive ? 1 : 0;
    player.team[frame] = team;
    player.weapon[frame] = alive ? columns.item_def_idx[i] : null;
    if (team === TEAM_T || team === TEAM_CT) played.add(id);
  }

  const lastRowTick = columns.tick.reduce((max, tick) => Math.max(max, tick), -Infinity);
  for (const player of byId.values()) {
    const ticks = sourceTicks.get(player.id) as Float64Array;
    const diedAt = deaths.filter((d) => d.userId === player.id).map((d) => d.tick);
    for (let frame = 1; frame < frameCount; frame++) {
      const frameTick = firstTick + frame * sampleEvery;
      if (frameTick > lastRowTick) break;
      const lacked = !present.has(frameTick);
      if (!lacked || ticks[frame] !== -Infinity || player.x[frame - 1] === null) continue;
      holdPrevious(player, frame);
      if (diedAt.some((tick) => tick > frameTick - sampleEvery && tick <= frameTick)) markDead(player, frame);
    }
  }

  return [...byId.values()].filter((p) => played.has(p.id)).sort((a, b) => a.id - b.id);
}

/** Index of each user id in the replay's players: how events refer to a player. */
export function playerIndex(players: ReplayPlayer[]): Map<number, number> {
  return new Map(players.map((player, index) => [player.id, index]));
}

const TRACKS = ["x", "y", "z", "yaw", "pitch", "health", "alive", "team", "weapon"] as const;

function holdPrevious(player: ReplayPlayer, frame: number): void {
  for (const track of TRACKS) player[track][frame] = player[track][frame - 1];
}

function markDead(player: ReplayPlayer, frame: number): void {
  player.alive[frame] = 0;
  player.health[frame] = 0;
  player.weapon[frame] = null;
}

function newPlayer(id: number, name: string, steamid: string | null, frameCount: number): ReplayPlayer {
  const track = (): Track => new Array<number | null>(frameCount).fill(null);
  const steamId = steamid ?? "0";
  return {
    id,
    name,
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
    weapon: track(),
  };
}

function whole(value: number | null | undefined): number | null {
  return value === null || value === undefined || Number.isNaN(value) ? null : Math.round(value);
}
