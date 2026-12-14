import { ReplayRound, TEAM_CT, TEAM_T } from "./format";
import { FrameColumns } from "./players";

/** The fields of a game event this module reads (demoparser2 returns plain objects). */
export interface RoundEvent {
  event_name: string;
  tick: number;
  is_match_started?: boolean | null;
  winner?: string | number | null;
  reason?: string | number | null;
}

export const ROUND_EVENT_NAMES = [
  "round_start",
  "round_freeze_end",
  "round_end",
  "round_officially_ended",
  "begin_new_match",
];

/**
 * The tick the real match starts at: the last round_start fired before the match counts as started
 * (the end of the warmup, or the last restart), as the stats parser does; 0 if there is none.
 */
export function findMatchStartTick(events: RoundEvent[]): number {
  const starts = events.filter((e) => e.event_name === "round_start" && e.is_match_started === false);
  return starts.length > 0 ? starts[starts.length - 1].tick : 0;
}

/**
 * One round per round_end from the replay's first tick (the match start, or the demo's first event when
 * there was no warmup). The round runs from the last round_start before its end to the first
 * round_officially_ended after it; a round whose round_start the demo does not hold (the recording began
 * during it) starts at the first tick. Events must be sorted by tick.
 */
export function buildRounds(events: RoundEvent[], firstTick: number): ReplayRound[] {
  const after = events.filter((e) => e.tick >= firstTick);
  const ticksOf = (name: string) => after.filter((e) => e.event_name === name).map((e) => e.tick);
  const starts = ticksOf("round_start");
  const freezeEnds = ticksOf("round_freeze_end");
  const officialEnds = ticksOf("round_officially_ended");
  const ends = after.filter((e) => e.event_name === "round_end");

  return ends.map((end, index) => {
    const startTick = lastAtOrBefore(starts, end.tick) ?? firstTick;
    return {
      number: index + 1,
      startTick,
      freezeEndTick: firstBetween(freezeEnds, startTick, end.tick),
      endTick: end.tick,
      officialEndTick: firstAfter(officialEnds, end.tick),
      winner: toSide(end.winner),
      reason: toReason(end.reason),
      scoreCT: null,
      scoreT: null,
    };
  });
}

/**
 * The score of each side right after each round: team_rounds_total of the first player of that side at
 * the round_end tick, where the score has already moved and the sides have not swapped yet (measured on
 * patch 14201; a demo can stop a tick after round_end, so no later tick is safe). The columns must hold
 * the round_end ticks.
 */
export function addScores(rounds: ReplayRound[], columns: FrameColumns): void {
  const endTicks = new Set(rounds.map((round) => round.endTick));
  const scores = new Map<number, { ct: number | null; t: number | null }>();
  for (let i = 0; i < columns.tick.length; i++) {
    const tick = columns.tick[i];
    if (!endTicks.has(tick)) continue;
    const score = scores.get(tick) ?? { ct: null, t: null };
    const team = columns.team_num[i];
    if (team === TEAM_CT && score.ct === null) score.ct = columns.team_rounds_total[i];
    if (team === TEAM_T && score.t === null) score.t = columns.team_rounds_total[i];
    scores.set(tick, score);
  }
  for (const round of rounds) {
    round.scoreCT = scores.get(round.endTick)?.ct ?? null;
    round.scoreT = scores.get(round.endTick)?.t ?? null;
  }
}

/** demoparser2 gives the winner as "CT"/"T" in recent versions and as a team number in older ones. */
export function toSide(winner: string | number | null | undefined): "CT" | "T" | null {
  if (winner === "CT" || winner === 3 || winner === "3") return "CT";
  if (winner === "T" || winner === 2 || winner === "2") return "T";
  return null;
}

/**
 * demoparser2 gives the reason as a name in recent versions and as the game's number in older ones;
 * the replay always has the name (the numbers are the ones the stats parser maps them to).
 */
const REASON_BY_NUMBER: Record<number, string> = {
  1: "bomb_exploded",
  7: "bomb_defused",
  8: "t_killed",
  9: "ct_killed",
  11: "hostage_rescued",
  12: "target_saved",
  13: "hostage_not_rescued",
};
const REASON_BY_NAME: Record<string, string> = {
  TargetSaved: "target_saved",
  HostageNotRescued: "hostage_not_rescued",
};

export function toReason(reason: string | number | null | undefined): string | null {
  if (reason === undefined || reason === null || reason === "") return null;
  if (typeof reason === "number") return REASON_BY_NUMBER[reason] ?? `other_${reason}`;
  return REASON_BY_NAME[reason] ?? reason;
}

function lastAtOrBefore(sortedTicks: number[], tick: number): number | null {
  let found: number | null = null;
  for (const t of sortedTicks) {
    if (t > tick) break;
    found = t;
  }
  return found;
}

function firstBetween(sortedTicks: number[], from: number, to: number): number | null {
  return sortedTicks.find((t) => t >= from && t <= to) ?? null;
}

function firstAfter(sortedTicks: number[], tick: number): number | null {
  return sortedTicks.find((t) => t > tick) ?? null;
}
