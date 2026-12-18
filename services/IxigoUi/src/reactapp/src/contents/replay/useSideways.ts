import { useMediaQuery } from "@mui/material";

/**
 * A phone held sideways (IX-062): a window wider than tall and at most 500 px high. There the map is limited by the
 * height, so the controls go in a column beside it instead of under it; tablets and PCs are taller and keep the rows
 */
const SIDEWAYS_QUERY = "(orientation: landscape) and (max-height: 500px)";

/** Whether the replay page is shown on a phone held sideways; it changes as the phone turns */
export const useSideways = (): boolean => useMediaQuery(SIDEWAYS_QUERY, { noSsr: true });
