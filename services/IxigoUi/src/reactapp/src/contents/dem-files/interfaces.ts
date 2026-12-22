import { IScreenPlace } from "../../lib/scroll";
import { IRestFileInfo } from "../../services/dem-manager";

export interface IGamingNight {
  date: string;
  mapsPlayed: IRestFileInfo[];
}

export interface IDownloadDemFileButtonProps {
  fileName: string;
}

/**
 * Written into the Dem files page's history entry just before a replay opens, read when the page comes back: the demo
 * watched and its row's place on the screen, where the page puts the row again
 */
export interface IDemFilesReturnState extends IScreenPlace {
  /** The demo watched, marked when the page comes back */
  watched: string;
}
