import { FIRE_TIMING, SMOKE_TIMING } from "../../floor/floorConstants";
import { growthShare } from "../../floor/spread";
import { SCORCH_LOOK, SMOKE_LOOK } from "./effectLook";

/**
 * Where a smoke or a fire is in its life at a moment, as shares the drawing turns into a picture:
 * `grow` from 0 to 1 (its front's share of its reach), `thin` from 0 to 1 (its thinning level's share of
 * the depth at which the last cell goes) and its opacity from 0 to 1. Seconds count from its burst.
 */
export interface IEffectState {
  grow: number;
  thin: number;
  opacity: number;
}

/** A smoke: rolls out over growSeconds, full until fullSeconds, then thins from its edges to its end, fading out over its last second */
export function smokeState(seconds: number, totalSeconds: number): IEffectState {
  const grow = growthShare(seconds, SMOKE_TIMING.growSeconds);
  const fadeIn = Math.min(1, Math.max(0, seconds / SMOKE_TIMING.fadeInSeconds));
  if (seconds <= SMOKE_TIMING.fullSeconds || totalSeconds <= SMOKE_TIMING.fullSeconds) return { grow, thin: 0, opacity: fadeIn };
  const thin = Math.min(1, (seconds - SMOKE_TIMING.fullSeconds) / (totalSeconds - SMOKE_TIMING.fullSeconds));
  const last = Math.min(1, Math.max(0, (totalSeconds - seconds) / SMOKE_TIMING.lastSeconds));
  return { grow, thin, opacity: fadeIn * (1 - (1 - SMOKE_LOOK.thinAlpha) * thin) * last };
}

/** A fire: spreads over growSeconds, fades over its last fadeSeconds */
export function fireState(seconds: number, totalSeconds: number): IEffectState {
  const fadeIn = Math.min(1, Math.max(0, seconds / SMOKE_TIMING.fadeInSeconds));
  const left = totalSeconds - seconds;
  return { grow: growthShare(seconds, FIRE_TIMING.growSeconds), thin: 0, opacity: fadeIn * Math.min(1, Math.max(0, left / FIRE_TIMING.fadeSeconds)) };
}

/**
 * The scorch mark's opacity under a fire: coming in over comeInSeconds from the burst, full while it
 * burns, then fading over FIRE_TIMING.scorchSeconds after the fire's end; 0 outside.
 */
export function scorchAlpha(seconds: number, burnSeconds: number): number {
  if (seconds < 0) return 0;
  const comeIn = Math.min(1, seconds / FIRE_TIMING.scorchComeInSeconds);
  const after = seconds - burnSeconds;
  const fading = after <= 0 ? 1 : Math.max(0, 1 - after / FIRE_TIMING.scorchSeconds);
  return SCORCH_LOOK.alpha * comeIn * fading;
}
