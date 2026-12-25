import { useQuery } from "react-query";
import { fetchRealMapState, RealMapState } from "./fetchRealMap";

/** How often the page asks again: while the map is made (one to five minutes), and while it waits for something long */
const ASK_AGAIN_MS = { making: 3000, waiting: 10000, players: 60000 };
/** dem-manager, or the game server's files, away for a moment: asked again so many times, so far apart */
const RETRIES = 5;
const RETRY_MS = 10000;

/** Where a map stands, asked again while it is on its way; null until the first answer, and without a name */
export const useRealMapState = (name: string | null): RealMapState | null => {
  const { data } = useQuery(["getRealMap", name], () => fetchRealMapState(name as string), {
    enabled: name !== null,
    retry: RETRIES,
    retryDelay: RETRY_MS,
    staleTime: Infinity,
    refetchInterval: (state) => (state && state.status !== "ready" && state.status !== "none" ? ASK_AGAIN_MS[state.status] : false),
  });
  return name === null ? null : data ?? null;
};
