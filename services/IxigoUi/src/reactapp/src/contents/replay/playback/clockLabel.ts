import { ReplayIndex } from "./replayIndex";

/** m:ss of a number of seconds (always positive) */
export const formatSeconds = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

/** What the round's clock shows at a tick: the time, and whether it is the freeze (buy) time */
export interface IClockLabel {
  freezeTime: boolean;
  time: string;
}

/**
 * Before the freeze time ends the buy time counts up from the round's start; after it, the time played
 * in the round. Before the first round, the time from the replay's start.
 */
export const clockLabelAt = (index: ReplayIndex, tick: number): IClockLabel => {
  const tickRate = index.replay.demo.tickRate;
  const roundIndex = index.roundIndexAt(tick);
  const round = roundIndex >= 0 ? index.rounds[roundIndex] : null;
  const start = roundIndex >= 0 ? index.roundSpan(roundIndex).start : index.firstTick;
  const freezeEnd = round?.freezeEndTick ?? start;
  if (round !== null && tick < freezeEnd) {
    return { freezeTime: true, time: formatSeconds((tick - start) / tickRate) };
  }
  return { freezeTime: false, time: formatSeconds((tick - freezeEnd) / tickRate) };
};
