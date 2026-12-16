import { render, screen } from "@testing-library/react";
import { IReplay } from "../../services/dem-manager";
import { PlaybackClock } from "./playback/PlaybackClock";
import { IReplayTestHook } from "./playback/testHook";
import ReplayViewer from "./ReplayViewer";

// The canvas draws nothing in jsdom: keep the clock it is given, to see what the viewer did with it
const mockClocks: unknown[] = [];
jest.mock("./canvas/ReplayCanvas", () => ({
  __esModule: true,
  default: (props: { clock: unknown }) => {
    mockClocks.push(props.clock);
    return null;
  },
}));
jest.mock("./PlaybackControls", () => ({ __esModule: true, default: () => null }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// 3 frames, 8 ticks apart, from tick 1000, one round, nobody on the map
const replay: IReplay = {
  format: 2,
  demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 1000,
  frameCount: 3,
  rounds: [{ number: 1, startTick: 1000, freezeEndTick: 1008, endTick: 1016, officialEndTick: null, winner: "CT", reason: "t_killed", scoreCT: 1, scoreT: 0 }],
  players: [],
  shots: [],
  hits: [],
  kills: [],
  grenades: [],
  blinds: [],
  bombCarrier: [],
  bombEvents: [],
};

describe("ReplayViewer", () => {
  beforeEach(() => {
    mockClocks.length = 0;
  });

  it("plays the replay as soon as it shows, from its first tick at 1x", () => {
    render(<ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} radarMismatch={false} radarLoading={false} navMesh={null} />);
    const clock = mockClocks[mockClocks.length - 1] as PlaybackClock;
    expect(clock.isPlaying()).toBe(true);
    expect(clock.getSpeed()).toBe(1);
    expect(clock.getTick()).toBeGreaterThanOrEqual(1000);
    expect(clock.getTick()).toBeLessThan(1008);
  });

  it("pauses the replay when it goes away", () => {
    const { unmount } = render(<ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} radarMismatch={false} radarLoading={false} navMesh={null} />);
    const clock = mockClocks[mockClocks.length - 1] as PlaybackClock;
    unmount();
    expect(clock.isPlaying()).toBe(false);
  });

  it("tells a test what it shows on window.__ixigoReplay, and takes it off when it goes away", () => {
    const { unmount } = render(
      <ReplayViewer replay={replay} radar={null} radarKey={null} radarImage={null} radarMismatch={true} radarLoading={false} navMesh={null} />
    );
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
});
