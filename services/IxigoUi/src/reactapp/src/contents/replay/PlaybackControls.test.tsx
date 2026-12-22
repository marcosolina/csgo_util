import { fireEvent, render, screen, within } from "@testing-library/react";
import { SnackbarProvider } from "notistack";
import { IReplay } from "../../services/dem-manager";
import { PlaybackClock } from "./playback/PlaybackClock";
import { ReplayIndex } from "./playback/replayIndex";
import PlaybackControls from "./PlaybackControls";

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

// A long game: 30 rounds of 64 ticks from tick 1000, nobody on the map
const ROUNDS = 30;
const replay: IReplay = {
  format: 2,
  demo: { file: "auto-test.dem", map: "de_test", patch: 1, addons: null, tickRate: 64 },
  sampleEvery: 8,
  firstTick: 1000,
  frameCount: ROUNDS * 8,
  rounds: Array.from({ length: ROUNDS }, (_, i) => ({
    number: i + 1,
    startTick: 1000 + i * 64,
    freezeEndTick: 1000 + i * 64 + 8,
    endTick: 1000 + i * 64 + 56,
    officialEndTick: null,
    winner: i % 2 ? ("T" as const) : ("CT" as const),
    reason: "t_killed",
    scoreCT: 0,
    scoreT: 0,
    timeLimits: [],
  })),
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

const index = new ReplayIndex(replay);
const newClock = () => new PlaybackClock(index.firstTick, index.lastTick, 64);

describe("PlaybackControls", () => {
  it("in rows (upright phones, tablets and PCs) leaves the way back and the title to the header", () => {
    render(<PlaybackControls index={index} clock={newClock()} />);
    expect(screen.queryByTestId("replay-back")).toBeNull();
    expect(screen.queryByTestId("replay-title")).toBeNull();
    expect(screen.queryByTestId("replay-controls-column")).toBeNull();
    expect(within(screen.getByTestId("replay-rounds")).getAllByRole("button")).toHaveLength(ROUNDS);
  });

  it("in a column (a phone held sideways) has the way back, the map's name, Share and every control", () => {
    const back = jest.fn();
    render(<PlaybackControls index={index} clock={newClock()} layout="column" back={{ label: "back", onClick: back }} title="de_test" fullTitle="de_test · auto-test.dem" />);
    const column = screen.getByTestId("replay-controls-column");
    for (const id of ["replay-back", "replay-title", "replay-share", "replay-play", "replay-round-label", "replay-timeline", "replay-speed-8", "replay-rounds"]) {
      expect(within(column).getByTestId(id)).toBeTruthy();
    }
    expect(screen.getByTestId("replay-title").textContent).toBe("de_test");
    // The file's name in a tooltip (a long press on a phone), not in a title attribute a phone never shows
    expect(screen.getByTestId("replay-title").getAttribute("aria-label")).toBe("de_test · auto-test.dem");
    fireEvent.click(screen.getByTestId("replay-back"));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("in a column lays the rounds five to a line in a box that scrolls when they do not fit", () => {
    const clock = newClock();
    render(<PlaybackControls index={index} clock={clock} layout="column" />);
    const rounds = screen.getByTestId("replay-rounds");
    const style = getComputedStyle(rounds);
    expect(style.display).toBe("grid");
    expect(style.gridTemplateColumns).toBe("repeat(5, 1fr)");
    expect(style.overflowY).toBe("auto");
    const buttons = within(rounds).getAllByRole("button");
    expect(buttons).toHaveLength(ROUNDS);
    fireEvent.click(buttons[ROUNDS - 1]);
    expect(clock.getTick()).toBe(replay.rounds[ROUNDS - 1].startTick);
  });

  it("in a column shows the players first, and the rounds at a switch", () => {
    render(<PlaybackControls index={index} clock={newClock()} layout="column" players={<div data-testid="the-players" />} />);
    expect(screen.getByTestId("the-players")).toBeTruthy();
    expect(screen.queryByTestId("replay-rounds")).toBeNull();
    fireEvent.click(screen.getByTestId("replay-show-rounds"));
    expect(screen.queryByTestId("the-players")).toBeNull();
    expect(within(screen.getByTestId("replay-rounds")).getAllByRole("button")).toHaveLength(ROUNDS);
    fireEvent.click(screen.getByTestId("replay-show-players"));
    expect(screen.getByTestId("the-players")).toBeTruthy();
  });

  it("in rows has no switch: the players are above the controls", () => {
    render(<PlaybackControls index={index} clock={newClock()} />);
    expect(screen.queryByTestId("replay-show-rounds")).toBeNull();
  });

  it("keeps Share's dialog open when the phone turns and the controls are arranged anew", () => {
    const clock = newClock();
    // The dialog's copy buttons tell in a toast when copying fails
    const controls = (layout: "rows" | "column") => (
      <SnackbarProvider>
        <PlaybackControls index={index} clock={clock} layout={layout} />
      </SnackbarProvider>
    );
    const { rerender } = render(controls("column"));
    fireEvent.click(screen.getByTestId("replay-share"));
    // The very same dialog, not one made again open: it keeps its place in both arrangements
    const dialog = screen.getByTestId("replay-share-dialog");
    rerender(controls("rows"));
    expect(screen.getByTestId("replay-share-dialog")).toBe(dialog);
    rerender(controls("column"));
    expect(screen.getByTestId("replay-share-dialog")).toBe(dialog);
  });
});
