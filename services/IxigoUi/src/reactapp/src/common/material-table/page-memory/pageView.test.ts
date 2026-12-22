import { deserialize, serialize } from "v8";
import { pageToShow, pageViewOf, rowAddress, tableViewOf } from "./pageView";

const VIEW = {
  pagination: { pageIndex: 2, pageSize: 25 },
  sorting: [{ id: "mapname", desc: true }],
  grouping: ["mapname"],
  columnFilters: [{ id: "match_date", value: ["2026", undefined] }],
  columnFilterFns: { mapname: "contains" },
  globalFilter: "de_nuke",
  showColumnFilters: true,
  showGlobalFilter: true,
  columnVisibility: { total_t_wins: false },
  columnPinning: { left: ["match_date"], right: [] },
  columnOrder: ["match_date", "mapname"],
  expanded: { "mapname:de_nuke": true },
};
const COLUMNS = ["match_date", "mapname", "total_t_wins"];

describe("tableViewOf", () => {
  it("reads back everything a person can set", () => {
    expect(tableViewOf(VIEW, COLUMNS)).toEqual(VIEW);
    expect(tableViewOf({ ...VIEW, expanded: true }, COLUMNS).expanded).toBe(true);
  });

  it("survives the browser's copy of a history entry's state", () => {
    // A structured clone, as the browser makes: a range's empty end stays undefined
    expect(tableViewOf(deserialize(serialize(VIEW)), COLUMNS)).toEqual(VIEW);
  });

  it("drops only the parts of another shape", () => {
    const broken: Record<string, unknown[]> = {
      pagination: [null, {}, { pageIndex: -1, pageSize: 10 }, { pageIndex: 1.5, pageSize: 10 }, { pageIndex: 1, pageSize: 0 }, { pageIndex: "2", pageSize: 10 }],
      sorting: ["mapname", [{ id: "mapname" }], [{ id: 3, desc: true }], [null]],
      grouping: ["mapname", [3], {}],
      columnFilters: [{}, [{ id: "mapname" }], [{ value: "x" }], ["mapname"], [{ id: "mapname", value: null }], [{ id: "mapname", value: { a: 1 } }], [{ id: "mapname", value: [["a"]] }], [{ id: "mapname", value: [null, "2026"] }]],
      columnFilterFns: [[], { mapname: 3 }, null],
      globalFilter: [3, null, ["de_nuke"]],
      showColumnFilters: ["yes", 1],
      showGlobalFilter: ["yes", null],
      columnVisibility: [{ mapname: "no" }, []],
      columnPinning: [[], { left: "mapname" }, { left: [3] }],
      columnOrder: ["mapname", [3]],
      expanded: [false, { a: 1 }, ["a"]],
    };
    expect(Object.keys(broken).sort()).toEqual(Object.keys(VIEW).sort());
    for (const [part, values] of Object.entries(broken)) {
      const { [part as keyof typeof VIEW]: _, ...others } = VIEW;
      for (const value of values) {
        expect(tableViewOf({ ...VIEW, [part]: value }, COLUMNS)).toEqual(others);
      }
    }
  });

  it("drops a group by a column the table no longer has, and leaves the rest to the library", () => {
    const view = tableViewOf({ ...VIEW, grouping: ["gone", "mapname"], sorting: [{ id: "gone", desc: false }] }, COLUMNS);
    expect(view.grouping).toEqual(["mapname"]);
    expect(view.sorting).toEqual([{ id: "gone", desc: false }]);
  });

  it("is empty for a table that was not kept", () => {
    for (const nothing of [undefined, null, "matches", 3, [VIEW]]) {
      expect(tableViewOf(nothing, COLUMNS)).toEqual({});
    }
  });
});

describe("pageViewOf", () => {
  const place = { row: "matches:a", top: 229.5, windowHeight: 844, left: 0 };

  it("reads the tables and the used row's place", () => {
    expect(pageViewOf({ tables: { matches: VIEW }, place })).toEqual({ tables: { matches: VIEW }, place });
  });

  it("keeps the tables when the place is missing or broken", () => {
    for (const other of [undefined, null, {}, { ...place, top: NaN }, { ...place, row: 3 }, { row: "matches:a", top: 1 }, { ...place, windowHeight: undefined }]) {
      expect(pageViewOf({ tables: {}, place: other })).toEqual({ tables: {}, place: null });
    }
  });

  it("ignores any other state of the entry", () => {
    for (const state of [null, undefined, "stats", { from: "stats" }, { watched: "a.dem", top: 3 }, { tables: [] }, { tables: "x", place }]) {
      expect(pageViewOf(state)).toBeNull();
    }
  });
});

describe("pageToShow", () => {
  it("stays on the page shown", () => {
    expect(pageToShow(2, 10, 1450, -1)).toBe(2);
    expect(pageToShow(0, 10, 0, -1)).toBe(0);
  });

  it("falls back to the last page when the one shown is gone", () => {
    expect(pageToShow(7, 10, 31, -1)).toBe(3);
    expect(pageToShow(7, 10, 30, -1)).toBe(2);
    expect(pageToShow(7, 10, 0, -1)).toBe(0);
  });

  it("follows the used row to the page it moved to", () => {
    expect(pageToShow(2, 10, 1451, 30)).toBe(3);
    expect(pageToShow(2, 10, 1451, 29)).toBe(2);
    expect(pageToShow(2, 25, 1451, 0)).toBe(0);
  });
});

describe("rowAddress", () => {
  it("tells two tables' rows apart", () => {
    expect(rowAddress("matches", "1")).not.toBe(rowAddress("rounds", "1"));
  });
});
