import { IRestFileInfo } from "../../services/dem-manager";
import { IDemFilesReturnState, IGamingNight } from "./interfaces";

/** The address's parameter that holds the open night: `/demfiles?night=2026-12-14` */
export const NIGHT_PARAM = "night";

/** The game nights of the list, newest first */
export const nightsOf = (files: Record<string, IRestFileInfo[]> | undefined): IGamingNight[] =>
  Object.entries(files ?? {})
    .map(([date, mapsPlayed]) => ({ date, mapsPlayed }))
    .sort((a, b) => b.date.localeCompare(a.date));

const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** What the page wrote into its history entry before a replay opened, if it is that; null otherwise */
export const returnStateOf = (state: unknown): IDemFilesReturnState | null => {
  const candidate = state as Partial<IDemFilesReturnState> | null;
  return typeof candidate?.watched === "string" && isFiniteNumber(candidate.top) && isFiniteNumber(candidate.windowHeight)
    ? { watched: candidate.watched, top: candidate.top, windowHeight: candidate.windowHeight }
    : null;
};
