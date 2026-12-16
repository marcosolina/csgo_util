import { REPLAY_FORMAT_UNKNOWN, ReplayError } from "../../services/dem-manager/replayInterfaces";
import { ReplayPageState } from "./interfaces";

/**
 * How long the page waits for the map (radars.json, the radar's picture, the mesh) once the replay is there.
 * Past it the replay starts on what has loaded, the walked area at worst, and a radar that comes later takes the
 * walked area's place (the mesh has its own limits, NAVMESH_TIMEOUT_MS for its answer to start and again for its body).
 */
export const MAP_WAIT_MS = 10000;

/** The DEM error codes of dem-manager the page tells apart */
const UNKNOWN_FORMAT = "DEM0008";
const NOT_FOUND = "DEM0009";
const INVALID_NAME = "DEM0010";
const NOT_CS2 = "DEM0011";
const BUILD_FAILED = "DEM0012";

export interface IReplayPageInputs {
  /** The replay's request failed, and no new answer is on its way */
  showError: boolean;
  error: ReplayError | null;
  /** dem-manager is building the replay */
  building: boolean;
  /** The page stopped asking for a replay being built */
  gaveUp: boolean;
  /** The replay has arrived */
  replayReady: boolean;
  /** radars.json, the radar's picture and the mesh have each loaded, or are known to be missing */
  mapReady: boolean;
  /** MAP_WAIT_MS have passed since the replay arrived */
  mapWaitOver: boolean;
}

/** What the replay page shows */
export const replayPageState = (inputs: IReplayPageInputs): ReplayPageState => {
  if (inputs.showError) return errorState(inputs.error);
  if (inputs.building && inputs.gaveUp) return "failed";
  if (inputs.building) return "building";
  if (!inputs.replayReady) return "loading";
  return inputs.mapReady || inputs.mapWaitOver ? "ready" : "loading";
};

function errorState(error: ReplayError | null): ReplayPageState {
  switch (error?.errorCode) {
    case NOT_FOUND:
    case INVALID_NAME:
      return "notFound";
    case NOT_CS2:
      return "notCs2";
    case BUILD_FAILED:
    case UNKNOWN_FORMAT:
      return "buildFailed";
    case REPLAY_FORMAT_UNKNOWN:
      return "outdated";
    default:
      return error?.httpStatus === 404 || error?.httpStatus === 400 ? "notFound" : "failed";
  }
}
