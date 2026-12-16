import { useQuery, UseQueryResult } from "react-query";
import { UI_CONTEXT_PATH } from "../../lib/constants/paths";
import { IRadars } from "./interfaces";

export const RADARS_BASE_PATH = `${UI_CONTEXT_PATH}/radars`;

/**
 * The radars the UI has (public/radars/radars.json, written by tools/radars/extract-radars.ts), by the map name a
 * demo's header gives, or `<map>@<item>` for a second Workshop item with the same map name (ADR-006). A missing
 * file means no radar at all, not an error.
 */
export const useGetRadars = (): UseQueryResult<IRadars, unknown> => {
  return useQuery(
    "getRadars",
    async () => {
      const resp = await fetch(`${RADARS_BASE_PATH}/radars.json`);
      return resp.ok ? ((await resp.json()) as IRadars) : {};
    },
    { staleTime: Infinity, retry: false }
  );
};
