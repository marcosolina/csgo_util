export type ClockListener = () => void;

/** Returns the current time in milliseconds; performance.now() in the browser, a fake one in tests */
export type TimeSource = () => number;

/**
 * The replay's time, outside React so the canvas can read it every frame without re-rendering. While
 * playing, the tick is computed from the time elapsed since the last change, so nothing has to run
 * between two reads; at the end it stops by itself.
 */
export class PlaybackClock {
  private baseTick: number;
  private baseTime: number;
  private playing = false;
  private speed = 1;
  private readonly listeners = new Set<ClockListener>();

  constructor(
    readonly minTick: number,
    readonly maxTick: number,
    readonly tickRate: number,
    private readonly now: TimeSource = () => performance.now()
  ) {
    this.baseTick = minTick;
    this.baseTime = now();
  }

  getTick(): number {
    if (!this.playing) return this.baseTick;
    const tick = this.baseTick + ((this.now() - this.baseTime) / 1000) * this.tickRate * this.speed;
    if (tick >= this.maxTick) {
      this.rebase(this.maxTick);
      this.playing = false;
      this.notify();
      return this.maxTick;
    }
    return tick;
  }

  isPlaying(): boolean {
    this.getTick();
    return this.playing;
  }

  getSpeed(): number {
    return this.speed;
  }

  play(): void {
    if (this.playing) return;
    // Play at the end starts again from the beginning
    if (this.baseTick >= this.maxTick) this.baseTick = this.minTick;
    this.baseTime = this.now();
    this.playing = true;
    this.notify();
  }

  pause(): void {
    if (!this.playing) return;
    this.rebase(this.getTick());
    this.playing = false;
    this.notify();
  }

  toggle(): void {
    if (this.isPlaying()) this.pause();
    else this.play();
  }

  setSpeed(speed: number): void {
    this.rebase(this.getTick());
    this.speed = speed;
    this.notify();
  }

  seek(tick: number): void {
    this.rebase(Math.min(Math.max(tick, this.minTick), this.maxTick));
    this.notify();
  }

  subscribe(listener: ClockListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private rebase(tick: number): void {
    this.baseTick = tick;
    this.baseTime = this.now();
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener());
  }
}
