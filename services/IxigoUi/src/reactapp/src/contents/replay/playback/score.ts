import { ReplayIndex } from "./replayIndex";

export interface IScore {
  ct: number;
  t: number;
}

type ScoreField = "scoreCT" | "scoreT";

/**
 * The score of each side at a tick: the one after a round from the tick it is decided, the one before it until then.
 * The score before a round is the one after it less the round's point, so it follows the sides across the half, when
 * the teams change places. A side the demo gives no score for (nobody left on it at the end) keeps the one it had.
 */
export const scoreAt = (index: ReplayIndex, tick: number): IScore => {
  const round = index.rounds[index.roundIndexAt(tick)];
  if (!round) return { ct: 0, t: 0 };
  const previous = index.rounds[index.roundIndexAt(tick) - 1];
  const isOver = tick >= round.endTick;
  const scoreOf = (field: ScoreField, side: "CT" | "T") => {
    const point = round.winner === side ? 1 : 0;
    const after = round[field] ?? (previous?.[field] ?? 0) + point;
    return Math.max(0, isOver ? after : after - point);
  };
  return { ct: scoreOf("scoreCT", "CT"), t: scoreOf("scoreT", "T") };
};
