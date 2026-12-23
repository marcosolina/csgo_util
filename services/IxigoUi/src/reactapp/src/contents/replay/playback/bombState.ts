import { IReplayBombEvent } from "../../../services/dem-manager/replayInterfaces";
import { ReplayIndex } from "./replayIndex";

/**
 * A plant takes 3.125 s (200 ticks at 64 a second), a defuse 5 s with a kit and 10 s without. The bomb goes
 * off 41 s after the plant event: every explosion measured in our demos (five, 2024 to 2026) came 41.000 s
 * after its bomb_planted (the game's 40 s timer plus a second before it starts)
 */
export const PLANT_SECONDS = 3.125;
export const DEFUSE_KIT_SECONDS = 5;
export const DEFUSE_SECONDS = 10;
export const BOMB_TIMER_SECONDS = 41;
/** A dropped bomb is drawn moving from the dropper to where it landed during this first second */
export const DROP_FALL_SECONDS = 1;
/** A plant or defuse that stopped stays on screen, frozen, this long */
export const STOPPED_SHOWN_SECONDS = 1;
/** The C4's item definition index: a planter holds it until the plant ends */
const C4_ITEM = 49;
/** On a replay that does not say when a plant or defuse stopped: a planter who moves this far has stopped, a defuser this far */
const PLANT_MOVE_UNITS = 16;
const DEFUSE_MOVE_UNITS = 24;

interface IPoint {
  x: number;
  y: number;
  /** The height, when the demo says it: which floor of the map it is on */
  z: number | null;
}

/** A plant or a defuse under way, or stopped short */
export interface IProgress {
  player: number;
  /** 0 to 1 */
  progress: number;
  /** True when it stopped short (the game records no abort: it is derived) */
  stopped: boolean;
}

export interface IBombState {
  /** The player carrying it, as an index into players */
  carrier: number | null;
  /** Lying on the ground: where (moving from the dropper during its first second) */
  dropped: IPoint | null;
  planting: IProgress | null;
  /** Planted: where, and the seconds left until it goes off */
  planted: (IPoint & { site: string | null; secondsLeft: number }) | null;
  defusing: (IProgress & { kit: boolean }) | null;
  defused: boolean;
  /** Gone off: the seconds since */
  exploded: number | null;
}

/**
 * The bomb at a tick of the round: who carries it, where it lies, a plant or defuse under way (or stopped
 * short, where the replay says it stopped; on an older replay where a planter stops holding the C4 or
 * moves, or a defuser moves away, or either dies), the planted bomb and its timer, defused, exploded.
 * Built from the round's bomb events up to the tick, so nothing of another round.
 */
