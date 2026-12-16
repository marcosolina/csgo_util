import { useMemo } from "react";
import { IUseCs2ServerContentResult } from ".";
import { useGetCs2Maps } from "../../services/cs2-maps";
import { sortMaps } from "./cs2Maps";

/** The maps of public/maps/cs2/maps.json, written by tools/maps/extract-maps.ts (ADR-007), sorted by name */
export const useCs2ServerContent = (): IUseCs2ServerContentResult => {
  const query = useGetCs2Maps();
  const maps = useMemo(() => sortMaps(query.data ?? []), [query.data]);
  return { maps, isLoading: query.isLoading || query.isIdle, isError: query.isError };
};
