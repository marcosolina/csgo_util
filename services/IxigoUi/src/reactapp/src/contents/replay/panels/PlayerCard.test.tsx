import { fireEvent, render, screen, within } from "@testing-library/react";
import { TEAM_T } from "../../../services/dem-manager/replayInterfaces";
import { IWeapons } from "../../../services/weapons";
import { IPlayerPanel } from "../playback/playerPanels";
import { CardSize, PlayerCard } from "./PlayerCard";

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key.split(".").pop() }) }));

const icon = { w: 30, h: 10, paths: [{ d: "M0 0h30v10H0z" }] };
const weapons: IWeapons = { game_version: "1", items: { 7: "ak47", 43: "flashbang", 45: "smokegrenade", 49: "c4" }, icons: { ak47: icon, flashbang: icon, c4: icon } };

const alive: IPlayerPanel = {
  player: 3, name: "Wagatha", side: TEAM_T, alive: true, health: 48, armor: 94, helmet: true, kit: true, bomb: true, money: 3550,
  weapon: 7, bullets: 21, grenades: [43, 43, 45], kills: 5, deaths: 2, assists: 0,
};
const show = (panel: IPlayerPanel, size: CardSize) => render(<PlayerCard {...panel} weapons={weapons} size={size} />);
const text = (id: string) => screen.queryByTestId(id)?.textContent ?? null;

describe("PlayerCard", () => {
  it("shows everything on a PC, each count with its icon and its explanation", () => {
    show(alive, "full");
    expect(["card-name", "card-health", "card-armor", "card-bullets", "card-money"].map(text)).toEqual(["Wagatha", "48", "94", "21", "$3550"]);
    for (const [id, count] of [["kills", "5"], ["deaths", "2"], ["assists", "0"]]) {
      const counted = screen.getByTestId(`card-${id}`);
      expect(counted.textContent).toBe(count);
      expect(counted.getAttribute("aria-label")).toBe(`${id}: ${count}`);
      expect(within(counted).getByTestId(`icon-${id}`)).toBeTruthy();
    }
    expect(within(screen.getByTestId("card-armor")).getByTestId("icon-helmet")).toBeTruthy();
    expect(within(screen.getByTestId("card-weapon")).getByTestId("weapon-icon").getAttribute("data-weapon")).toBe("ak47");
    // The icons file has no smoke: the two flashes are drawn, and the card still says all three
    expect(within(screen.getByTestId("card-grenades")).getAllByTestId("weapon-icon")).toHaveLength(2);
    expect(screen.getByTestId("card-grenades").getAttribute("data-items")).toBe("43,43,45");
    expect(screen.getByTestId("card-kit")).toBeTruthy();
    expect(screen.getByTestId("card-bomb")).toBeTruthy();
  });

  it("on an upright phone has the kills and the deaths by a letter, and leaves out the assists and the armor's number", () => {
    show(alive, "small");
    expect([text("card-kills"), text("card-deaths"), text("card-assists"), text("card-armor")]).toEqual(["killsLetter5", "deathsLetter2", null, ""]);
    expect([text("card-health"), text("card-bullets"), text("card-money")]).toEqual(["48", "21", "$3550"]);
  });

  it("on a phone held sideways leaves out the kills and the deaths too", () => {
    show(alive, "narrow");
    expect([text("card-kills"), text("card-deaths"), text("card-assists")]).toEqual([null, null, null]);
    expect(text("card-health")).toBe("48");
  });

  it("can be pressed anywhere where the page looks at a player, its name a button and the rest still read out", () => {
    const onChoose = jest.fn();
    render(<PlayerCard {...alive} weapons={weapons} size="full" onChoose={onChoose} isChosen />);
    const button = screen.getByRole("button");
    expect([button.textContent, button.getAttribute("aria-pressed")]).toEqual(["Wagatha", "true"]);
    expect(screen.getByTestId("player-card").hasAttribute("role")).toBe(false);
    fireEvent.click(button);
    fireEvent.click(screen.getByTestId("card-health"));
    expect(onChoose.mock.calls).toEqual([[3], [3]]);
  });

  it("is no button anywhere else", () => {
    show(alive, "full");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each<CardSize>(["full", "small", "narrow"])("says a dead player is dead, with nothing carried (%s)", (size) => {
    show({ ...alive, alive: false, health: 0, armor: null, helmet: false, kit: false, bomb: false, weapon: null, bullets: null, grenades: [] }, size);
    expect(screen.getByTestId("player-card").getAttribute("data-alive")).toBe("false");
    expect(screen.getByText("dead")).toBeTruthy();
    for (const id of ["health", "armor", "weapon", "bullets", "grenades", "kit", "bomb"]) expect(screen.queryByTestId(`card-${id}`)).toBeNull();
    expect(text("card-money")).toBe("$3550");
  });

  it("leaves out what the replay does not say, and the bullets of a knife", () => {
    show({ ...alive, armor: null, helmet: false, kit: false, bomb: false, money: null, bullets: null, grenades: [], kills: null, deaths: null, assists: null }, "full");
    for (const id of ["armor", "money", "bullets", "grenades", "kit", "bomb", "kills", "deaths", "assists"]) expect(screen.queryByTestId(`card-${id}`)).toBeNull();
    expect(text("card-health")).toBe("48");
  });
});
