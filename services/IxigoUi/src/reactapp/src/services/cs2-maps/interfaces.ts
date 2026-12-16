/**
 * One map of the CS2 server page (public/maps/cs2/maps.json, written by tools/maps/extract-maps.ts, ADR-007):
 * loaded with `host_workshop_map <workshop_id>` when it has one, else with `map <map>`
 */
export interface ICs2Map {
  name: string;
  map: string;
  workshop_id?: string;
  /** The picture's file name in public/maps/cs2/ */
  picture: string;
}

export interface ICs2MapList {
  maps: ICs2Map[];
}
