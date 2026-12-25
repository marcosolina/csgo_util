import { IReplay, IReplayDemo } from "../../services/dem-manager";
import { IRadar } from "../../services/radars";

/**
 * The keys of a replay's map in radars.json and navmeshes.json, most specific first (ADR-006): `<map>@<id>` for
 * each Workshop id in the header's `addons` (the item the server loaded), then `<map>`. The item is not always
 * the map's own (official maps were played with another item loaded): then only `<map>` is in the indexes.
 */
export const mapKeys = (demo: Pick<IReplayDemo, "map" | "addons">): string[] => {
  const ids = (demo.addons ?? "").split(/[\s,;]+/).filter((id) => /^\d+$/.test(id));
  return [...ids.map((id) => `${demo.map}@${id}`), demo.map];
};

/** The first of the replay's keys the index has, or undefined */
export const keyFor = (index: Record<string, unknown> | undefined, demo: Pick<IReplayDemo, "map" | "addons">): string | undefined =>
  index ? mapKeys(demo).find((k) => Object.prototype.hasOwnProperty.call(index, k)) : undefined;

/** The entry of the first of the replay's keys the index has, or undefined */
export const entryFor = <T,>(index: Record<string, T> | undefined, demo: Pick<IReplayDemo, "map" | "addons">): T | undefined => {
  const key = keyFor(index, demo);
  return key === undefined || !index ? undefined : index[key];
};

/** More positions than this outside the radar's picture, and the radar is not this game's map */
export const RADAR_MAX_OUTSIDE = 0.05;
/** One position a second for each player is plenty to tell */
const SAMPLE_FRAMES = 8;

/**
 * Whether the radar is this game's map: at most 5% of the living players' positions (one a second) fall
 * outside its picture. A map republished in other coordinates, or an old version of a map that moved,
 * fails it; the walked area is then drawn instead of a wrong map. A replay with no position fits.
 */
export const radarFits = (replay: Pick<IReplay, "players" | "frameCount">, radar: Pick<IRadar, "pos_x" | "pos_y" | "scale" | "width" | "height">): boolean => {
  let total = 0;
  let outside = 0;
  for (const player of replay.players) {
    for (let f = 0; f < replay.frameCount; f += SAMPLE_FRAMES) {
      const x = player.x[f];
      const y = player.y[f];
      if (!player.alive[f] || x === null || x === undefined || y === null || y === undefined) continue;
      const px = (x - radar.pos_x) / radar.scale;
      const py = (radar.pos_y - y) / radar.scale;
      total++;
      if (!(px >= 0 && py >= 0 && px < radar.width && py < radar.height)) outside++;
    }
  }
  return total === 0 || outside / total <= RADAR_MAX_OUTSIDE;
};

/** The map's name for dem-manager, which makes its real walls (IX-129): with its Workshop item, when the UI's mesh of it is an item's; null without a mesh, since the 3D view needs one */
export const realMapName = (demo: Pick<IReplayDemo, "map"> | undefined, navMesh: { workshop_id?: string } | undefined): string | null =>
  demo && navMesh ? `${demo.map}${navMesh.workshop_id ? `@${navMesh.workshop_id}` : ""}` : null;

export interface IMapChoice<M> {
  /** The radar to draw; null means the walked area */
  radar: IRadar | null;
  /** Its key in radars.json (`<map>@<item>` or `<map>`), what the test hook reports; null with no radar */
  radarKey: string | null;
  /** The UI has a radar for the map, but the players' positions fall outside it */
  radarMismatch: boolean;
  /** The mesh entry to load; undefined while it cannot be known yet, or when there is none */
  navMeshEntry: M | undefined;
}

/**
 * What the replay page draws the game on: the radar of the replay's entry (ADR-006) unless the players fall
 * outside it, and the mesh of the replay's entry. The mesh is known only once the radars are, because the mesh
 * of a radar that does not fit is not this game's floor either; without a radar the mesh is still used.
 */
export const chooseMap = <M,>(
  replay: Pick<IReplay, "demo" | "players" | "frameCount"> | null,
  radars: Record<string, IRadar> | undefined,
  radarsLoading: boolean,
  navMeshes: Record<string, M> | undefined
): IMapChoice<M> => {
  if (!replay) return { radar: null, radarKey: null, radarMismatch: false, navMeshEntry: undefined };
  const key = keyFor(radars, replay.demo);
  const entry = key !== undefined && radars ? radars[key] : null;
  const radarMismatch = entry !== null && !radarFits(replay, entry);
  const navMeshEntry = navMeshes && !radarsLoading && !radarMismatch ? entryFor(navMeshes, replay.demo) : undefined;
  return radarMismatch || entry === null
    ? { radar: null, radarKey: null, radarMismatch, navMeshEntry }
    : { radar: entry, radarKey: key ?? null, radarMismatch, navMeshEntry };
};
