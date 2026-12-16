import { chooseMap, entryFor, mapKeys, radarFits } from "./mapEntry";

describe("mapKeys", () => {
  it("tries the map of the Workshop item first, then the map name", () => {
    expect(mapKeys({ map: "de_lake", addons: "3070563536" })).toEqual(["de_lake@3070563536", "de_lake"]);
  });

  it("has only the map name without addons, or with a map name in addons", () => {
    expect(mapKeys({ map: "de_inferno", addons: null })).toEqual(["de_inferno"]);
    expect(mapKeys({ map: "de_rooftop", addons: "de_rooftop" })).toEqual(["de_rooftop"]);
  });

  it("tries every Workshop id when addons names several", () => {
    expect(mapKeys({ map: "de_nuke", addons: "3070612859,3114023815" })).toEqual(["de_nuke@3070612859", "de_nuke@3114023815", "de_nuke"]);
  });
});

describe("entryFor", () => {
  const index = { de_lake: "new lake", "de_lake@3070563536": "old lake", de_nuke: "nuke" };

  it("takes the item's own entry when there is one", () => {
    expect(entryFor(index, { map: "de_lake", addons: "3070563536" })).toBe("old lake");
  });

  it("takes the map's entry for an item without its own, or no item", () => {
    expect(entryFor(index, { map: "de_lake", addons: "3219506727" })).toBe("new lake");
    expect(entryFor(index, { map: "de_nuke", addons: "3070612859" })).toBe("nuke");
    expect(entryFor(index, { map: "de_lake", addons: null })).toBe("new lake");
  });

  it("finds nothing for a map the index lacks, or without an index", () => {
    expect(entryFor(index, { map: "de_rooftop", addons: "de_rooftop" })).toBeUndefined();
    expect(entryFor(undefined, { map: "de_lake", addons: null })).toBeUndefined();
    expect(entryFor(index, { map: "toString", addons: null })).toBeUndefined();
  });
});

describe("radarFits", () => {
  // A 100 by 100 pixel radar covering game x 0 to 1000 and y 1000 down to 0
  const radar = { pos_x: 0, pos_y: 1000, scale: 10, width: 100, height: 100 };
  const player = (xs: Array<number | null>, ys: Array<number | null>, alive: number[]) => ({ x: xs, y: ys, alive }) as never;
  const frames = (n: number, value: number) => new Array(n).fill(value);

  it("fits when the positions are on the picture", () => {
    const replay = { frameCount: 80, players: [player(frames(80, 500), frames(80, 500), frames(80, 1))] };
    expect(radarFits(replay, radar)).toBe(true);
  });

  it("does not fit when most positions are outside the picture", () => {
    const replay = { frameCount: 80, players: [player(frames(80, 5000), frames(80, -3000), frames(80, 1))] };
    expect(radarFits(replay, radar)).toBe(false);
  });

  it("allows up to 5% outside, not more", () => {
    // 100 samples a player (every 8th of 800 frames): 5 outside fits, 6 does not
    const xs = (outside: number) => Array.from({ length: 800 }, (_, f) => (f / 8 < outside ? 5000 : 500));
    expect(radarFits({ frameCount: 800, players: [player(xs(5), frames(800, 500), frames(800, 1))] }, radar)).toBe(true);
    expect(radarFits({ frameCount: 800, players: [player(xs(6), frames(800, 500), frames(800, 1))] }, radar)).toBe(false);
  });

  it("leaves out dead players and missing positions, and fits a replay with none", () => {
    const dead = player(frames(80, 5000), frames(80, 5000), frames(80, 0));
    const missing = player(frames(80, null as never), frames(80, null as never), frames(80, 1));
    expect(radarFits({ frameCount: 80, players: [dead, missing] }, radar)).toBe(true);
    expect(radarFits({ frameCount: 80, players: [dead, player(frames(80, 500), frames(80, 500), frames(80, 1))] }, radar)).toBe(true);
  });
});

describe("chooseMap", () => {
  const radar = (image: string) => ({ image, pos_x: 0, pos_y: 1000, scale: 10, width: 100, height: 100, source: "workshop" as const });
  const radars = { de_lake: radar("de_lake.png"), "de_lake@3070563536": radar("de_lake@3070563536.png") };
  const meshes = { de_lake: "new lake mesh", "de_lake@3070563536": "old lake mesh", de_rooftop: "rooftop mesh" };
  // One living player, at game (x, y) in every one of 80 frames
  const game = (map: string, addons: string | null, x: number, y: number) => ({
    demo: { file: "auto-test.dem", map, patch: 1, addons, tickRate: 64 },
    frameCount: 80,
    players: [{ x: new Array(80).fill(x), y: new Array(80).fill(y), alive: new Array(80).fill(1) }] as never,
  });

  it("chooses nothing before the replay is there", () => {
    expect(chooseMap(null, radars, false, meshes)).toEqual({ radar: null, radarKey: null, radarMismatch: false, navMeshEntry: undefined });
  });

  it("takes the radar and the mesh of the replay's Workshop item when the players are on it", () => {
    const choice = chooseMap(game("de_lake", "3070563536", 500, 500), radars, false, meshes);
    expect(choice.radar).toBe(radars["de_lake@3070563536"]);
    expect(choice.radarKey).toBe("de_lake@3070563536");
    expect(choice.radarMismatch).toBe(false);
    expect(choice.navMeshEntry).toBe("old lake mesh");
  });

  it("drops the radar and its mesh when the players fall outside it", () => {
    expect(chooseMap(game("de_lake", "3219506727", 5000, -3000), radars, false, meshes)).toEqual({ radar: null, radarKey: null, radarMismatch: true, navMeshEntry: undefined });
  });

  it("waits for the radars before choosing the mesh", () => {
    const choice = chooseMap(game("de_lake", null, 500, 500), undefined, true, meshes);
    expect(choice.radar).toBeNull();
    expect(choice.navMeshEntry).toBeUndefined();
  });

  it("keeps the mesh of a map without a radar, and of a page whose radars failed to load", () => {
    expect(chooseMap(game("de_rooftop", "de_rooftop", 500, 500), radars, false, meshes)).toEqual({ radar: null, radarKey: null, radarMismatch: false, navMeshEntry: "rooftop mesh" });
    expect(chooseMap(game("de_lake", null, 500, 500), undefined, false, meshes).navMeshEntry).toBe("new lake mesh");
  });

  it("chooses no mesh before the mesh index is there", () => {
    expect(chooseMap(game("de_lake", null, 500, 500), radars, false, undefined).navMeshEntry).toBeUndefined();
  });

  it("names the radar it chose by its key, the map's own without a Workshop entry", () => {
    const choice = chooseMap(game("de_lake", "3219506727", 500, 500), radars, false, meshes);
    expect(choice.radar).toBe(radars.de_lake);
    expect(choice.radarKey).toBe("de_lake");
  });
});
