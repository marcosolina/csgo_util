import { IReplay } from "../../services/dem-manager";
import { IRadar } from "../../services/radars";
import { INavMesh } from "./floor/navMesh";

/** What the replay page shows: one message per state, the viewer when ready */
export type ReplayPageState = "loading" | "building" | "ready" | "notFound" | "notCs2" | "buildFailed" | "failed" | "outdated";

export interface IUseReplayContentResult {
  state: ReplayPageState;
  replay: IReplay | null;
  /** The map's radar, only when its picture loaded; null means the walked area */
  radar: IRadar | null;
  radarImage: HTMLImageElement | null;
  /** The map's navigation mesh; null without one or with a broken file (smokes and fires as discs) */
  navMesh: INavMesh | null;
  retry: () => void;
}

export interface IWatchReplayButtonProps {
  fileName: string;
}
