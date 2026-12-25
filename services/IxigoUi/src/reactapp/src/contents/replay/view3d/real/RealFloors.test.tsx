import { fireEvent, render, screen } from "@testing-library/react";
import { IFloorsShown } from "../View3d";
import { RealFloors } from "./RealFloors";

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const FOLLOWING: IFloorsShown = { areApart: false, isFollowing: true, floor: 0 };

describe("the floors of the real map", () => {
  const shown = (floors: IFloorsShown, open: number | null, numbers = [1, 0, -1]) => {
    const changes: IFloorsShown[] = [];
    render(<RealFloors numbers={numbers} open={open} floors={floors} onChange={(next) => changes.push(next)} />);
    return changes;
  };
  const pressed = (id: string) => screen.getByTestId(id).getAttribute("aria-pressed");

  it("are not there to choose on a map with one", () => {
    shown(FOLLOWING, null, []);
    expect(screen.queryByTestId("replay-floors")).toBeNull();
  });

  it("follow a player until one is chosen by its number", () => {
    const changes = shown(FOLLOWING, -1);
    expect([pressed("replay-floors-follow"), pressed("replay-floors-apart"), pressed("replay-floor--1"), pressed("replay-floor-0")]).toEqual(["true", "false", "true", "false"]);
    fireEvent.click(screen.getByTestId("replay-floor-1"));
    // The one it is open at, held from now on
    fireEvent.click(screen.getByTestId("replay-floor--1"));
    // Following no more, the floor that is open stays
    fireEvent.click(screen.getByTestId("replay-floors-follow"));
    fireEvent.click(screen.getByTestId("replay-floors-apart"));
    expect(changes).toEqual([
      { areApart: false, isFollowing: false, floor: 1 },
      { areApart: false, isFollowing: false, floor: -1 },
      { areApart: false, isFollowing: false, floor: -1 },
      { areApart: true, isFollowing: true, floor: 0 },
    ]);
  });

  it("come together again by any of the other ways", () => {
    const changes = shown({ areApart: true, isFollowing: false, floor: 0 }, null);
    expect([pressed("replay-floors-apart"), pressed("replay-floors-follow"), pressed("replay-floor-0")]).toEqual(["true", "false", "false"]);
    fireEvent.click(screen.getByTestId("replay-floors-apart"));
    fireEvent.click(screen.getByTestId("replay-floors-follow"));
    fireEvent.click(screen.getByTestId("replay-floor-0"));
    expect(changes).toEqual([
      { areApart: false, isFollowing: false, floor: 0 },
      { areApart: false, isFollowing: true, floor: 0 },
      { areApart: false, isFollowing: false, floor: 0 },
    ]);
  });
});
