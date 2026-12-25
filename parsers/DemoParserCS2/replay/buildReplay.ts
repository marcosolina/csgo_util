import { parseEvents, parseGrenades, parseHeader, parseTicks, parseWeapons } from "@laihoe/demoparser2";
import { basename } from "path";
import { Replay, REPLAY_FORMAT_VERSION } from "./format";
import { buildPlayers, concatColumns, FRAME_PROPS, FrameColumns, GrenadeSets, missingFrameTicks, playerIndex, toColumns } from "./players";
import { addMissingFreezeEnds, addScores, addTimeLimits, buildRounds, ROUND_EVENT_NAMES, RoundEvent } from "./rounds";
import { eventsInReplay, fillTicks, frameTicks, needsFillRead, replayTimeline, Timeline } from "./timeline";
import { buildBlinds, buildHits, buildKills, buildShots, EVENT_PLAYER_PROPS, LAYER_EVENT_NAMES, LayerEvent } from "./events";
import { buildGrenades, GRENADE_EVENT_NAMES, GRENADE_EXTRA_FIELDS, GrenadeEvent, GrenadeRow } from "./grenades";
import { addBombStops, BOMB_EVENT_NAMES, BombEvent, buildBombCarrier, buildBombEvents, dropLandingTicks, WeaponRow } from "./bomb";
import { addonsOf, patchNumber } from "./demoFile";
import { addAims, AIM_EVERY, AIM_PROPS, aimTicks } from "./aim";

/** CS2 demos run at 64 ticks a second; 8 ticks between frames gives 8 frames a second. */
const TICK_RATE = 64;
const SAMPLE_EVERY = 8;

/** Events that happen all through a game, read to find where the demo's play ends. */
const ACTIVITY_EVENT_NAMES = ["player_footstep", "weapon_fire", "player_death", "cs_win_panel_match"];

type GameEvent = RoundEvent & LayerEvent & GrenadeEvent & BombEvent;

/**
 * Reads a CS2 demo and returns its replay: every event with the players' properties at each, the players
 * at the frame ticks as columns (plus a read of the ticks before missing ones on demos that lack many),
 * the grenades' flights, and where each dropped bomb landed. Throws when demoparser2 cannot read the demo.
 */
export function buildReplay(demoPath: string): Replay {
  const header = parseHeader(demoPath);

  const events: GameEvent[] = parseEvents(
    demoPath,
    unique([...ROUND_EVENT_NAMES, ...ACTIVITY_EVENT_NAMES, ...LAYER_EVENT_NAMES, ...GRENADE_EVENT_NAMES, ...BOMB_EVENT_NAMES]),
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
  addMissingFreezeEnds(rounds, columns);
  addTimeLimits(rounds, columns);
  const deaths = events
    .filter((e) => e.event_name === "player_death" && e.user_user_id !== null && e.user_user_id !== undefined)
    .map((e) => ({ userId: e.user_user_id as number, tick: e.tick }));
  const grenadeSets = new GrenadeSets();
  const players = buildPlayers(columns, timeline.firstTick, SAMPLE_EVERY, timeline.frameCount, deaths, grenadeSets);

  addAims(players, (parseTicks(demoPath, AIM_PROPS, aimTicks(timeline), null, true) ?? {}) as object, timeline);

  const index = playerIndex(players);
  const inReplay = eventsInReplay(events, timeline);

  // Grenade flights: projectiles only (with the carried grenades the read is five times longer, IX-034)
  const grenadeRows: GrenadeRow[] = parseGrenades(demoPath, GRENADE_EXTRA_FIELDS, false) ?? [];
  const throwers = {
    byUserId: index,
    bySteamId: new Map(players.filter((p) => !p.isBot).map((p) => [p.steamId, players.indexOf(p)])),
    byName: new Map(players.map((p, i) => [p.name, i])),
  };
  // Where each dropped bomb landed: one more read, only when a bomb was dropped
  const landingTicks = dropLandingTicks(inReplay);
  const weaponRows: WeaponRow[] = landingTicks.length > 0 ? parseWeapons(demoPath, null, landingTicks) ?? [] : [];
  const bombEvents = buildBombEvents(inReplay, weaponRows, index, timeline.firstTick, timeline.lastFrameTick);
  addBombStops(bombEvents, columns, players);

  return {
    format: REPLAY_FORMAT_VERSION,
    demo: {
      file: basename(demoPath),
      map: String(header.map_name ?? ""),
      patch: patchNumber(header.patch_version),
      addons: addonsOf(header.addons),
      tickRate: TICK_RATE,
    },
    sampleEvery: SAMPLE_EVERY,
    aimEvery: AIM_EVERY,
    firstTick: timeline.firstTick,
    frameCount: timeline.frameCount,
    rounds,
    players,
    grenadeSets: grenadeSets.sets,
    shots: buildShots(inReplay, index),
    hits: buildHits(inReplay, index),
    kills: buildKills(inReplay, index),
    grenades: buildGrenades(grenadeRows, events, timeline.firstTick, timeline.lastFrameTick, throwers),
    blinds: buildBlinds(inReplay, index),
    bombCarrier: buildBombCarrier(columns, players, timeline.firstTick, SAMPLE_EVERY, timeline.frameCount),
    bombEvents,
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
