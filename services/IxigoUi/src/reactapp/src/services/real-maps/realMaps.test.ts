import { gunzipSync, gzipSync } from "zlib";
import { fetchRealMap, fetchRealMapState, RealMapAway } from "./fetchRealMap";
import { inTurn } from "./inTurn";
import { readShape } from "./readShape";
import { IRealMapHead } from "./realMapInterfaces";
import { slices } from "./slices";

const globals = globalThis as unknown as { fetch: unknown };
const answers = (status: number, body: unknown) => {
  globals.fetch = jest.fn().mockResolvedValue({ status, ok: status >= 200 && status < 300, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) });
};

describe("where a real map stands", () => {
  const before = globals.fetch;
  afterEach(() => (globals.fetch = before));

  it("is ready, by the stamp of its version, or on its way", async () => {
    answers(200, { state: "READY", stamp: "1-2-3", step: null });
    await expect(fetchRealMapState("de_lake@3219506727")).resolves.toEqual({ status: "ready", stamp: "1-2-3", sizes: {} });
    expect((globals.fetch as jest.Mock).mock.calls[0][0]).toMatch(/\/real-maps\/de_lake%403219506727$/);
    for (const [state, status] of [["WAITING", "waiting"], ["WAITING_FOR_PLAYERS", "players"], ["MAKING", "making"]]) {
      answers(202, { state, stamp: null, step: "the light" });
      await expect(fetchRealMapState("de_nuke")).resolves.toEqual({ status, step: "the light" });
    }
  });

  it("is nowhere when the game server lacks the map or it could not be made", async () => {
    for (const status of [400, 404, 422]) {
      answers(status, {});
      await expect(fetchRealMapState("de_nuke")).resolves.toEqual({ status: "none" });
    }
  });

  it("is asked again when dem-manager or the game's files are away", async () => {
    answers(503, {});
    await expect(fetchRealMapState("de_nuke")).rejects.toThrow("503");
    // The gateway's answer while dem-manager restarts
    answers(200, "");
    await expect(fetchRealMapState("de_nuke")).rejects.toThrow("no answer");
  });
});

describe("a map's shape", () => {
  // The browser's own are not in the tests' one
  const browser = globalThis as unknown as Record<string, unknown>;
  const before = { Response: browser.Response, Blob: browser.Blob, DecompressionStream: browser.DecompressionStream };
  beforeAll(() => {
    browser.Blob = class {
      constructor(private readonly pieces: Uint8Array[]) {}
      stream = () => ({ pipeThrough: () => gunzipSync(this.pieces[0]) });
    };
    browser.DecompressionStream = class {};
    browser.Response = class {
      constructor(private readonly plain: Uint8Array) {}
      arrayBuffer = async () => Uint8Array.from(this.plain).buffer;
    };
  });
  afterAll(() => Object.assign(browser, before));

  const two = (a: number, b: number) => [a & 255, (b - a) & 255, (a >> 8) & 255, ((b - a) >> 8) & 255];
  const four = (a: number, b: number) => [0, 1, 2, 3].flatMap((k) => [(a >> (8 * k)) & 255, ((b - a) >> (8 * k)) & 255]);
  const corners = (...all: number[]) => [0, 1, 2, 3].flatMap((k) => all.map((v, i) => ((v - (all[i - 1] ?? 0)) >> (8 * k)) & 255));
  /** Two vertices, and the corners in two pieces, as the builder packs them */
  const columns: [string, number, number[]][] = [
    ["position", 2, two(1, 2)],
    ["position", 2, two(300, 200)],
    ["position", 2, two(65535, 0)],
    ["cut", 2, two(7, 7)],
    ["light", 2, two(65535, 10)],
    ["light", 2, two(0, 20)],
    ["normal", 1, [127, 2]],
    ["somethingNewer", 1, [9, 9]],
    ["uv", 4, four(-6, 8)],
    ["blend", 1, [128, 5]],
  ];
  const zipped = (bytes: number[]) => Uint8Array.from(gzipSync(Uint8Array.from(bytes)));
  const packed = columns.map(([, , bytes]) => zipped(bytes));
  const list = [corners(0, 1, 1), corners(1, 0, 1)].map(zipped);
  const head = { vertices: 2, indices: 6, uvStep: 0.25, columns: columns.map(([name, bytes], i) => ({ name, bytes, packed: packed[i].length })), list: list.map((piece) => ({ count: 3, packed: piece.length })) } as unknown as IRealMapHead;
  const file = Uint8Array.from([...packed, ...list].flatMap((piece) => Array.from(piece)));
  const piece = async (at: number, size: number) => file.subarray(at, at + size);

  it("is read back, what this page does not know passed over", async () => {
    const shape = readShape(head, piece);
    expect(Array.from(await shape.places)).toEqual([1, 300, 65535, 7, 2, 200, 0, 7]);
    expect(Array.from(await shape.light)).toEqual([65535, 0, 10, 20]);
    expect([(await shape.normals)[0], (await shape.normals)[4]]).toEqual([127, -127]);
    expect([(await shape.uv)[0], (await shape.uv)[2]]).toEqual([-1.5, 2]);
    expect([(await shape.blends)[0], (await shape.blends)[4]]).toEqual([128, 133]);
    expect((await Promise.all(shape.indices)).map((some) => Array.from(some))).toEqual([[0, 1, 1], [1, 0, 1]]);
  });

  it("is refused when a column is short", async () => {
    await expect(readShape({ ...head, vertices: 3 } as IRealMapHead, piece).places).rejects.toThrow("bytes of shape");
  });
});

