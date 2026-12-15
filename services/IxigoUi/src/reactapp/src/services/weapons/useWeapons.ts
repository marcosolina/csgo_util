import { useQuery, UseQueryResult } from "react-query";
import { UI_CONTEXT_PATH } from "../../lib/constants/paths";
import { IWeapons } from "./interfaces";

export const WEAPONS_BASE_PATH = `${UI_CONTEXT_PATH}/weapons`;

/** The file's content if it has the expected shape, else null (no icons rather than a broken draw loop) */
export const asWeapons = (json: unknown): IWeapons | null => {
  const weapons = json as IWeapons | null;
  const isObject = (value: unknown) => typeof value === "object" && value !== null && !Array.isArray(value);
  return isObject(weapons) && isObject(weapons?.items) && isObject(weapons?.icons) ? weapons : null;
};

/**
 * The weapon icons the UI has (public/weapons/weapons.json). A missing or broken file means no icons,
 * not an error: the replay is drawn without them.
 */
export const useGetWeapons = (): UseQueryResult<IWeapons | null, unknown> => {
  return useQuery(
    "getWeapons",
    async () => {
      try {
        const resp = await fetch(`${WEAPONS_BASE_PATH}/weapons.json`);
        return resp.ok ? asWeapons(await resp.json()) : null;
      } catch {
        return null;
      }
    },
    { staleTime: Infinity, retry: false }
  );
};
