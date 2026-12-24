import { useQuery, UseQueryResult } from "react-query";
import { SERVICES_URLS } from "../../lib/constants/paths";
import { IReplay, LATER_TRACKS, REPLAY_FORMAT_UNKNOWN, REPLAY_FORMAT_VERSION, ReplayError, ReplayResult } from "./replayInterfaces";

/**
 * How often the page asks again while dem-manager builds the replay: a build takes 1.6 to 4.3 s on the mini PC (IX-116),
 * so often at first, and after some 10 s, when it waits for others or for a restart, less. From the answer to the picture
 * the page needs up to 0.4 s more: at 300 ms a replay is shown within 0.8 s of being ready.
 */
const POLL_MS = { first: 300, later: 1500 };
const ASKED_OFTEN = 33;
export const pollDelay = (timesAsked: number): number => (timesAsked < ASKED_OFTEN ? POLL_MS.first : POLL_MS.later);
/**
 * A server error or a network failure is asked again for about 30 s before the page says so: for 15 s or
 * so after every restart of dem-manager (each deploy) the UI host answers 500, longer on a slower host
 */
const TRANSIENT_RETRIES = 15;
const TRANSIENT_RETRY_DELAY_MS = 2000;
const isTransient = (error: unknown) => !(error instanceof ReplayError) || error.httpStatus >= 500;

/**
 * Asks dem-manager for the replay of a demo: 202 while it is being built (the query asks again until
 * it gets the replay), 200 with the gzip bytes, which are decompressed here. A 200 that is not gzip is
 * the gateway answering for a dem-manager it has no route to yet (an empty 200, for about 20 s after
 * dem-manager restarts): the page asks again, as while building. So does a 503: dem-manager has too many
 * builds waiting (or the gateway cannot reach it for a moment).
 */
export const fetchReplay = async (fileName: string): Promise<ReplayResult> => {
  const url = `${SERVICES_URLS["dem-manager"]["get-replay"]}/${encodeURIComponent(fileName)}`;
  const resp = await fetch(url, { cache: "no-store" });
  if (resp.status === 202 || resp.status === 503) {
    return { status: "building" };
  }
  const isGzip = (resp.headers.get("Content-Type") ?? "").startsWith("application/gzip");
  if (resp.ok && !isGzip) {
    return { status: "building" };
  }
  if (resp.ok && resp.body) {
    const text = await new Response(resp.body.pipeThrough(new DecompressionStream("gzip"))).text();
    return { status: "ready", replay: readReplay(text, resp.status) };
  }
  let errorCode: string | undefined;
  try {
    errorCode = (await resp.json())?.error_code;
  } catch {
    errorCode = undefined;
  }
  throw new ReplayError(resp.status, errorCode);
};

/**
 * The replay in a decompressed answer. A format this page does not know is refused (the page is older or
 * newer than the server: a reload fixes it); a layer the server does not send yet is empty.
 */
export const readReplay = (text: string, httpStatus: number): IReplay => {
  const replay = JSON.parse(text) as IReplay;
  if (replay.format !== REPLAY_FORMAT_VERSION) {
    throw new ReplayError(httpStatus, REPLAY_FORMAT_UNKNOWN);
  }
  replay.demo.addons = replay.demo.addons ?? null;
  replay.shots = replay.shots ?? [];
  replay.hits = replay.hits ?? [];
  replay.kills = replay.kills ?? [];
  replay.grenades = replay.grenades ?? [];
  replay.blinds = replay.blinds ?? [];
  replay.bombEvents = replay.bombEvents ?? [];
  replay.bombCarrier = replay.bombCarrier ?? new Array(replay.frameCount).fill(null);
  replay.grenadeSets = replay.grenadeSets ?? [];
  for (const round of replay.rounds) round.timeLimits = round.timeLimits ?? [];
  for (const player of replay.players) {
    for (const track of LATER_TRACKS) player[track] = player[track] ?? new Array(replay.frameCount).fill(null);
  }
  return replay;
};

/**
 * The replay of a demo, asked again (pollDelay) while it is being built, as long as `polling` is true
 * (the page stops when it gives up). A failed answer stops the polling too: react-query keeps the last
 * data ("building") when a request fails.
 */
export const useGetReplay = (fileName: string | undefined, polling: boolean): UseQueryResult<ReplayResult, ReplayError> => {
  return useQuery(["getReplay", fileName], () => fetchReplay(fileName as string), {
    enabled: !!fileName,
    retry: (failureCount, error) => isTransient(error) && failureCount < TRANSIENT_RETRIES,
    retryDelay: TRANSIENT_RETRY_DELAY_MS,
    // A built replay does not change: keep it while the page is open
    staleTime: Infinity,
    refetchInterval: (data, query) =>
      polling && query.state.status !== "error" && data?.status === "building" ? pollDelay(query.state.dataUpdateCount) : false,
    refetchIntervalInBackground: true,
  });
};
