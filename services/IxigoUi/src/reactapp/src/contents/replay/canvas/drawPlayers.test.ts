import { shortName } from "./drawPlayers";

describe("shortName", () => {
  it("keeps a name of up to 16 characters", () => {
    expect(shortName("S.S.G. Tolkien")).toBe("S.S.G. Tolkien");
    expect(shortName("1234567890123456")).toBe("1234567890123456");
  });

  it("cuts a longer name to 16 characters with an ellipsis", () => {
    const cut = shortName("WagathaChristie2ElectricBoogaloo");
    expect(cut).toBe("WagathaChristie…");
    expect(cut).toHaveLength(16);
  });
});