export function bombStateAt(index: ReplayIndex, tick: number): IBombState {
  const replay = index.replay;
  const tickRate = replay.demo.tickRate;
  const roundStart = index.roundStartAt(tick);
  const frame = Math.floor(index.playersFrameAt(tick));
  const state: IBombState = { carrier: replay.bombCarrier[frame] ?? null, dropped: null, planting: null, planted: null, defusing: null, defused: false, exploded: null };

  let drop: IReplayBombEvent | null = null;
  let plantStart: IReplayBombEvent | null = null;
  let defuseStart: IReplayBombEvent | null = null;
  let plant: IReplayBombEvent | null = null;
  for (const e of replay.bombEvents) {
    if (e.tick > tick) break;
    if (e.tick < roundStart) continue;
    if (e.kind === "pickup") drop = null;
    else if (e.kind === "drop") drop = e;
    else if (e.kind === "plant_start") plantStart = e;
    else if (e.kind === "plant") {
      plant = e;
      plantStart = null;
      drop = null;
    } else if (e.kind === "defuse_start") defuseStart = e;
    else if (e.kind === "defuse") {
      state.defused = true;
      defuseStart = null;
    } else if (e.kind === "explode") {
      state.exploded = (tick - e.tick) / tickRate;
      defuseStart = null;
    }
  }

  if (drop && drop.x !== null && drop.y !== null) {
    const fall = Math.min(1, (tick - drop.tick) / (DROP_FALL_SECONDS * tickRate));
    const fromX = drop.fromX ?? drop.x;
    const fromY = drop.fromY ?? drop.y;
    state.dropped = { x: fromX + (drop.x - fromX) * fall, y: fromY + (drop.y - fromY) * fall, z: drop.z };
    state.carrier = null;
  }
  if (plantStart && plantStart.player !== null) {
    const player = plantStart.player;
    const startAt = index.positionAt(player, plantStart.tick);
    const stoppedOn = (f: number) => replay.players[player]?.weapon[f] !== C4_ITEM || movedAway(index, player, startAt, f, PLANT_MOVE_UNITS);
    state.planting = progressOf(index, player, plantStart.tick, tick, PLANT_SECONDS * tickRate, plantStart.stopTick, stoppedOn);
  }
  if (plant && plant.x !== null && plant.y !== null) {
    const secondsLeft = Math.max(0, BOMB_TIMER_SECONDS - (tick - plant.tick) / tickRate);
    state.planted = { x: plant.x, y: plant.y, z: plant.z, site: plant.site ?? null, secondsLeft };
    state.carrier = null;
  }
  if (defuseStart && defuseStart.player !== null && !state.defused) {
    const player = defuseStart.player;
    const kit = defuseStart.kit === true;
    const startAt = index.positionAt(player, defuseStart.tick);
    const stoppedOn = (f: number) => movedAway(index, player, startAt, f, DEFUSE_MOVE_UNITS);
    const progress = progressOf(index, player, defuseStart.tick, tick, (kit ? DEFUSE_KIT_SECONDS : DEFUSE_SECONDS) * tickRate, defuseStart.stopTick, stoppedOn);
    state.defusing = progress ? { ...progress, kit } : null;
  }
  return state;
}

/** True on a frame where the player is dead, gone, or farther than `units` from where they started */
function movedAway(index: ReplayIndex, player: number, startAt: { x: number; y: number } | null, frame: number, units: number): boolean {
  const p = index.replay.players[player];
  const x = p?.x[frame];
  const y = p?.y[frame];
  return p?.alive[frame] !== 1 || x === null || y === null || x === undefined || y === undefined || !startAt || Math.hypot(x - startAt.x, y - startAt.y) > units;
}

/**
 * A plant or defuse started at `start`, lasting `lasts` ticks: its progress at `tick`, or where it stopped
 * (`known`, the replay's stopTick; on an older replay the first frame after the start where `stoppedOn`
 * holds), shown frozen for a moment, then gone.
 */
function progressOf(index: ReplayIndex, player: number, start: number, tick: number, lasts: number, known: number | undefined, stoppedOn: (frame: number) => boolean): IProgress | null {
  const tickRate = index.replay.demo.tickRate;
  let stopTick: number | null = null;
  if (typeof known === "number") {
    if (tick >= known) stopTick = Math.min(known, start + lasts);
  } else {
    const firstFrame = Math.ceil(index.frameAt(start + 1));
    const lastFrame = Math.floor(index.frameAt(Math.min(tick, start + lasts)));
    for (let f = firstFrame; f <= lastFrame; f++) {
      if (stoppedOn(f)) {
        stopTick = index.tickOfFrame(f);
        break;
      }
    }
  }
  // Neither ended nor stopped within its time: it stopped somewhere unseen, at the latest when the time ran out
  if (stopTick === null && tick >= start + lasts) stopTick = start + lasts;
  if (stopTick === null) return { player, progress: Math.min(1, (tick - start) / lasts), stopped: false };
  if (tick - stopTick > STOPPED_SHOWN_SECONDS * tickRate) return null;
  return { player, progress: Math.min(1, (stopTick - start) / lasts), stopped: true };
}
