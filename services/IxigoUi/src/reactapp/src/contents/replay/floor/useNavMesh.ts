import { useQuery, UseQueryResult } from "react-query";
import { UI_CONTEXT_PATH } from "../../../lib/constants/paths";
import { buildNavMesh, INavMesh } from "./navMesh";

export const NAVMESHES_BASE_PATH = `${UI_CONTEXT_PATH}/navmeshes`;

/** The page waits this long at most for the mesh index and the mesh, then draws circles: a mesh is never worth a page stuck on loading */
export const NAVMESH_TIMEOUT_MS = 10000;

/** fetch, given up (rejected) after `ms` */
const fetchWithin = async (url: string, ms: number): Promise<Response> => {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = window.setTimeout(() => controller?.abort(), ms);
  try {
    return await fetch(url, controller ? { signal: controller.signal } : undefined);
  } finally {
    window.clearTimeout(timer);
  }
};

/** One map's entry in public/navmeshes/navmeshes.json (written by tools/navmesh/extract-navmesh.ts) */
export interface INavMeshEntry {
  file: string;
  /** The Workshop item it is of; none for the game's own maps */
  workshop_id?: string;
}

export type INavMeshIndex = Record<string, INavMeshEntry>;

/**
 * The meshes the UI has, by the map name a demo's header gives (`<map>@<item>` for a second Workshop item with
 * the same map name, ADR-006). A missing or broken index means no mesh
 * at all, not an error: smokes and fires are then drawn as circles.
 */
export const useGetNavMeshIndex = (): UseQueryResult<INavMeshIndex, unknown> =>
  useQuery(
    "getNavMeshIndex",
    async () => {
      try {
        const resp = await fetchWithin(`${NAVMESHES_BASE_PATH}/navmeshes.json`, NAVMESH_TIMEOUT_MS);
        const json = resp.ok ? await within(resp.json(), NAVMESH_TIMEOUT_MS) : {};
        return typeof json === "object" && json !== null && !Array.isArray(json) ? (json as INavMeshIndex) : {};
      } catch {
        return {};
      }
    },
    { staleTime: Infinity, retry: false }
  );

/** The mesh in a file entry, or null without one; never fails (a broken file is null) */
export const useGetNavMesh = (entry: INavMeshEntry | undefined): UseQueryResult<INavMesh | null, unknown> =>
  useQuery(["getNavMesh", entry?.file], () => (entry ? fetchNavMesh(entry.file) : null), {
    enabled: entry !== undefined,
    staleTime: Infinity,
    retry: false,
  });

/** A file name of the index is a plain name (`de_lake@3070563536.json.gz` for a second item of a map): nothing that leaves the folder */
const SAFE_FILE = /^[A-Za-z0-9_.@-]+\.json(\.gz)?$/;

/**
 * Fetches and reads a mesh file: gzip as written by the tool, or already decompressed by a server that
 * sent it with a gzip encoding. Null when it is missing, not gzip and not JSON, or not a mesh.
 */
export const fetchNavMesh = async (file: string): Promise<INavMesh | null> => {
  if (!SAFE_FILE.test(file) || file.includes("..")) return null;
  try {
    const resp = await fetchWithin(`${NAVMESHES_BASE_PATH}/${file}`, NAVMESH_TIMEOUT_MS);
    if (!resp.ok) return null;
    // The body can hang too: the time limit covers it
    const bytes = new Uint8Array(await within(resp.arrayBuffer(), NAVMESH_TIMEOUT_MS));
    return readNavMesh(isGzip(bytes) ? await gunzip(bytes) : new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
};

/** The promise, or a rejection after `ms` */
const within = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      }
    );
  });

/** The mesh in a file's text, or null when it is not JSON or not a mesh */
export const readNavMesh = (text: string): INavMesh | null => {
  try {
    return buildNavMesh(JSON.parse(text));
  } catch {
    return null;
  }
};

/** The two bytes every gzip stream starts with */
export const isGzip = (bytes: Uint8Array): boolean => bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

const gunzip = (bytes: Uint8Array): Promise<string> =>
  new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
