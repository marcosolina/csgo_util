import { demoFileOf, demoFilesOf } from "./matchDemos";

describe("the matches' demo files", () => {
  it("takes the file name from the server's path", () => {
    expect(demoFileOf("/var/www/html/cstrike/demfiles/2025-06-30/auto-20250630-1833-de_cbble_csgo-Counter-Strike_2.dem")).toBe("auto-20250630-1833-de_cbble_csgo-Counter-Strike_2.dem");
    expect(demoFileOf("C:\\demfiles\\2020-08-24\\auto0-20200824-194807-729935000-de_mirage-IXI-GO__Monday_Nights.dem")).toBe("auto0-20200824-194807-729935000-de_mirage-IXI-GO__Monday_Nights.dem");
    expect(demoFileOf("auto-x.dem")).toBe("auto-x.dem");
  });

  it("maps each match to its demo, leaving out a match without one", () => {
    const files = demoFilesOf([
      { match_id: 5, match_filename: "/d/2025-06-30/a.dem", mapname: "de_a", match_date: "" },
      { match_id: 7, match_filename: "", mapname: "de_b", match_date: "" },
    ]);
    expect(files.get(5)).toBe("a.dem");
    expect(files.has(7)).toBe(false);
    expect(demoFilesOf(undefined).size).toBe(0);
  });
});
