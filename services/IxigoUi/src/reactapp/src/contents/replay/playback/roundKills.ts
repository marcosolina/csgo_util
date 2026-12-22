import { IReplayKill } from "../../../services/dem-manager/replayInterfaces";
import { visibleTicks } from "./moment";
import { ReplayIndex } from "./replayIndex";

/** The kill feed's name for a death with no killer: a fall, a suicide, the server killing everybody at a match's end */
export const WORLD = "world";
/** A line stays in the feed this long: 8 seconds of the game, at least a second and a half to read it at high speed */
export const FEED_SECONDS = 8;
export const FEED_REAL_MS = 1500;

/**
 * The deaths of a round to show, in order: without those the server causes once the round is decided. At the very tick
 * it is decided one can be a fall that decided it; several at once are the server's (the players sent off).
 */
export const roundKills = (index: ReplayIndex, roundIndex: number): IReplayKill[] => {
  const round = index.rounds[roundIndex];
  if (!round) return [];
  const { start, end } = index.roundSpan(roundIndex);
  const kills = index.killsBetween(start, end);
  const isWorldAt = (kill: IReplayKill, tick: number) => kill.weapon === WORLD && kill.tick === tick;
  const sentOff = kills.filter((kill) => isWorldAt(kill, round.endTick)).length > 1;
  return kills.filter((kill) => !(kill.weapon === WORLD && (kill.tick > round.endTick || (sentOff && kill.tick === round.endTick))));
};

/** The kill feed at a tick, oldest first: the round's last kills, `most` at the most */
export const killFeedAt = (index: ReplayIndex, tick: number, speed: number, playing: boolean, most: number): IReplayKill[] => {
  const tickRate = index.replay.demo.tickRate;
  const shown = visibleTicks(FEED_SECONDS * tickRate, FEED_REAL_MS, speed, tickRate, playing);
  return roundKills(index, index.roundIndexAt(tick))
    .filter((kill) => kill.tick <= tick && tick - kill.tick < shown)
    .slice(-most);
};
