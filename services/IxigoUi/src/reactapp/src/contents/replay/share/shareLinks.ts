import { ReplayIndex } from "../playback/replayIndex";
import { ROUND_PARAM, TIME_PARAM } from "../playback/addressStart";
import { replayPath } from "../navigation";

/** How far before the moment a shared moment starts, so whoever opens it sees it coming (IX-048) */
export const LEAD_SECONDS = 5;

/** A moment of a replay as its address gives it: the round, and whole seconds from the start of its timeline */
export interface IShareMoment {
  round: number;
  seconds: number;
  /** The tick the moment's link opens at */
  tick: number;
}

/**
 * The moment to share for the tick shown: its round, and the seconds from the round's start (freeze time included)
 * less 5, not before the round's start; before the first round (the warmup), round 1 from its start. A tick past the
 * end of the round's timeline (a demo that records on after its last round's official end) counts as the round's
 * last tick, so the link always lands inside the round, which is all the address accepts. Null for a replay with no
 * rounds.
 */
export const momentOf = (index: ReplayIndex, tick: number): IShareMoment | null => {
  if (index.rounds.length === 0) return null;
  const roundIndex = Math.max(index.roundIndexAt(tick), 0);
  const { start, end } = index.roundSpan(roundIndex);
  const tickRate = index.replay.demo.tickRate;
  const shown = Math.min(tick, end - 1);
  const seconds = shown < start ? 0 : Math.max(0, Math.floor((shown - start) / tickRate) - LEAD_SECONDS);
  return { round: index.rounds[roundIndex].number, seconds, tick: start + seconds * tickRate };
};

/** The replay's link, whole (with the site's origin), from round 1 */
export const replayLink = (origin: string, fileName: string): string => `${origin}${replayPath(fileName)}`;

/** The link to a moment of the replay */
export const momentLink = (origin: string, fileName: string, moment: IShareMoment): string =>
  `${origin}${replayPath(fileName, `?${ROUND_PARAM}=${moment.round}&${TIME_PARAM}=${moment.seconds}`)}`;
