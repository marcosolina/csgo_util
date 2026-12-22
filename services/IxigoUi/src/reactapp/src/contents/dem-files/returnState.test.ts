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
    expect(returnStateOf({ watched: "a.dem", top: 312.5, windowHeight: 844 })).toEqual({ watched: "a.dem", top: 312.5, windowHeight: 844 });
    expect(returnStateOf({ watched: "a.dem", top: -40, windowHeight: 844, other: 1 })).toEqual({ watched: "a.dem", top: -40, windowHeight: 844 });
  });

  it("ignores any other state of the entry", () => {
    const place = { top: 3, windowHeight: 844 };
    const others = [null, undefined, "a.dem", { watched: "a.dem" }, place, { ...place, watched: 3 }, { ...place, watched: "a.dem", top: NaN }, { watched: "a.dem", top: 3 }, { from: "demFiles" }];
    for (const state of others) {
      expect(returnStateOf(state)).toBeNull();
    }
  });
});
