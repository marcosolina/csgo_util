import { accessOf, GroupAccess, hasFailed, NOBODY, readSession, signInAddress, withoutFailure } from "./session";

const asked = { ...NOBODY, can_sign_in: true, is_asked: true };

describe("who is signed in", () => {
  it("is asked for what is the group's, and only then", () => {
    expect(accessOf(asked)).toBe(GroupAccess.signIn);
    expect(accessOf({ ...asked, steam_id: "1", in_group: false })).toBe(GroupAccess.notInGroup);
    expect(accessOf({ ...asked, steam_id: "1", in_group: null })).toBe(GroupAccess.unknown);
    expect(accessOf({ ...asked, steam_id: "1", in_group: true, name: "One" })).toBe(GroupAccess.granted);
    // While the site only watches, everybody goes on as before
    expect(accessOf({ ...asked, is_asked: false })).toBe(GroupAccess.granted);
    expect(accessOf(NOBODY)).toBe(GroupAccess.granted);
  });

  it("takes only the host's own answer for one", () => {
    expect(readSession(asked)).toEqual(asked);
    for (const other of ["<!DOCTYPE html>", null, undefined, {}, 5]) expect(readSession(other)).toEqual(NOBODY);
  });

  it("comes back to the page it began on, without the failure of the time before", () => {
    expect(signInAddress("/ixigoui", "/ixigoui/stats/match", "?a=b&signin=failed")).toBe("/ixigoui/session/steam?from=%2Fixigoui%2Fstats%2Fmatch%3Fa%3Db");
    expect(hasFailed("?a=b&signin=failed")).toBe(true);
    expect(hasFailed("?signin=")).toBe(false);
    expect(withoutFailure("?signin=failed")).toBe("");
  });
});
