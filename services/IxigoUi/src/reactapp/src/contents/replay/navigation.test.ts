import { originOf, replayPath } from "./navigation";

describe("the replay's navigation", () => {
  it("reads the page a replay was opened from", () => {
    expect(originOf({ from: "demFiles" })).toBe("demFiles");
    expect(originOf({ from: "stats" })).toBe("stats");
    expect(originOf({ from: "rounds" })).toBe("rounds");
  });

  it("has no origin for a replay opened by a link, or with another state", () => {
    for (const state of [null, undefined, {}, { from: "elsewhere" }, { watched: "a.dem", top: 3 }, "demFiles"]) {
      expect(originOf(state)).toBeNull();
    }
  });

  it("writes the replay's address with its query", () => {
    expect(replayPath("auto-20261214-2003-de_dust2-Counter-Strike_2.dem")).toBe("/replay/auto-20261214-2003-de_dust2-Counter-Strike_2.dem");
    expect(replayPath("a b#.dem", "?round=7")).toBe("/replay/a%20b%23.dem?round=7");
  });
});
