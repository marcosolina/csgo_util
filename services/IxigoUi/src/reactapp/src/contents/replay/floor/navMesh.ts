/**
 * A map's navigation mesh: the walkable floor the game's bots use, which the viewer spreads smokes and
 * fires over (ADR-005). The file is public/navmeshes/<map>.json.gz, written by
 * tools/navmesh/extract-navmesh.ts; its shape is documented in tools/navmesh/README.md.
 */

/** The shape of the file this code reads; a file of another shape is refused */
export const NAV_MESH_FORMAT = 1;

/** public/navmeshes/<map>.json.gz once decompressed and parsed */
export interface INavMeshFile {
  /** The shape of the file: NAV_MESH_FORMAT */
  format: number;
  /** The map name a demo's header gives */
  map: string;
  /** x, y, z of every corner, flat, in whole game units: corner k is at [3k], [3k + 1], [3k + 2] */
  vertices: number[];
  /** Each area (a convex floor polygon, 3 or more corners) as indexes into the corners */
  areas: number[][];
  /**
   * For each area, the areas it leads to, one way as the game stores them: an area links to the areas a
   * player can walk or drop into from it, so a drop-down off a ledge is a link from the top area only
   */
  links: number[][];
}

/** One area ready for the geometry */
export interface INavArea {
  /** Corner coordinates, in the file's order */
  xs: number[];
  ys: number[];
  zs: number[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  /** Areas linked to this one either way (the file's links, then the areas that link here), in a fixed order */
  neighbours: number[];
  neighbourSet: Set<number>;
}

/** A mesh ready for the spread */
export interface INavMesh {
  map: string;
  areas: INavArea[];
  /** Area indexes by square of NAV_GRID_SIZE units (key from navGridKey), in area order */
  grid: Map<number, number[]>;
}

/** The side of the lookup grid's squares, in game units */
export const NAV_GRID_SIZE = 256;

/** Key of the grid square (gx, gy); unique while |gy| stays under 50,000 squares */
export const navGridKey = (gx: number, gy: number): number => gx * 100003 + gy;

/** The area indexes whose bounding box touches the grid square holding (x, y) */
export const areasNear = (mesh: INavMesh, x: number, y: number): number[] =>
  mesh.grid.get(navGridKey(Math.floor(x / NAV_GRID_SIZE), Math.floor(y / NAV_GRID_SIZE))) ?? [];

/** No corner of a real map is farther from the origin than this, in game units */
const MAX_COORDINATE = 65536;
/** No area of a real mesh is wider than this (the largest on the development PC spans 775 units): a file with one is broken */
const MAX_AREA_SPAN = 4096;

const isIndex = (value: unknown, count: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value < count;

/**
 * Turns the parsed file into a mesh ready for the spread. Returns null for anything that is not a mesh
 * of this shape (another format, missing or empty areas, a corner that is not a number, an area wider
 * than 4096 units, an index out of range): the viewer then draws circles, never throws.
 */
export const buildNavMesh = (json: unknown): INavMesh | null => {
  try {
    return build(json);
  } catch {
    return null;
  }
};

const build = (json: unknown): INavMesh | null => {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const file = json as Partial<INavMeshFile>;
  const { vertices, areas: polygons, links } = file;
  if (file.format !== NAV_MESH_FORMAT || typeof file.map !== "string") return null;
  if (!Array.isArray(vertices) || vertices.length === 0 || vertices.length % 3 !== 0) return null;
  for (let i = 0; i < vertices.length; i++) {
    const v = vertices[i];
    // Maps span at most 32,768 units each way; a far corner would also make the grid loops endless
    if (typeof v !== "number" || !(Math.abs(v) <= MAX_COORDINATE)) return null;
  }
  if (!Array.isArray(polygons) || polygons.length === 0) return null;
  if (!Array.isArray(links) || links.length !== polygons.length) return null;
  const vertexCount = vertices.length / 3;
  const areaCount = polygons.length;

  const areas: INavArea[] = [];
  for (let i = 0; i < areaCount; i++) {
    const polygon = polygons[i];
    if (!Array.isArray(polygon) || polygon.length < 3) return null;
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (let k = 0; k < polygon.length; k++) {
      const v = polygon[k];
      if (!isIndex(v, vertexCount)) return null;
      xs.push(vertices[v * 3]);
      ys.push(vertices[v * 3 + 1]);
      zs.push(vertices[v * 3 + 2]);
    }
    const own = links[i];
    if (!Array.isArray(own)) return null;
    const neighbours: number[] = [];
    const neighbourSet = new Set<number>();
    for (let k = 0; k < own.length; k++) {
      const j = own[k];
      if (!isIndex(j, areaCount)) return null;
      if (!neighbourSet.has(j)) {
        neighbourSet.add(j);
        neighbours.push(j);
      }
    }
    if (Math.max(...xs) - Math.min(...xs) > MAX_AREA_SPAN || Math.max(...ys) - Math.min(...ys) > MAX_AREA_SPAN) return null;
    areas.push({
      xs,
      ys,
      zs,
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
      neighbours,
      neighbourSet,
    });
  }
  // The links one way are made two way (a smoke flows both ways through a doorway); only the move rules
  // of the spread treat a drop-down differently, and they only ask whether two areas are linked
  for (let a = 0; a < areaCount; a++) {
    const own = areas[a].neighbours;
    const count = own.length;
    for (let k = 0; k < count; k++) {
      const other = areas[own[k]];
      if (!other.neighbourSet.has(a)) {
        other.neighbourSet.add(a);
        other.neighbours.push(a);
      }
    }
  }

  const grid = new Map<number, number[]>();
  for (let i = 0; i < areaCount; i++) {
    const a = areas[i];
    for (let gx = Math.floor(a.minX / NAV_GRID_SIZE); gx <= Math.floor(a.maxX / NAV_GRID_SIZE); gx++) {
      for (let gy = Math.floor(a.minY / NAV_GRID_SIZE); gy <= Math.floor(a.maxY / NAV_GRID_SIZE); gy++) {
        const key = navGridKey(gx, gy);
        const list = grid.get(key);
        if (list) list.push(i);
        else grid.set(key, [i]);
      }
    }
  }
  return { map: file.map, areas, grid };
};
