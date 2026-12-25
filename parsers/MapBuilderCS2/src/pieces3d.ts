// What the map's own list of objects says of each piece that the glTF does not: its tint, and which of its
// coordinates place it on the light picture.

import { listAt, parseKv3, type Kv } from "./kv3.ts";

export type Colour = [number, number, number];
export const WHITE: Colour = [1, 1, 1];

/** A piece's tint, 0 to 1 a channel, by the glTF node's name */
export type Tints = Map<string, Colour>;

/**
 * Reads the tints of a world node: of the objects that stand alone, and of those the compiler put together (its
 * "aggregates"), whose pieces the glTF names <model>_fragment<n>, counted from 1 in the order of this list.
 */
export function readTints(text: string): Tints {
  const node = parseKv3(text);
  const tints: Tints = new Map();
  const keep = (name: string, tint: Kv | undefined, whole: number) => {
    if (!Array.isArray(tint)) return;
    const [r, g, b] = tint.map((v) => Number(v) / whole);
    // Older maps have black where they mean no tint: nobody tints a thing black
    if (r + g + b > 0 && (r !== 1 || g !== 1 || b !== 1)) tints.set(name, [r, g, b]);
  };
  for (const object of listAt(node, "m_sceneObjects")) {
    const { m_renderableModel, m_vTintColor } = object as { [key: string]: Kv };
    const name = modelName(m_renderableModel);
    // Two objects of one model with different tints cannot be told apart by name: the first one's counts
    if (name && !tints.has(name)) keep(name, m_vTintColor, 1);
  }
  for (const aggregate of listAt(node, "m_aggregateSceneObjects")) {
    const name = modelName((aggregate as { [key: string]: Kv }).m_renderableModel);
    if (name) nearest(aggregate).forEach((mesh, i) => keep(`${name}_fragment${i + 1}`, mesh.m_vTintColor, 255));
  }
  return tints;
}


/** The pieces of an aggregate as seen from near: some come again, simpler, for farther away, and the glTF leaves those out */
const nearest = (aggregate: Kv) =>
  (listAt(aggregate, "m_aggregateMeshes") as { [key: string]: Kv }[]).filter(({ m_nLODGroupMask }) => !m_nLODGroupMask || (Number(m_nLODGroupMask) & 1) === 1);

const modelName = (model: Kv | undefined) => (typeof model === "string" ? /([^/]+)\.vmdl$/.exec(model)?.[1] : undefined);

/** The texture coordinates that place a vertex on the light picture have this number, whatever the map's age */
const LIGHT_COORDINATES = 3;

/**
 * How many texture coordinates come before those of the light picture, by model; no entry for a model that has none.
 * Read from the layouts Source 2 Viewer prints, where the fields are in the order the glTF counts them.
 */
export function readLightLayouts(text: string): Map<string, Set<number>> {
  const found = new Map<string, Set<number>>();
  let model = "";
  let before = 0;
  let isCoordinates = false;
  for (const line of text.split(/\r?\n/)) {
    const file = /^\[\d+\/\d+\] .*?([^/]+)\.vmdl_c$/.exec(line);
    if (file) model = file[1];
    // A model's buffers are one after another; one vertex has something of each, so the count goes on through them.
    // Newer maps have the list in the settings' text, older ones as "Vertex buffers:"
    else if (/^\s*(m_vertexBuffers =|Vertex buffers:)/.test(line)) before = 0;
    else if (/SemanticName = /.test(line)) isCoordinates = /= "?texcoord"?$/i.test(line.trim());
    else if (isCoordinates && /SemanticIndex = /.test(line)) {
      const index = Number(/= (\d+)/.exec(line)?.[1]);
      if (index === LIGHT_COORDINATES) found.set(model, (found.get(model) ?? new Set()).add(before));
      else if (index < LIGHT_COORDINATES) before++;
    }
  }
  return found;
}
