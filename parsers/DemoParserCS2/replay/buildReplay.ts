import { parseEvents, parseHeader, parseTicks } from "@laihoe/demoparser2";
import { basename } from "path";
import { Replay, REPLAY_FORMAT_VERSION, ReplayRound, TEAM_CT, TEAM_T } from "./format";
import { buildPlayers, FRAME_PROPS, FrameRow } from "./players";
import { buildRounds, findMatchStartTick, ROUND_EVENT_NAMES, RoundEvent } from "./rounds";
import { patchNumber } from "./demoFile";

/** CS2 demos run at 64 ticks a second; 8 ticks between frames gives 8 frames a second. */
const TICK_RATE = 64;
const SAMPLE_EVERY = 8;

/** Events that happen all through a game, read only to find where the demo's play ends. */
const ACTIVITY_EVENT_NAMES = ["player_footstep", "weapon_fire", "player_death", "cs_win_panel_match"];

/** Reads a CS2 demo and returns its replay. Throws when demoparser2 cannot read the demo. */
export function buildReplay(demoPath: string): Replay {
  const header = parseHeader(demoPath);

  const events: RoundEvent[] = parseEvents(demoPath, [...ROUND_EVENT_NAMES, ...ACTIVITY_EVENT_NAMES], [], ["is_match_started"]);
  events.sort((a, b) => a.tick - b.tick);
  if (events.length === 0) throw new Error("the demo has no game events");

  const matchStartTick = findMatchStartTick(events);
  const firstTick = matchStartTick > 0 ? matchStartTick : events[0].tick;
  const lastTick = events[events.length - 1].tick;
  // The last frame reaches the last event, so the final deaths are in it
  const frameCount = Math.ceil((lastTick - firstTick) / SAMPLE_EVERY) + 1;

  const rows = readFrames(demoPath, firstTick, frameCount, lastTick);

  const rounds = buildRounds(events, firstTick);
  addScores(demoPath, rounds);

  return {
    format: REPLAY_FORMAT_VERSION,
    demo: {
      file: basename(demoPath),
      map: String(header.map_name ?? ""),
      patch: patchNumber(header.patch_version),
      tickRate: TICK_RATE,
    },
    sampleEvery: SAMPLE_EVERY,
    firstTick,
    frameCount,
    rounds,
    players: buildPlayers(rows, firstTick, SAMPLE_EVERY, frameCount),
  };
}

/**
 * The rows of every frame's tick. A demo does not hold every tick (one in five is missing in October
 * 2023 demos, often every 8th tick for a while), and a missing tick has no row for anyone: for those
 * frames a second read takes the ticks just before, and buildPlayers keeps the newest. The last frame's
 * tick can lie past the demo's end, so the last tick is read too.
 */
function readFrames(demoPath: string, firstTick: number, frameCount: number, lastTick: number): FrameRow[] {
  const frameTicks: number[] = [];
  for (let i = 0; i < frameCount; i++) frameTicks.push(firstTick + i * SAMPLE_EVERY);
  const rows: FrameRow[] = parseTicks(demoPath, FRAME_PROPS, [...frameTicks, lastTick]);

  const present = new Set(rows.map((row) => row.tick));
  const fillTicks: number[] = [];
  for (const tick of frameTicks) {
    if (present.has(tick)) continue;
    for (let back = 1; back < SAMPLE_EVERY; back++) fillTicks.push(tick - back);
  }
  return fillTicks.length === 0 ? rows : rows.concat(parseTicks(demoPath, FRAME_PROPS, fillTicks));
}

/**
 * The score of each side right after each round: team_rounds_total of a player on that side at the
 * round_end tick, where the score has already moved and the sides have not swapped yet (measured on
 * patch 14201; a demo can stop a tick after round_end, so no later tick is safe).
 */
function addScores(demoPath: string, rounds: ReplayRound[]): void {
  if (rounds.length === 0) return;
  const rows: Array<{ tick: number; team_num: number | null; team_rounds_total: number | null }> = parseTicks(
    demoPath,
    ["team_num", "team_rounds_total"],
    rounds.map((round) => round.endTick)
  );
  for (const round of rounds) {
    const atTick = rows.filter((r) => r.tick === round.endTick);
    round.scoreCT = atTick.find((r) => r.team_num === TEAM_CT)?.team_rounds_total ?? null;
    round.scoreT = atTick.find((r) => r.team_num === TEAM_T)?.team_rounds_total ?? null;
  }
}
