import { parseEvents, parseHeader, parseTicks } from "@laihoe/demoparser2";
import { basename } from "path";
import { Replay, REPLAY_FORMAT_VERSION } from "./format";
import { buildPlayers, concatColumns, FRAME_PROPS, FrameColumns, missingFrameTicks, playerIndex, toColumns } from "./players";
import { addScores, buildRounds, ROUND_EVENT_NAMES, RoundEvent } from "./rounds";
import { eventsInReplay, fillTicks, frameTicks, needsFillRead, replayTimeline, Timeline } from "./timeline";
import { buildHits, buildKills, buildShots, EVENT_PLAYER_PROPS, LAYER_EVENT_NAMES, LayerEvent } from "./events";
import { patchNumber } from "./demoFile";

/** CS2 demos run at 64 ticks a second; 8 ticks between frames gives 8 frames a second. */
const TICK_RATE = 64;
const SAMPLE_EVERY = 8;

/** Events that happen all through a game, read to find where the demo's play ends. */
const ACTIVITY_EVENT_NAMES = ["player_footstep", "weapon_fire", "player_death", "cs_win_panel_match"];

type GameEvent = RoundEvent & LayerEvent;

/**
 * Reads a CS2 demo and returns its replay, in two passes over the file: every event with the players'
 * properties at each, then the players at the frame ticks as columns (plus a third read on demos that
 * lack many ticks). Throws when demoparser2 cannot read the demo.
 */
export function buildReplay(demoPath: string): Replay {
  const header = parseHeader(demoPath);

  const events: GameEvent[] = parseEvents(
    demoPath,
    unique([...ROUND_EVENT_NAMES, ...ACTIVITY_EVENT_NAMES, ...LAYER_EVENT_NAMES]),
    EVENT_PLAYER_PROPS,
    ["is_match_started"]
  );
  events.sort((a, b) => a.tick - b.tick);
  // The match start, the end and the rounds come from the same events as in format version 1
  const timelineNames = new Set([...ROUND_EVENT_NAMES, ...ACTIVITY_EVENT_NAMES]);
  const timelineEvents = events.filter((e) => timelineNames.has(e.event_name));
  const timeline = replayTimeline(timelineEvents, SAMPLE_EVERY);

  const rounds = buildRounds(timelineEvents, timeline.firstTick);
  const columns = readFrames(demoPath, timeline, [timeline.lastTick, ...rounds.map((round) => round.endTick)]);
  addScores(rounds, columns);
  const deaths = events
    .filter((e) => e.event_name === "player_death" && e.user_user_id !== null && e.user_user_id !== undefined)
    .map((e) => ({ userId: e.user_user_id as number, tick: e.tick }));
  const players = buildPlayers(columns, timeline.firstTick, SAMPLE_EVERY, timeline.frameCount, deaths);

  const index = playerIndex(players);
  const inReplay = eventsInReplay(events, timeline);

  return {
    format: REPLAY_FORMAT_VERSION,
    demo: {
      file: basename(demoPath),
      map: String(header.map_name ?? ""),
      patch: patchNumber(header.patch_version),
      tickRate: TICK_RATE,
    },
    sampleEvery: SAMPLE_EVERY,
    firstTick: timeline.firstTick,
    frameCount: timeline.frameCount,
    rounds,
    players,
    shots: buildShots(inReplay, index),
    hits: buildHits(inReplay, index),
    kills: buildKills(inReplay, index),
  };
}

/**
 * The players at every frame's tick, plus the extra ticks (the last one, which the last frame can lie
 * past, and the round_end ticks for the scores), as columns. When the demo lacks more than 1% of the
 * frame ticks, a second read takes the ticks just before each missing one and buildPlayers keeps the
 * newest; otherwise buildPlayers holds the previous frame for them.
 */
function readFrames(demoPath: string, timeline: Timeline, extraTicks: number[]): FrameColumns {
  const columns = toColumns(parseTicks(demoPath, FRAME_PROPS, unique([...frameTicks(timeline, SAMPLE_EVERY), ...extraTicks]), null, true));
  const missing = missingFrameTicks(columns, timeline.firstTick, SAMPLE_EVERY, timeline.frameCount);
  if (!needsFillRead(missing.length, timeline.frameCount)) return columns;
  return concatColumns(columns, toColumns(parseTicks(demoPath, FRAME_PROPS, fillTicks(missing, SAMPLE_EVERY), null, true)));
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}
