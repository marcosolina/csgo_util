import { useEffect, useRef, useState } from "react";
import { PlaybackClock } from "./PlaybackClock";
import { IPlaybackState, REFRESH_MS } from "./usePlaybackState";

/**
 * Something read from the replay at the moment shown (the players, the score...), looked at a few times a second and at
 * once on every change of the clock. The component is drawn again only when what it reads is another thing, compared as
 * text: a panel stays still between two changes of its players while the replay plays on.
 */
export const useMoment = <T,>(clock: PlaybackClock, read: (state: IPlaybackState) => T): T => {
  const reader = useRef(read);
  reader.current = read;
  const now = () => reader.current({ tick: clock.getTick(), playing: clock.isPlaying(), speed: clock.getSpeed() });
  const [value, setValue] = useState(now);
  const shown = useRef("");

  useEffect(() => {
    const refresh = () => {
      const next = now();
      const text = JSON.stringify(next);
      if (text === shown.current) return;
      shown.current = text;
      setValue(next);
    };
    const unsubscribe = clock.subscribe(refresh);
    const timer = window.setInterval(refresh, REFRESH_MS);
    refresh();
    return () => {
      unsubscribe();
      window.clearInterval(timer);
    };
    // `now` reads through refs: only another clock starts it anew
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clock]);

  return value;
};
