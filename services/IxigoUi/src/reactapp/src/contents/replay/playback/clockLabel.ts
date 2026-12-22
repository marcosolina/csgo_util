import { IReplayRound } from "../../../services/dem-manager/replayInterfaces";
import { BOMB_TIMER_SECONDS } from "./bombState";
import { ReplayIndex } from "./replayIndex";

/** How long a round may last when the replay does not say: our server's 1:55 */
const DEFAULT_ROUND_SECONDS = 115;
/** What the game shows once the bomb is planted: its timer starts a second after the plant (BOMB_TIMER_SECONDS) */
const BOMB_SHOWN_SECONDS = 40;

/** m:ss of a number of seconds (always positive) */
export const formatSeconds = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** A countdown shows a second until it has passed whole, as the game's: 0:01 until the time is up */
const formatCountdown = (seconds: number): string => formatSeconds(Math.ceil(seconds));

/** What the clock counts: the time before the first round, the freeze (buy) time, the round's, or the planted bomb's */
export type ClockPhase = "warmup" | "freeze" | "round" | "bomb";

export interface IClockLabel {
  phase: ClockPhase;
  time: string;
}

/** The round's limit in force at a tick: a hostage taken adds a minute to it */
const limitAt = (round: IReplayRound, tick: number): number =>
  round.timeLimits.reduce((seconds, limit) => (limit.tick <= tick ? limit.seconds : seconds), round.timeLimits[0]?.seconds ?? DEFAULT_ROUND_SECONDS);

/**
 * What the game's clock shows at a tick, counting down: the freeze time left, the round's time left, then the bomb's
 * from the plant. Once the round is decided it stands still, but a bomb still ticking counts on, as around it on the
 * map, until it goes off or is defused. Before the first round, the time since the replay's start.
 */
export const clockLabelAt = (index: ReplayIndex, tick: number): IClockLabel => {
  const tickRate = index.replay.demo.tickRate;
  const roundIndex = index.roundIndexAt(tick);
  if (roundIndex < 0) return { phase: "warmup", time: formatSeconds((tick - index.firstTick) / tickRate) };
  const round = index.rounds[roundIndex];
  const at = Math.min(tick, round.endTick);
  const playFrom = round.freezeEndTick ?? round.startTick;
  if (at < playFrom) return { phase: "freeze", time: formatCountdown((playFrom - at) / tickRate) };
  const bomb = index.replay.bombEvents.filter((e) => e.tick >= round.startTick && e.tick <= tick);
  const plant = bomb.find((e) => e.kind === "plant");
  if (plant) {
    const over = bomb.find((e) => e.kind === "defuse" || e.kind === "explode");
    const left = BOMB_TIMER_SECONDS - ((over?.tick ?? tick) - plant.tick) / tickRate;
    return { phase: "bomb", time: formatCountdown(Math.min(BOMB_SHOWN_SECONDS, left)) };
  }
  return { phase: "round", time: formatCountdown(limitAt(round, at) - (at - playFrom) / tickRate) };
};
