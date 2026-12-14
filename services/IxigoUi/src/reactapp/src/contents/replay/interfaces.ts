import { IReplay } from "../../services/dem-manager";
import { IRadar } from "../../services/radars";

/** What the replay page shows: one message per state, the viewer when ready */
export type ReplayPageState = "loading" | "building" | "ready" | "notFound" | "notCs2" | "buildFailed" | "failed" | "outdated";

export interface IUseReplayContentResult {
  state: ReplayPageState;
  replay: IReplay | null;
  /** The map's radar, only when its picture loaded; null means the walked area */
  radar: IRadar | null;
  radarImage: HTMLImageElement | null;
  retry: () => void;
}

export interface IWatchReplayButtonProps {
  fileName: string;
}
