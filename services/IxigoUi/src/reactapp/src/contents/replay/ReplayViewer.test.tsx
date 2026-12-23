import { render, screen } from "@testing-library/react";
import { SnackbarProvider } from "notistack";
import { IReplay } from "../../services/dem-manager";
import { PlaybackClock } from "./playback/PlaybackClock";
import { IReplayTestHook } from "./playback/testHook";
import ReplayViewer from "./ReplayViewer";

// The canvas draws nothing in jsdom: keep the clock it is given, to see what the viewer did with it, and count
// its mounts, to see whether the phone turning made a new one
const mockClocks: unknown[] = [];
const mockMounts = { count: 0 };
jest.mock("./canvas/ReplayCanvas", () => ({
  __esModule: true,
  default: function MockReplayCanvas(props: { clock: unknown }) {
    const { useEffect } = jest.requireActual("react");
    useEffect(() => {
      mockMounts.count += 1;
    }, []);
    mockClocks.push(props.clock);
    return null;
  },
}));
jest.mock("./PlaybackControls", () => ({ __esModule: true, default: (props: { players?: React.ReactNode }) => <>{props.players}</> }));
// No icons: nothing is asked of the network
jest.mock("../../services/weapons", () => ({ useGetWeapons: () => ({ data: null }) }));
let mockWide = false;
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
