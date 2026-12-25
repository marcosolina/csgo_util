import { ReplayPlayer } from "./format";
import { Timeline } from "./timeline";

/**
 * Ticks between two looks: 32 a second. At the frames' 8 a second the aim between two of them is up to 35 degrees off
 * in a flick, at 32 the worst hundredth is one degree off (IX-018).
 */
export const AIM_EVERY = 2;
export const AIM_PROPS = ["user_id", "yaw", "pitch"];

/** Of parseTicks(..., structOfArrays = true) with AIM_PROPS. */
export interface AimColumns {
  tick?: number[];
  user_id?: Array<number | null>;
  yaw?: Array<number | null>;
  pitch?: Array<number | null>;
}

const aimCount = (timeline: Timeline): number => Math.floor((timeline.lastFrameTick - timeline.firstTick) / AIM_EVERY) + 1;

export function aimTicks(timeline: Timeline): number[] {
  return Array.from({ length: aimCount(timeline) }, (_, i) => timeline.firstTick + i * AIM_EVERY);
}

/** Gives each player their aim, in tenths of a degree, as differences: a player looks about the same from one to the next. */
export function addAims(players: ReplayPlayer[], columns: AimColumns, timeline: Timeline): void {
  const { tick = [], user_id: ids = [], yaw = [], pitch = [] } = columns;
  const count = aimCount(timeline);
  const seen = new Map(players.map((player) => [player.id, { yaw: new Array<number | null>(count).fill(null), pitch: new Array<number | null>(count).fill(null) }]));
  for (let i = 0; i < tick.length; i++) {
    const id = ids[i];
    const aim = id === null || id === undefined ? undefined : seen.get(id);
    const at = (tick[i] - timeline.firstTick) / AIM_EVERY;
    if (!aim || !Number.isInteger(at) || at < 0 || at >= count) continue;
    aim.yaw[at] = tenths(yaw[i]);
    aim.pitch[at] = tenths(pitch[i]);
  }
  for (const player of players) {
    const aim = seen.get(player.id);
    if (!aim) continue;
    player.aimYaw = differences(aim.yaw, 3600);
    player.aimPitch = differences(aim.pitch, null);
  }
}

const tenths = (degrees: number | null | undefined): number | null => (degrees === null || degrees === undefined || Number.isNaN(degrees) ? null : Math.round(degrees * 10));

/** `turn`: a whole turn, for what goes round; the difference is then the short way */
function differences(values: Array<number | null>, turn: number | null): number[] {
  let before = 0;
  return values.map((value) => {
    if (value === null) return 0;
    let by = value - before;
    if (turn !== null) by -= Math.round(by / turn) * turn;
    before += by;
    return by === 0 ? 0 : by;
  });
}
