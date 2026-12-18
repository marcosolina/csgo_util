import { UI_CONTEXT_PATH } from "../../lib/constants/paths";

/** The pages a Watch button opens a replay from; the replay's back button goes back there (IX-047) */
export type ReplayOrigin = "demFiles" | "stats" | "rounds";

/** The navigation's state on the replay's history entry */
export interface IReplayNavigationState {
  from: ReplayOrigin;
}

const ORIGINS: ReplayOrigin[] = ["demFiles", "stats", "rounds"];

/** The replay page's address of a demo, with a query string (`?round=7`) when given */
export const replayPath = (fileName: string, query = ""): string => `${UI_CONTEXT_PATH}/replay/${encodeURIComponent(fileName)}${query}`;

/** The page the replay was opened from, from its history entry's state; null when opened by a link, a new tab or a bookmark */
export const originOf = (state: unknown): ReplayOrigin | null => {
  const from = (state as Partial<IReplayNavigationState> | null)?.from;
  return ORIGINS.find((origin) => origin === from) ?? null;
};

/** The back button's text, by its key under `page.replay` */
export const BACK_LABEL: Record<ReplayOrigin, string> = {
  demFiles: "back",
  stats: "backStats",
  rounds: "backRounds",
};
