import { moveCommand } from "./moveCommand";

describe("moveCommand", () => {
  it("lists the terrorists' Steam IDs for the plugin's ixigo_move, comma separated", () => {
    expect(moveCommand(["76561197960287930", "76561198000000001"])).toBe("ixigo_move 76561197960287930,76561198000000001");
  });

  it("is never the CSGO SourceMod plugin's command, which CS2 lacks", () => {
    expect(moveCommand(["1"]).startsWith("sm_")).toBe(false);
  });
});
