import { REPLAY_FORMAT_UNKNOWN, ReplayError } from "../../services/dem-manager/replayInterfaces";
import { IReplayPageInputs, MAP_WAIT_MS, replayPageState } from "./pageState";

const inputs = (values: Partial<IReplayPageInputs>): IReplayPageInputs => ({
  showError: false,
  error: null,
  building: false,
  gaveUp: false,
  replayReady: false,
  mapReady: false,
  mapWaitOver: false,
  ...values,
});

describe("replayPageState", () => {
  it("tells the errors apart", () => {
    const failed = (status: number, code?: string) => replayPageState(inputs({ showError: true, error: new ReplayError(status, code) }));
    expect(failed(404, "DEM0009")).toBe("notFound");
    expect(failed(400, "DEM0010")).toBe("notFound");
    expect(failed(422, "DEM0011")).toBe("notCs2");
    expect(failed(422, "DEM0012")).toBe("buildFailed");
    expect(failed(422, "DEM0008")).toBe("buildFailed");
    expect(failed(200, REPLAY_FORMAT_UNKNOWN)).toBe("outdated");
    expect(failed(500)).toBe("failed");
  });

  it("shows the build, and gives up on it", () => {
    expect(replayPageState(inputs({ building: true }))).toBe("building");
    expect(replayPageState(inputs({ building: true, gaveUp: true }))).toBe("failed");
  });

  it("loads until the replay and its map are there", () => {
    expect(replayPageState(inputs({}))).toBe("loading");
    expect(replayPageState(inputs({ mapReady: true }))).toBe("loading");
    expect(replayPageState(inputs({ replayReady: true }))).toBe("loading");
    expect(replayPageState(inputs({ replayReady: true, mapReady: true }))).toBe("ready");
  });

  it(`starts the replay without its map after ${MAP_WAIT_MS / 1000} seconds`, () => {
    expect(MAP_WAIT_MS).toBe(10000);
    expect(replayPageState(inputs({ replayReady: true, mapWaitOver: true }))).toBe("ready");
  });
});
