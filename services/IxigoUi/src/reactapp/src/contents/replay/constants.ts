import { TEAM_CT, TEAM_T } from "../../services/dem-manager/replayInterfaces";

/** The team colours of the stats pages (MUI's dark primary blue for CT, orange for T) */
export const CT_COLOR = "#90caf9";
export const T_COLOR = "orange";

export const teamColor = (team: number): string => (team === TEAM_CT ? CT_COLOR : team === TEAM_T ? T_COLOR : "#bdbdbd");

export const SPEEDS = [0.5, 1, 2, 4, 8];

export const LANG_BASE_PATH = "page.replay";

/** The replay page's toasts, at the top: at the bottom they would cover the round buttons */
export const REPLAY_TOAST_ANCHOR = { vertical: "top", horizontal: "center" } as const;
