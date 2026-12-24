import { moveCommand, readMoved } from "./moveCommand";

describe("moveCommand", () => {
  it("lists the terrorists' Steam IDs for the plugin's ixigo_move, comma separated", () => {
    expect(moveCommand(["76561197960287930", "76561198000000001"])).toBe("ixigo_move 76561197960287930,76561198000000001");
  });

  it("names nobody when the terrorists are nobody", () => {
    expect(moveCommand([])).toBe("ixigo_move -");
  });

  it("is never the CSGO SourceMod plugin's command, which CS2 lacks", () => {
    expect(moveCommand(["1"]).startsWith("sm_")).toBe(false);
  });
});

describe("the plugin's answer to it", () => {
  it("says how many were moved, whatever lines of the game are around it", () => {
    expect(readMoved("ixigo_move 4\n")).toBe(4);
    expect(readMoved("ChangeTeam() a line of the game\r\nixigo_move 10\r\nanother")).toBe(10);
    expect(readMoved("ixigo_move 0")).toBe(0);
  });

  it("is missing from a server without the plugin, or with an older one", () => {
    for (const answer of ["", "Unknown command 'ixigo_move'!\n", "[CSS] Expected usage: ixigo_move <list>"]) {
      expect(readMoved(answer)).toBeUndefined();
    }
  });
});
