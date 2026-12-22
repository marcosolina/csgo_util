import { useEffect, useState } from "react";
import { PlaybackClock } from "./PlaybackClock";

export interface IPlaybackState {
  tick: number;
  playing: boolean;
  speed: number;
}

/** How often the controls and the panels follow the clock: enough for the timeline and the clock, far below 60 fps */
export const REFRESH_MS = 100;

/** The clock's state for the controls, refreshed a few times a second and at once on every change */
export const usePlaybackState = (clock: PlaybackClock): IPlaybackState => {
  const read = (): IPlaybackState => ({ tick: clock.getTick(), playing: clock.isPlaying(), speed: clock.getSpeed() });
  const [state, setState] = useState<IPlaybackState>(read);

  useEffect(() => {
    const refresh = () =>
      setState((previous) => {
        const tick = clock.getTick();
        const playing = clock.isPlaying();
        const speed = clock.getSpeed();
        // The same object when nothing moved (paused), so the controls do not render again
        return previous.tick === tick && previous.playing === playing && previous.speed === speed ? previous : { tick, playing, speed };
      });
    const unsubscribe = clock.subscribe(refresh);
    const timer = window.setInterval(refresh, REFRESH_MS);
    refresh();
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
  }, [clock]);

  return state;
};
