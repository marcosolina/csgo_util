import { CS2_MAPS_PATH, ICs2Map } from "../../services/cs2-maps";

/** The console command that loads a map on the game server: a Workshop item by its id, an official map by name */
export const mapCommand = (map: ICs2Map): string => (map.workshop_id ? `host_workshop_map ${map.workshop_id}` : `map ${map.map}`);

/** Whether a command is one of the map tiles' (a map change answers with text nobody needs to read) */
export const isMapCommand = (command?: string): boolean => /^(map|host_workshop_map) /.test(command ?? "");

/** The picture's path under the UI's context path, as RconCommand expects it */
export const mapPicture = (map: ICs2Map): string => `${CS2_MAPS_PATH}/${map.picture}`;

/** By name as people read it (case ignored), then by map name; the list comes sorted, this keeps it so */
export const sortMaps = (maps: ICs2Map[]): ICs2Map[] =>
  [...maps].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }) || a.map.localeCompare(b.map));
