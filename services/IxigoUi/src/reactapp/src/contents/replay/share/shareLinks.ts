import { ReplayIndex } from "../playback/replayIndex";
import { FLOOR_PARAM, ROUND_PARAM, TIME_PARAM, VIEW_3D, VIEW_PARAM } from "../playback/addressStart";
import { replayPath } from "../navigation";

/** A moment of a replay as its address gives it: the round, and seconds from the start of its timeline, to a hundredth */
export interface IShareMoment {
  round: number;
  seconds: number;
  /** The tick the moment's link opens at */
  tick: number;
}

/**
 * The moment to share, exactly the one shown (IX-103; 5 seconds before it until iteration 14): its round, and the
 * seconds from the round's start (freeze time included), to a hundredth, less than a tick away; before the first round (the warmup), round 1 from its start. A tick past the
 * end of the round's timeline (a demo that records on after its last round's official end) counts as the round's
 * last tick, so the link always lands inside the round, which is all the address accepts. Null for a replay with no
 * rounds.
 */
export const momentOf = (index: ReplayIndex, tick: number): IShareMoment | null => {
  if (index.rounds.length === 0) return null;
  const roundIndex = Math.max(index.roundIndexAt(tick), 0);
  const { start, end } = index.roundSpan(roundIndex);
  const tickRate = index.replay.demo.tickRate;
  const shown = Math.max(start, Math.min(tick, end - 1));
  const seconds = Math.round(((shown - start) / tickRate) * 100) / 100;
  return { round: index.rounds[roundIndex].number, seconds, tick: start + seconds * tickRate };
};

/** The replay's link, whole (with the site's origin), from round 1 */
export const replayLink = (origin: string, fileName: string): string => `${origin}${replayPath(fileName)}`;

/** What a moment is shared in: the 3D view (IX-102), or the flat map on one of its floors */
export interface ISharedView {
  floor: number;
  isThree: boolean;
}

/** The link to a moment of the replay: in the 3D view when it is shown, else on the floor shown when it is not the main one */
export const momentLink = (origin: string, fileName: string, moment: IShareMoment, { floor, isThree }: ISharedView): string => {
  const view = isThree ? `&${VIEW_PARAM}=${VIEW_3D}` : floor === 0 ? "" : `&${FLOOR_PARAM}=${floor}`;
  return `${origin}${replayPath(fileName, `?${ROUND_PARAM}=${moment.round}&${TIME_PARAM}=${moment.seconds}${view}`)}`;
};
