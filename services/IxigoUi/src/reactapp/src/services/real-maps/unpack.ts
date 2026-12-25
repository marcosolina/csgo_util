/** One number of every vertex, packed: its bytes, a gzip by itself, how many a number has, and where each goes in the array: from the first, every so many */
export interface IPackedColumn {
  bytes: Uint8Array;
  width: number;
  from: number;
  of: number;
  scale: number;
}

type Numbers = { [index: number]: number };

/**
 * Undoes the builder's packing of some columns into their array: each number is its difference from the one before, the
 * low bytes of all of them first, then the next ones. It is sent to workers as text, so it may use nothing outside
 * itself, not even what the compiler puts there for newer ways of writing: only plain loops.
 */
export function unpack(out: Numbers, count: number, columns: IPackedColumn[]): void {
  for (let c = 0; c < columns.length; c++) {
    const column = columns[c];
    const bytes = column.bytes;
    const of = column.of;
    const scale = column.scale;
    const second = count;
    const third = count * 2;
    const fourth = count * 3;
    let value = 0;
    let at = column.from;
    if (column.width === 1) {
      for (let i = 0; i < count; i++, at += of) out[at] = value = (value + bytes[i]) & 255;
    } else if (column.width === 2) {
      for (let i = 0; i < count; i++, at += of) out[at] = value = (value + (bytes[i] | (bytes[second + i] << 8))) & 65535;
    } else if (scale === 1) {
      for (let i = 0; i < count; i++, at += of) out[at] = value = (value + (bytes[i] | (bytes[second + i] << 8) | (bytes[third + i] << 16) | (bytes[fourth + i] << 24))) | 0;
    } else {
      for (let i = 0; i < count; i++, at += of) {
        value = (value + (bytes[i] | (bytes[second + i] << 8) | (bytes[third + i] << 16) | (bytes[fourth + i] << 24))) | 0;
        out[at] = value * scale;
      }
    }
  }
}

export const ARRAYS = { Uint8Array, Int8Array, Uint16Array, Uint32Array, Float32Array };

/** An array to be filled, of one kind and length, by its columns */
export interface IPackedArray {
  kind: keyof typeof ARRAYS;
  length: number;
  count: number;
  columns: IPackedColumn[];
}

/** The bytes of a gzip; for workers too, so written as above */
export function unzip(bytes: Uint8Array): Promise<Uint8Array> {
  const plain = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(plain).arrayBuffer().then((buffer) => new Uint8Array(buffer));
}

/**
 * Fills an array from its packed columns, whose lengths are looked at: a file cut short would draw nonsense. For workers
 * too, where the two others are not known by the names they have here: it is given them.
 */
export function fill(make: new (length: number) => ArrayBufferView, array: IPackedArray, unzipOne: typeof unzip, unpackAll: typeof unpack): Promise<ArrayBufferView> {
  return Promise.all(array.columns.map((column) => unzipOne(column.bytes))).then((plain) => {
    const out = new make(array.length);
    const columns: IPackedColumn[] = [];
    for (let c = 0; c < plain.length; c++) {
      const column = array.columns[c];
      if (plain[c].length !== array.count * column.width) throw new Error("Real map: " + plain[c].length + " bytes of shape instead of " + array.count * column.width);
      columns.push({ bytes: plain[c], width: column.width, from: column.from, of: column.of, scale: column.scale });
    }
    unpackAll(out as unknown as Numbers, array.count, columns);
    return out;
  });
}

interface IUnpackers {
  unpack: (array: IPackedArray) => Promise<ArrayBufferView>;
  end: () => void;
}

/** Workers for this work alone, so that the page draws on meanwhile; the page itself where there are none */
export const unpackers = (howMany: number): IUnpackers => {
  if (typeof Worker === "undefined" || typeof URL.createObjectURL !== "function") return { unpack: (array) => fill(ARRAYS[array.kind], array, unzip, unpack), end: () => undefined };
  const text = `const unzip = ${unzip.toString()};
const unpack = ${unpack.toString()};
const fill = ${fill.toString()};
onmessage = (event) => {
  fill(self[event.data.kind], event.data, unzip, unpack).then((out) => postMessage({ out }, [out.buffer]), (error) => postMessage({ error: String(error) }));
};`;
  const address = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
  const free: Worker[] = Array.from({ length: howMany }, () => new Worker(address));
  const every = [...free];
  const waiting: ((worker: Worker) => void)[] = [];
  const give = (worker: Worker) => {
    const next = waiting.shift();
    if (next) next(worker);
    else free.push(worker);
  };
  return {
    unpack: async (array) => {
      const worker = free.pop() ?? (await new Promise<Worker>((resolve) => waiting.push(resolve)));
      try {
        return await new Promise<ArrayBufferView>((resolve, reject) => {
          worker.onmessage = ({ data }: MessageEvent<{ out?: ArrayBufferView; error?: string }>) => (data.out ? resolve(data.out) : reject(new Error(data.error)));
          worker.onerror = (event) => reject(new Error(event.message));
          worker.postMessage(array, array.columns.map(({ bytes }) => bytes.buffer as ArrayBuffer));
        });
      } finally {
        give(worker);
      }
    },
    end: () => {
      every.forEach((worker) => worker.terminate());
      URL.revokeObjectURL(address);
    },
  };
};