describe("work in slices", () => {
  it("lets the page draw only when it has taken its share", async () => {
    let now = 0;
    const clock = jest.spyOn(performance, "now").mockImplementation(() => now);
    const frames = jest.spyOn(window, "requestAnimationFrame").mockImplementation((done) => {
      window.setTimeout(() => done(0));
      return 1;
    });
    const pause = slices(() => 2);
    now = 10;
    await pause();
    expect(frames).not.toHaveBeenCalled();
    now = 15;
    await pause();
    expect(frames).toHaveBeenCalledTimes(1);
    now = 20;
    await pause();
    expect(frames).toHaveBeenCalledTimes(1);
    frames.mockRestore();
    clock.mockRestore();
  });
});

describe("work in turn", () => {
  it("is begun in its order, only so many at once, also after one that fails", async () => {
    const begun: number[] = [];
    const ends: (() => void)[] = [];
    const turn = inTurn(2);
    const all = [0, 1, 2, 3].map((i) =>
      turn(() => {
        begun.push(i);
        return new Promise<number>((resolve, reject) => (ends[i] = () => (i === 0 ? reject(new Error("no")) : resolve(i))));
      })
    );
    const failed = all[0].catch((error: Error) => error.message);
    expect(begun).toEqual([0, 1]);
    ends[0]();
    expect(await failed).toBe("no");
    await Promise.resolve();
    expect(begun).toEqual([0, 1, 2]);
    ends[1]();
    ends[2]();
    await all[2];
    await Promise.resolve();
    ends[3]();
    await expect(Promise.all(all.slice(1))).resolves.toEqual([1, 2, 3]);
  });
});

describe("a map's files", () => {
  it("that did not come are told from a map that cannot be drawn, and nothing more is asked for", async () => {
    const asked: string[] = [];
    let signal: AbortSignal | undefined;
    global.fetch = jest.fn(async (address: string, init?: RequestInit) => {
      asked.push(address);
      signal = init?.signal ?? signal;
      if (!address.includes("?")) return { ok: true, status: 200, text: async () => JSON.stringify({ state: "READY", stamp: "2-1", sizes: { "shape.bin.gz": 5e6, "pictures.bin": 9e6 } }) };
      return { ok: false, status: 404 };
    }) as unknown as typeof fetch;
    await expect(fetchRealMap("de_nuke")).rejects.toBeInstanceOf(RealMapAway);
    expect(asked).toHaveLength(2);
    expect(asked[1]).toMatch(/de_nuke\/map\.json\?v=2-1$/);
    expect(signal?.aborted).toBe(true);
  });
});
