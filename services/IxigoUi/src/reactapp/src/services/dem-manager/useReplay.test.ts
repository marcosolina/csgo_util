import { fetchReplay, pollDelay, readReplay } from "./useReplay";
import { REPLAY_FORMAT_UNKNOWN, ReplayError } from "./replayInterfaces";

const replayJson = (values: object = {}) =>
  JSON.stringify({
    format: 2,
    demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
    sampleEvery: 8,
    firstTick: 1000,
    frameCount: 2,
    rounds: [],
    players: [{ id: 1, name: "p", steamId: "0", isBot: true, x: [0, 0], y: [0, 0], z: [0, 0], yaw: [0, 0], pitch: [0, 0], health: [100, 100], alive: [1, 1], team: [3, 3], weapon: [7, 7] }],
    shots: [{ tick: 1000, player: 0, item: 7, yaw: 0, pitch: 0 }],
    hits: [],
    kills: [],
    ...values,
  });

/** A fetch answer as fetchReplay reads it; the gzip body is faked with a decompression that passes the text through */
const answer = (status: number, contentType: string, body: string | object | null = null) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: { get: (name: string) => (name === "Content-Type" ? contentType : null) },
  body: typeof body === "string" ? { pipeThrough: () => body } : null,
  json: () => (body !== null && typeof body === "object" ? Promise.resolve(body) : Promise.reject(new Error("no json"))),
});

const globals = global as unknown as Record<string, unknown>;

beforeAll(() => {
  globals.DecompressionStream = class {};
  globals.Response = class {
    constructor(private readonly text_: string) {}
    text() {
      return Promise.resolve(this.text_);
    }
  };
});

const answerWith = (resp: ReturnType<typeof answer>) => {
  globals.fetch = jest.fn().mockResolvedValue(resp);
};

const errorOf = async (promise: Promise<unknown>): Promise<ReplayError> => {
  try {
    await promise;
  } catch (e) {
    return e as ReplayError;
  }
  throw new Error("no error");
};

describe("fetchReplay", () => {
  it("202 and 503 mean the replay is being prepared", async () => {
    answerWith(answer(202, "application/json"));
    await expect(fetchReplay("auto-x.dem")).resolves.toEqual({ status: "building" });
    answerWith(answer(503, "application/json", { error_code: "DEM0013" }));
    await expect(fetchReplay("auto-x.dem")).resolves.toEqual({ status: "building" });
  });

  it("a 200 that is not gzip is the gateway without a route yet: ask again", async () => {
    answerWith(answer(200, "text/plain", ""));
    await expect(fetchReplay("auto-x.dem")).resolves.toEqual({ status: "building" });
  });

  it("a 200 gzip answer is the replay", async () => {
    answerWith(answer(200, "application/gzip", replayJson()));
    const result = await fetchReplay("auto-x.dem");
    expect(result.status).toBe("ready");
    expect(result.status === "ready" && result.replay.shots).toHaveLength(1);
  });

  it("refusals keep their status and error code", async () => {
    answerWith(answer(404, "application/json", { error_code: "DEM0009" }));
    expect(await errorOf(fetchReplay("auto-x.dem"))).toMatchObject({ httpStatus: 404, errorCode: "DEM0009" });
    for (const code of ["DEM0008", "DEM0011", "DEM0012"]) {
      answerWith(answer(422, "application/json", { error_code: code }));
      expect(await errorOf(fetchReplay("auto-x.dem"))).toMatchObject({ httpStatus: 422, errorCode: code });
    }
    answerWith(answer(500, "text/html", null));
    expect(await errorOf(fetchReplay("auto-x.dem"))).toMatchObject({ httpStatus: 500, errorCode: undefined });
  });

  it("a format this page does not know is refused", async () => {
    answerWith(answer(200, "application/gzip", replayJson({ format: 1 })));
    expect(await errorOf(fetchReplay("auto-x.dem"))).toMatchObject({ httpStatus: 200, errorCode: REPLAY_FORMAT_UNKNOWN });
  });

  it("asks for the file name encoded", async () => {
    answerWith(answer(202, "application/json"));
    await fetchReplay("auto a+b.dem");
    expect((globals.fetch as jest.Mock).mock.calls[0][0]).toMatch(/\/auto%20a%2Bb\.dem$/);
  });
});

describe("readReplay", () => {
  it("treats a layer the server does not send yet as empty", () => {
    const replay = readReplay(replayJson({ shots: undefined, hits: undefined, kills: undefined, players: [{ id: 1, name: "p", steamId: "0", isBot: true, x: [0, 0], y: [0, 0], z: [0, 0], yaw: [0, 0], pitch: [0, 0], health: [100, 100], alive: [1, 1], team: [3, 3] }] }), 200);
    expect(replay.shots).toEqual([]);
    expect(replay.hits).toEqual([]);
    expect(replay.kills).toEqual([]);
    expect(replay.players[0].weapon).toEqual([null, null]);
  });

  it("treats a replay without the Workshop item as having none", () => {
    const json = JSON.parse(replayJson({}));
    delete json.demo.addons;
    expect(readReplay(JSON.stringify(json), 200).demo.addons).toBeNull();
    json.demo.addons = "3070563536";
    expect(readReplay(JSON.stringify(json), 200).demo.addons).toBe("3070563536");
  });
});

describe("asking for a replay that is being built", () => {
  it("is done every 0.3 s for about 10 s, then every 1.5 s", () => {
    expect([1, 5, 32].map(pollDelay)).toEqual([300, 300, 300]);
    expect([33, 100].map(pollDelay)).toEqual([1500, 1500]);
  });
});
