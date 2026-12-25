import { act, fireEvent, render, screen } from "@testing-library/react";
import { SnackbarProvider } from "notistack";
import { IReplay } from "../../services/dem-manager";
import { PlaybackClock } from "./playback/PlaybackClock";
import { IReplayTestHook } from "./playback/testHook";
import ReplayViewer from "./ReplayViewer";
import { INavMesh } from "./floor/navMesh";
import { IRadar } from "../../services/radars";

// The canvas draws nothing in jsdom: keep the clock it is given, to see what the viewer did with it, and count
// its mounts, to see whether the phone turning made a new one
const mockClocks: unknown[] = [];
const mockMounts = { count: 0 };
const mockCanvas: { isThree?: boolean; three?: unknown; onThreeNews?: (news: string) => void } = {};
jest.mock("./canvas/ReplayCanvas", () => ({
  __esModule: true,
  default: function MockReplayCanvas(props: { clock: unknown; isThree: boolean; three: unknown; onThreeNews: (news: string) => void; children: React.ReactNode }) {
    const { useEffect } = jest.requireActual("react");
    useEffect(() => {
      mockMounts.count += 1;
    }, []);
    mockClocks.push(props.clock);
    Object.assign(mockCanvas, { isThree: props.isThree, three: props.three, onThreeNews: props.onThreeNews });
    return <>{props.children}</>;
  },
}));
let mockWebGl2 = true;
jest.mock("./view3d/Stage", () => ({ hasWebGl2: () => mockWebGl2 }));
jest.mock("./PlaybackControls", () => ({ __esModule: true, default: (props: { players?: React.ReactNode }) => <>{props.players}</> }));
// No icons: nothing is asked of the network
jest.mock("../../services/weapons", () => ({ useGetWeapons: () => ({ data: null }) }));
let mockWide = false;
// The names the map's real walls were asked by
const mockRealNames: (string | null)[] = [];
let mockRealState: { status: string } | null = null;
jest.mock("../../services/real-maps", () => ({
  useRealMapState: (name: string | null) => {
    mockRealNames.push(name);
    return name === null ? null : mockRealState;
  },
  fetchRealMap: jest.fn(),
  RealMapAway: class extends Error {},
}));
jest.mock("./useWide", () => ({ useWide: () => mockWide }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// 3 frames, 8 ticks apart, from tick 1000, one round, nobody on the map
const replay: IReplay = {
  format: 2,
  demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 1000,
  frameCount: 3,
  rounds: [{ number: 1, startTick: 1000, freezeEndTick: 1008, endTick: 1016, officialEndTick: null, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0, timeLimits: [] }],
  players: [],
  grenadeSets: [],
  shots: [],
  hits: [],
  kills: [],
  grenades: [],
  blinds: [],
  bombCarrier: [],
  bombEvents: [],
};

// The page's providers that the viewer uses: the toasts
const inPage = (viewer: React.ReactElement) => <SnackbarProvider>{viewer}</SnackbarProvider>;

describe("ReplayViewer", () => {
  beforeEach(() => {
    mockClocks.length = 0;
    mockWide = false;
  });

  it("puts the score, the clock, the feed and the players where the window has room for them", () => {
    const slot = document.createElement("div");
    document.body.appendChild(slot);
    const viewer = (sideways: boolean) => (
      <ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} floors={[]} floorPictures={null} radarMismatch={false} radarLoading={false} navMesh={null} search="" sideways={sideways} scoreSlot={slot} />
    );
    const { rerender } = render(inPage(viewer(false)));
    const shown = () => ({ layout: screen.getByTestId("replay-viewer").getAttribute("data-layout"), inHeader: slot.contains(screen.getByTestId("replay-scoreboard")) });
    expect(shown()).toEqual({ layout: "upright", inHeader: true });
    mockWide = true;
    rerender(inPage(viewer(false)));
    expect(shown()).toEqual({ layout: "wide", inHeader: true });
    // Held sideways whatever the width: a phone's window can be wide too
    rerender(inPage(viewer(true)));
    expect(shown()).toEqual({ layout: "sideways", inHeader: false });
    for (const id of ["replay-kill-feed", "replay-team-t", "replay-team-ct", "replay-clock", "replay-score-t", "replay-score-ct"]) expect(screen.getAllByTestId(id)).toHaveLength(1);
    slot.remove();
  });

  it("plays the replay as soon as it shows, from its first tick at 1x", () => {
    render(inPage(<ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} floors={[]} floorPictures={null} radarMismatch={false} radarLoading={false} navMesh={null} search="" />));
    const clock = mockClocks[mockClocks.length - 1] as PlaybackClock;
    expect(clock.isPlaying()).toBe(true);
    expect(clock.getSpeed()).toBe(1);
    expect(clock.getTick()).toBeGreaterThanOrEqual(1000);
    expect(clock.getTick()).toBeLessThan(1008);
  });

  it("pauses the replay when it goes away", () => {
    const { unmount } = render(inPage(<ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} floors={[]} floorPictures={null} radarMismatch={false} radarLoading={false} navMesh={null} search="" />));
    const clock = mockClocks[mockClocks.length - 1] as PlaybackClock;
    unmount();
    expect(clock.isPlaying()).toBe(false);
  });

  it("tells a test what it shows on window.__ixigoReplay, and takes it off when it goes away", () => {
    const { unmount } = render(inPage(<ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} floors={[]} floorPictures={null} radarMismatch={true} radarLoading={false} navMesh={null} search="" />));
    const hook = (window as unknown as { __ixigoReplay?: IReplayTestHook }).__ixigoReplay;
    expect(hook?.file).toBe("auto-test.dem");
    expect(hook?.radar).toBeNull();
    expect(hook?.note).toBe("radarMismatch");
    expect(screen.getByTestId("replay-walked-area").getAttribute("data-note")).toBe("radarMismatch");
    hook?.seek(1008);
    expect(hook?.tick()).toBeGreaterThanOrEqual(1008);
    unmount();
    expect("__ixigoReplay" in window).toBe(false);
  });

  it("opens at the round and time its address names, and plays from there", () => {
    render(inPage(<ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} floors={[]} floorPictures={null} radarMismatch={false} radarLoading={false} navMesh={null} search="?round=1&t=0.125" />));
    const clock = mockClocks[mockClocks.length - 1] as PlaybackClock;
    expect(clock.isPlaying()).toBe(true);
    expect(clock.getTick()).toBeGreaterThanOrEqual(1008);
    expect(clock.getTick()).toBeLessThan(1016);
    expect(screen.queryByText(/page\.replay\.address/)).toBeNull();
  });

  it("keeps the map and its clock when the phone turns: the canvas is not made again", () => {
    const viewer = (sideways: boolean) => (
      <ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} floors={[]} floorPictures={null} radarMismatch={true} radarLoading={false} navMesh={null} search="" sideways={sideways} />
    );
    const { rerender } = render(inPage(viewer(false)));
    expect(screen.getByTestId("replay-walked-area")).toBeTruthy();
    const mounts = mockMounts.count;
    rerender(inPage(viewer(true)));
    // Sideways the note goes in the controls' column (mocked here), not above the map
    expect(screen.queryByTestId("replay-walked-area")).toBeNull();
    rerender(inPage(viewer(false)));
    expect(mockMounts.count).toBe(mounts);
    expect(new Set(mockClocks).size).toBe(1);
  });

  it("warns in a toast when the address names a round the replay does not have, and opens at round 1", async () => {
    render(inPage(<ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} floors={[]} floorPictures={null} radarMismatch={false} radarLoading={false} navMesh={null} search="?round=4" />));
    const clock = mockClocks[mockClocks.length - 1] as PlaybackClock;
    expect(clock.getTick()).toBeLessThan(1008);
    expect(await screen.findByText("page.replay.address.badRound")).toBeTruthy();
  });
});

