import { useQuery, UseQueryResult } from "react-query";
import { UI_CONTEXT_PATH } from "../../lib/constants/paths";
import { ICs2Map, ICs2MapList } from "./interfaces";

/** Where the list and the pictures are served from, under the UI's context path */
export const CS2_MAPS_PATH = "/maps/cs2";

/** The maps the CS2 server page offers; unlike the radars, a missing list is an error the page shows */
export const useGetCs2Maps = (): UseQueryResult<ICs2Map[], unknown> => {
  return useQuery(
    "getCs2Maps",
    async () => {
      const resp = await fetch(`${UI_CONTEXT_PATH}${CS2_MAPS_PATH}/maps.json`);
      if (!resp.ok) throw new Error(`maps.json answered ${resp.status}`);
      const list = (await resp.json()) as ICs2MapList;
      if (!Array.isArray(list.maps)) throw new Error("maps.json has no list of maps");
      return list.maps;
    },
    { staleTime: Infinity, retry: false }
  );
};
