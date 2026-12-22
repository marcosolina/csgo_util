import { IReplayPlayer } from "../../../services/dem-manager";

/** For the tests: a player's tracks that only the panels read, empty (a replay that does not say) */
export const NO_PANEL_TRACKS: Pick<IReplayPlayer, "bullets" | "grenades" | "armor" | "helmet" | "kit" | "money" | "kills" | "deaths" | "assists"> = {
  bullets: [],
  grenades: [],
  armor: [],
  helmet: [],
  kit: [],
  money: [],
  kills: [],
  deaths: [],
  assists: [],
};
