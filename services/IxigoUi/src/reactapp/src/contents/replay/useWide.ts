import { useMediaQuery } from "@mui/material";

/** Room for a team's panel on each side of the map; narrower, the players are in small cards under it */
const WIDE_QUERY = "(min-width: 1200px)";

/** Whether the players' panels sit beside the map (a PC); it changes with the window */
export const useWide = (): boolean => useMediaQuery(WIDE_QUERY, { noSsr: true });
