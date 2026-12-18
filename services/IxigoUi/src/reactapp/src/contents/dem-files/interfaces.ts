import { IRestFileInfo } from "../../services/dem-manager";

export interface IGamingNight {
  date: string;
  mapsPlayed: IRestFileInfo[];
}

export interface IDownloadDemFileButtonProps {
  fileName: string;
}

/** Written into the Dem files page's history entry just before a replay opens, read when the page comes back */
export interface IDemFilesReturnState {
  /** The demo watched, marked when the page comes back */
  watched: string;
  /** Its row's distance from the top of the window, in CSS pixels: the page puts the row there again */
  top: number;
}