describe("the 3D view's button", () => {
  const radar: IRadar = { image: "de_test.png", pos_x: 0, pos_y: 0, scale: 1, width: 1, height: 1, source: "official" };
  const mesh: INavMesh = { map: "de_test", areas: [], grid: new Map() };
  const viewer = (props: Partial<React.ComponentProps<typeof ReplayViewer>>) =>
    inPage(<ReplayViewer replay={replay} radar={radar} radarKey="de_test" radarImage={new Image()} floors={[]} floorPictures={null} radarMismatch={false} radarLoading={false} navMesh={mesh} search="" {...props} />);
  const button = () => screen.queryByTestId("replay-view");

  beforeEach(() => {
    mockWebGl2 = true;
    mockWide = false;
    mockRealState = null;
    // jsdom has none
    (window as unknown as { ImageData: unknown }).ImageData = class {
      constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
    };
  });

  it("goes to the 3D view and back, naming the other one", () => {
    render(viewer({}));
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["3D", false]);
    fireEvent.click(button() as HTMLElement);
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["2D", true]);
    fireEvent.click(button() as HTMLElement);
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["3D", false]);
  });

  it("opens in 3D from an address that asks for it", () => {
    render(viewer({ search: "?round=1&view=3d" }));
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["2D", true]);
    expect(screen.queryByText(/page\.replay\.address/)).toBeNull();
  });

  it.each([
    ["the map's heights", { navMesh: null }],
    ["a radar", { radar: null, radarImage: null }],
  ])("is not there without %s, and an address that asks for 3D is told so", async (_, missing) => {
    render(viewer({ search: "?view=3d", ...missing }));
    expect([button(), mockCanvas.isThree, mockCanvas.three]).toEqual([null, false, null]);
    expect(await screen.findByText("page.replay.address.noThree")).toBeTruthy();
  });

  it("is not there without WebGL2", () => {
    mockWebGl2 = false;
    render(viewer({}));
    expect(button()).toBeNull();
    expect(screen.queryByText("page.replay.address.noThree")).toBeNull();
  });

  it("says nothing while the map's heights can still come, and shows them in 3D when they do", () => {
    const { rerender } = render(viewer({ search: "?view=3d", navMesh: null, navMeshLoading: true }));
    expect(button()).toBeNull();
    expect(screen.queryByText("page.replay.address.noThree")).toBeNull();
    rerender(viewer({ search: "?view=3d" }));
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["2D", true]);
  });

  it("is not there on a map in two pieces far over each other", () => {
    const pieces = [0, 8192].map((minZ) => ({ minZ, maxZ: minZ + 10 })) as INavMesh["areas"];
    render(viewer({ navMesh: { ...mesh, areas: pieces } }));
    expect(button()).toBeNull();
  });

  it("offers the 3D view again while the browser has its memory, and shows it when it is back", async () => {
    render(viewer({ search: "?view=3d" }));
    act(() => mockCanvas.onThreeNews?.("lost"));
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["3D", false]);
    expect(screen.queryByText(/page\.replay\.address/)).toBeNull();
    act(() => mockCanvas.onThreeNews?.("back"));
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["2D", true]);
    // Asked for while it is gone, it does not come: the flat map again, and the button to try once more
    act(() => mockCanvas.onThreeNews?.("lost"));
    fireEvent.click(button() as HTMLElement);
    act(() => mockCanvas.onThreeNews?.("late"));
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["3D", false]);
    expect(await screen.findByText("page.replay.address.noThreeNow")).toBeTruthy();
  });

  it("goes when the browser cannot make the view after all, with a word about it", async () => {
    render(viewer({}));
    fireEvent.click(button() as HTMLElement);
    act(() => mockCanvas.onThreeNews?.("failed"));
    expect([button(), mockCanvas.isThree]).toEqual([null, false]);
    expect(await screen.findByText("page.replay.address.noThree")).toBeTruthy();
  });

  it("is there without a radar too on a PC, once the map's real walls are there or on their way", async () => {
    const area = { minX: -100, maxX: 500, minY: 0, maxY: 200, minZ: 0, maxZ: 10 };
    const bare = (more = {}) => viewer({ navMesh: { ...mesh, areas: [area] as INavMesh["areas"] }, search: "?view=3d", radar: null, radarImage: null, realMapName: "de_test", ...more });
    mockWide = true;
    const { rerender } = render(bare());
    // Not known yet: nothing is said
    expect(button()).toBeNull();
    expect(screen.queryByText("page.replay.address.noThree")).toBeNull();
    mockRealState = { status: "making" };
    rerender(bare());
    expect([button()?.textContent, mockCanvas.isThree]).toEqual(["2D", true]);
    const { radar: ground } = mockCanvas.three as { radar: IRadar };
    // The mesh in its middle, all of it on the ground
    expect(ground.pos_x + (ground.width * ground.scale) / 2).toBeCloseTo(200);
    expect(ground.width * ground.scale).toBeGreaterThan(600);
    mockRealState = { status: "none" };
    rerender(bare());
    expect(button()).toBeNull();
    expect(await screen.findByText("page.replay.address.noThree")).toBeTruthy();
  });

  it("asks for the map's real walls on a PC, as the replay opens, and never on a phone", () => {
    const names = () => Array.from(new Set(mockRealNames.splice(0)));
    names();
    const { rerender } = render(viewer({ realMapName: "de_test@123" }));
    expect(names()).toEqual([null]);
    mockWide = true;
    rerender(viewer({ realMapName: "de_test@123" }));
    expect(names()).toContain("de_test@123");
    // A window made narrow keeps what it has
    mockWide = false;
    names();
    rerender(viewer({ realMapName: "de_test@123" }));
    expect(names()).toEqual(["de_test@123"]);
  });
});
