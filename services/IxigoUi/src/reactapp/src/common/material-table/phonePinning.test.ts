import { phonePinnedColumns } from "./phonePinning";

describe("phonePinnedColumns", () => {
  it("keeps the first pinned column", () => {
    expect(phonePinnedColumns(["username", "matches", "hltv_rating"])).toEqual(["username"]);
    expect(phonePinnedColumns(["match_date"])).toEqual(["match_date"]);
  });

  it("keeps the name beside a picture column", () => {
    expect(phonePinnedColumns(["weapon_img", "weapon", "username"])).toEqual(["weapon_img", "weapon"]);
  });

  it("pins nothing when nothing was pinned", () => {
    expect(phonePinnedColumns(undefined)).toEqual([]);
    expect(phonePinnedColumns([])).toEqual([]);
  });
});
