import { fetchNavMesh, isGzip, readNavMesh } from "./useNavMesh";

const MESH = { format: 1, map: "room", vertices: [0, 0, 0, 100, 0, 0, 100, 100, 0], areas: [[0, 1, 2]], links: [[]] };

describe("useNavMesh", () => {
  it("tells a gzip file by its first two bytes", () => {
    expect(isGzip(new Uint8Array([0x1f, 0x8b, 8]))).toBe(true);
    expect(isGzip(new Uint8Array([0x7b, 0x7d]))).toBe(false);
    expect(isGzip(new Uint8Array([]))).toBe(false);
  });

  it("reads a mesh, and null for a file that is not JSON or not a mesh (smokes and fires are then discs)", () => {
    expect(readNavMesh(JSON.stringify(MESH))?.areas).toHaveLength(1);
    expect(readNavMesh("<html>Not found</html>")).toBeNull();
    expect(readNavMesh(JSON.stringify({ ...MESH, areas: undefined }))).toBeNull();
    expect(readNavMesh(JSON.stringify({ ...MESH, areas: [] }))).toBeNull();
    expect(readNavMesh(JSON.stringify({ ...MESH, format: 2 }))).toBeNull();
  });

  it("asks for nothing outside the meshes folder", async () => {
    const fetchSpy = jest.fn();
    window.fetch = fetchSpy;
    expect(await fetchNavMesh("../radars/radars.json")).toBeNull();
    expect(await fetchNavMesh("de_inferno.exe")).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("asks for a second Workshop item's mesh, named <map>@<item>", async () => {
    const fetchSpy = jest.fn().mockResolvedValue({ ok: false, status: 404 });
    window.fetch = fetchSpy;
    await fetchNavMesh("de_lake@3070563536.json.gz");
    expect(fetchSpy.mock.calls[0][0]).toMatch(/\/navmeshes\/de_lake@3070563536\.json\.gz$/);
  });

  it("a missing file is no mesh, not an error", async () => {
    window.fetch = jest.fn().mockResolvedValue({ ok: false, status: 404 });
    expect(await fetchNavMesh("de_nothing.json.gz")).toBeNull();
  });
});
