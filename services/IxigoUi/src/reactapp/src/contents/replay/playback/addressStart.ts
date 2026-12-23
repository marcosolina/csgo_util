import { floorLabel } from "../floors/mapFloors";
import { formatSeconds } from "./clockLabel";
import { ReplayIndex } from "./replayIndex";

/** The address's parameters: `?round=7&t=83` opens round 7, 83 seconds into its timeline (IX-048) */
export const ROUND_PARAM = "round";
export const TIME_PARAM = "t";
/** `&floor=-1` shows that floor of a map with several (IX-103) */
export const FLOOR_PARAM = "floor";
/** `&view=3d` opens the 3D view (IX-102) */
export const VIEW_PARAM = "view";
export const VIEW_3D = "3d";

/** Why the address's round or time was not taken, by its text's key under `page.replay.address`, with the text's values */
export interface IAddressWarning {
  key: "badRound" | "badTime" | "noRounds" | "badFloor" | "noFloors" | "noThree" | "noThreeNow";
  values: Record<string, string | number>;
}

export interface IAddressStart {
  /** The tick the replay opens at */
  tick: number;
  /** Set when the address asked for a round or a time the replay does not have */
  warning: IAddressWarning | null;
}

const WHOLE_NUMBER = /^[0-9]+$/;
const FLOOR_NUMBER = /^-?[0-9]+$/;

/**
 * Where a replay opens, from its address's query string. `round` is the round's number, from 1 (the statistics'
 * round N is the replay's round N, IX-067); `t` is seconds from the start of the round's timeline, its freeze time
 * included, not the round's clock; `t` alone counts in round 1. Without either, the replay's first tick. A round
 * the replay lacks falls back to round 1 from its start, a time outside the round to the round's start, each with
 * a warning; the tick is kept below the end of the round's timeline, which is the next round's first tick.
 */
export const addressStart = (index: ReplayIndex, search: string): IAddressStart => {
  const params = new URLSearchParams(search);
  const roundParam = params.get(ROUND_PARAM);
  const timeParam = params.get(TIME_PARAM);
  if (roundParam === null && timeParam === null) return { tick: index.firstTick, warning: null };

  const rounds = index.rounds;
  if (rounds.length === 0) return { tick: index.firstTick, warning: { key: "noRounds", values: {} } };

  const number = roundParam === null ? 1 : WHOLE_NUMBER.test(roundParam) ? Number(roundParam) : NaN;
  if (!(number >= 1 && number <= rounds.length)) {
    return { tick: index.roundSpan(0).start, warning: { key: "badRound", values: { round: roundParam ?? "", count: rounds.length } } };
  }

  const span = index.roundSpan(number - 1);
  if (timeParam === null) return { tick: span.start, warning: null };

  const seconds = timeParam.trim() === "" ? NaN : Number(timeParam);
  const tick = span.start + seconds * index.replay.demo.tickRate;
  // Inside the round's timeline: from its start, and before its end (a round of no length has only its start)
  const inside = seconds >= 0 && Number.isFinite(seconds) && (tick < span.end || seconds === 0);
  if (!inside) {
    const length = formatSeconds((span.end - span.start) / index.replay.demo.tickRate);
    return { tick: span.start, warning: { key: "badTime", values: { time: timeParam, round: number, length } } };
  }
  return { tick, warning: null };
};

/** Whether the address asks for the 3D view */
export const addressIsThree = (search: string): boolean => new URLSearchParams(search).get(VIEW_PARAM)?.toLowerCase() === VIEW_3D;

/**
 * The floor the address asks for, among the map's floors (`numbers`): 0, the main one, without the parameter, and,
 * with a warning, for a floor the map does not have. A map with one floor (no `numbers`) has only 0; while its floors
 * are not known (null) there is nothing to say yet. The minus sign can also be the true one, as the page writes it.
 */
export const addressFloor = (search: string, numbers: number[] | null): { floor: number; warning: IAddressWarning | null } => {
  const asked = new URLSearchParams(search).get(FLOOR_PARAM);
  if (asked === null || numbers === null) return { floor: 0, warning: null };
  const typed = asked.replace("\u2212", "-");
  const floor = FLOOR_NUMBER.test(typed) ? Number(typed) : NaN;
  if (floor === 0 || numbers.includes(floor)) return { floor, warning: null };
  if (numbers.length === 0) return { floor: 0, warning: { key: "noFloors", values: { floor: asked } } };
  return { floor: 0, warning: { key: "badFloor", values: { floor: asked, floors: numbers.map(floorLabel).join(", ") } } };
};
