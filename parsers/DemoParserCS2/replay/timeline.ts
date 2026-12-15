import { findMatchStartTick, RoundEvent } from "./rounds";

/** Where the replay starts and ends, and its frames. */
export interface Timeline {
  /** Frame 0: the match start after the warmup (the last restart), or the demo's first event without one. */
  firstTick: number;
  /** The demo's last event: the last frame reaches it, so the final deaths are in it. */
  lastTick: number;
  frameCount: number;
  /** The tick of the last frame, at or up to sampleEvery - 1 ticks after lastTick. */
  lastFrameTick: number;
}

/**
 * Above this share of frame ticks missing from the demo (a fifth on the October 2023 patch, 0.1% since
 * 2024), a second read takes the ticks just before them; below it a missing frame holds the previous one.
 */
export const FILL_READ_ABOVE = 0.01;

/** The replay's span from the round and activity events, sorted by tick. Throws when there are none. */
export function replayTimeline(events: RoundEvent[], sampleEvery: number): Timeline {
  if (events.length === 0) throw new Error("the demo has no game events");
  const matchStartTick = findMatchStartTick(events);
  const firstTick = matchStartTick > 0 ? matchStartTick : events[0].tick;
  const lastTick = events[events.length - 1].tick;
  const frameCount = Math.ceil((lastTick - firstTick) / sampleEvery) + 1;
  return { firstTick, lastTick, frameCount, lastFrameTick: firstTick + (frameCount - 1) * sampleEvery };
}

export function frameTicks(timeline: Timeline, sampleEvery: number): number[] {
  const ticks: number[] = [];
  for (let i = 0; i < timeline.frameCount; i++) ticks.push(timeline.firstTick + i * sampleEvery);
  return ticks;
}

/** Whether the demo lacks enough frame ticks for the fill read. */
export function needsFillRead(missingFrameTicks: number, frameCount: number): boolean {
  return missingFrameTicks > frameCount * FILL_READ_ABOVE;
}

/** The ticks the fill read takes: the ones just before each missing frame tick, back to the previous frame. */
export function fillTicks(missingFrameTicks: number[], sampleEvery: number): number[] {
  const ticks: number[] = [];
  for (const tick of missingFrameTicks) {
    for (let back = 1; back < sampleEvery; back++) ticks.push(tick - back);
  }
  return ticks;
}

/** The events of the replay: from the match start (nothing of the warmup) to the last frame. */
export function eventsInReplay<T extends { tick: number }>(events: T[], timeline: Timeline): T[] {
  return events.filter((e) => e.tick >= timeline.firstTick && e.tick <= timeline.lastFrameTick);
}
