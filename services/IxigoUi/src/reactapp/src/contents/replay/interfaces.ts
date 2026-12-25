import { IReplay } from "../../services/dem-manager";
import { IRadar } from "../../services/radars";
import { INavMesh } from "./floor/navMesh";
import { IFloorPictures } from "./floors/floorPicture";
import { IMapFloor } from "./floors/mapFloors";
import { ReplayOrigin } from "./navigation";

/** What the replay page shows: one message per state, the viewer when ready */
export type ReplayPageState = "loading" | "building" | "ready" | "notFound" | "notCs2" | "buildFailed" | "failed" | "outdated";

export interface IUseReplayContentResult {
  state: ReplayPageState;
  replay: IReplay | null;
  /** The map's radar, only when its picture loaded; null means the walked area */
  radar: IRadar | null;
  /** The radar's key in radars.json (`<map>` or `<map>@<item>`), null with the walked area */
  radarKey: string | null;
  radarImage: HTMLImageElement | null;
  /** The radar's floors, from the lowest up, and their pictures; none on a map with one, or when a picture did not load */
  floors: IMapFloor[];
  floorPictures: IFloorPictures | null;
  /** The UI has a radar for the map, but the players' positions fall outside it: the walked area is drawn instead */
  radarMismatch: boolean;
  /** The radar is still on its way (radars.json or its picture): the walked area is drawn meanwhile */
  radarLoading: boolean;
  /** The map's navigation mesh; null without one or with a broken file (smokes and fires as discs) */
  navMesh: INavMesh | null;
  /** It is still on its way, as the radar can be */
  navMeshLoading: boolean;
  /** The map's name for its real walls (the 3D view); null when there can be none */
  realMapName: string | null;
  retry: () => void;
}

export interface IWatchReplayButtonProps {
  fileName: string;
  /** The page the button is on: the replay's back button goes back there */
  from: ReplayOrigin;
  /** The replay address's query string, `?round=7` to open a round */
  query?: string;
  /** The tooltip and the accessible name; "Watch the replay" when not given */
  label?: string;
  /** `watch-replay` when not given */
  testId?: string;
  /** Called with the button before the replay opens: the page can remember where it was */
  onOpen?: (button: HTMLElement) => void;
}
