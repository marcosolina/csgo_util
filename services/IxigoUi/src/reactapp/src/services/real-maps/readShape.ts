import { IRealMapHead, IRealNumbers, IRealShape } from "./realMapInterfaces";
import { ARRAYS, IPackedArray, unpackers } from "./unpack";

/** So many columns are unpacked at once; the browser's own threads unpack the pictures meanwhile */
const WORKERS = Math.min(8, Math.max(2, Math.floor((navigator.hardwareConcurrency || 4) / 2)));

/** The arrays, how many numbers a vertex has in each, and which columns of the builder's go there, how many of each name and from which number on */
const LAYOUT: Record<keyof IRealNumbers, { kind: keyof typeof ARRAYS; of: number; columns: Record<string, { from: number; count: number }> }> = {
  places: { kind: "Uint16Array", of: 4, columns: { position: { from: 0, count: 3 }, cut: { from: 3, count: 1 } } },
  normals: { kind: "Int8Array", of: 4, columns: { normal: { from: 0, count: 3 } } },
  uv: { kind: "Float32Array", of: 2, columns: { uv: { from: 0, count: 2 } } },
  light: { kind: "Uint16Array", of: 2, columns: { light: { from: 0, count: 2 } } },
  objects: { kind: "Uint8Array", of: 4, columns: { objectLight: { from: 0, count: 3 } } },
  tints: { kind: "Uint8Array", of: 4, columns: { tint: { from: 0, count: 3 } } },
  paints: { kind: "Uint8Array", of: 4, columns: { paint: { from: 0, count: 4 } } },
  blends: { kind: "Uint8Array", of: 4, columns: { blend: { from: 0, count: 4 } } },
  uvShared: { kind: "Float32Array", of: 2, columns: { uvShared: { from: 0, count: 2 } } },
};

/**
 * The numbers of the vertices and of the triangles out of the builder's file, in workers beside the page: a large map has
 * thirteen million vertices. `piece` gives so many bytes of the file from one on, once they have come: what is there is
 * unpacked while the rest is on its way.
 */
export const readShape = (head: IRealMapHead, piece: (at: number, size: number) => Promise<Uint8Array>): IRealShape => {
  const { vertices, columns, list, uvStep } = head;
  const beside = unpackers(WORKERS);
  /** Bytes of their own, which a worker can take over */
  const taken = async (at: number, size: number) => {
    const bytes = await piece(at, size);
    return bytes.length < bytes.buffer.byteLength ? bytes.slice() : bytes;
  };
  const fill = async (array: Omit<IPackedArray, "columns">, packed: (Omit<IPackedArray["columns"][0], "bytes"> & { at: number; size: number })[]) =>
    beside.unpack({ ...array, columns: await Promise.all(packed.map(async ({ at, size, ...column }) => ({ ...column, bytes: await taken(at, size) }))) });
  let end = 0;
  const places = columns.map((column) => ({ ...column, at: (end += column.packed) - column.packed }));
  const arrays = Object.entries(LAYOUT).map(([name, { kind, of, columns: wanted }]) => {
    const seen: Record<string, number> = {};
    const mine = places.flatMap(({ name: column, bytes: width, packed: size, at }) => {
      const place = wanted[column];
      const nth = seen[column] ?? 0;
      seen[column] = nth + 1;
      // A column this page does not know, of a newer builder, is passed over
      return place && nth < place.count ? [{ at, size, width, from: place.from + nth, of, scale: kind === "Float32Array" ? uvStep : 1 }] : [];
    });
    return [name, fill({ kind, length: vertices * of, count: vertices }, mine)] as const;
  });
  const indices = list.map(({ count, packed: size }) => fill({ kind: "Uint32Array", length: count, count }, [{ at: (end += size) - size, size, width: 4, from: 0, of: 1, scale: 1 }]));
  // Whoever draws the map is told of what fails; the workers go at the first failure, or when all is there
  Promise.all([...arrays.map(([, array]) => array), ...indices]).then(beside.end, beside.end);
  return { ...Object.fromEntries(arrays), indices } as unknown as IRealShape;
};
