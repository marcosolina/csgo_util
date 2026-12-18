import { nightsOf, returnStateOf } from "./returnState";

const file = (name: string) => ({ name, map_name: "de_test", size: "1 MB", url: "" });

describe("nightsOf", () => {
  it("lists the nights newest first, each with its demos", () => {
    const nights = nightsOf({ "2026-12-07": [file("a.dem")], "2026-12-14": [file("b.dem"), file("c.dem")], "2025-01-01": [] });
    expect(nights.map((n) => n.date)).toEqual(["2026-12-14", "2026-12-07", "2025-01-01"]);
    expect(nights[0].mapsPlayed.map((m) => m.name)).toEqual(["b.dem", "c.dem"]);
  });

  it("has no night before the list has come", () => {
    expect(nightsOf(undefined)).toEqual([]);
  });
});

describe("returnStateOf", () => {
  it("reads the demo watched and its row's place", () => {
    expect(returnStateOf({ watched: "a.dem", top: 312.5 })).toEqual({ watched: "a.dem", top: 312.5 });
    expect(returnStateOf({ watched: "a.dem", top: -40, other: 1 })).toEqual({ watched: "a.dem", top: -40 });
  });

  it("ignores any other state of the entry", () => {
    for (const state of [null, undefined, "a.dem", { watched: "a.dem" }, { top: 3 }, { watched: 3, top: 3 }, { watched: "a.dem", top: NaN }, { from: "demFiles" }]) {
      expect(returnStateOf(state)).toBeNull();
    }
  });
});
