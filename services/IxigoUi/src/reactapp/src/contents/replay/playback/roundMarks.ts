import { IReplayBombEvent, IReplayKill } from "../../../services/dem-manager/replayInterfaces";
import { ReplayIndex } from "./replayIndex";
import { roundKills } from "./roundKills";

/** A click on a mark goes this long before it, to see it coming */
export const BEFORE_MARK_SECONDS = 3;

type BombMarkKind = "plant" | "defuse" | "explode";

/** Something of the round marked on its timeline */
export type IRoundMark = { tick: number } & ({ kind: "kill"; kill: IReplayKill; side: number | null } | { kind: BombMarkKind; player: number | null });

const isMarked = (event: IReplayBombEvent): event is IReplayBombEvent & { kind: BombMarkKind } =>
  event.kind === "plant" || event.kind === "defuse" || event.kind === "explode";

/** The marks of a whole round, by tick: its kills in the victim's side, the bomb planted, defused and gone off */
export const roundMarks = (index: ReplayIndex, roundIndex: number): IRoundMark[] => {
  if (!index.rounds[roundIndex]) return [];
  const { start, end } = index.roundSpan(roundIndex);
  const kills = roundKills(index, roundIndex).map((kill): IRoundMark => ({ kind: "kill", tick: kill.tick, kill, side: index.sideAt(kill.victim, kill.tick) }));
  const bomb = index.replay.bombEvents
    .filter(isMarked)
    .filter((event) => event.tick >= start && event.tick <= end)
    .map((event): IRoundMark => ({ kind: event.kind, tick: event.tick, player: event.player }));
  return [...kills, ...bomb].sort((one, other) => one.tick - other.tick);
};

/** Where a click on a mark goes: a little before it, not before the round */
export const beforeMark = (index: ReplayIndex, mark: IRoundMark): number =>
  Math.max(index.roundStartAt(mark.tick), mark.tick - BEFORE_MARK_SECONDS * index.replay.demo.tickRate);
