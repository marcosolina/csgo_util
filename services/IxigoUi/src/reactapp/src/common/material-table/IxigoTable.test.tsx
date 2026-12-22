import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MRT_ColumnDef } from "material-react-table";
import { useState } from "react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import IxigoTable from "./IxigoTable";
import { PageMemory, useTableMemory } from "./page-memory";
import TableLink from "../table-link/TableLink";
import { QueryStatus } from "../../lib/http-requests";

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

interface IGame {
  id: number;
  map: string;
}
const MAPS = ["de_dust2", "de_nuke", "de_mirage"];
const games = (count: number, from = 1): IGame[] => Array.from({ length: count }, (_, i) => ({ id: from + i, map: MAPS[(from + i) % 3] }));
const COLUMNS: MRT_ColumnDef<IGame>[] = [
  { id: "id", header: "Id", accessorFn: (row) => row.id, Cell: ({ row }) => <TableLink text={`game ${row.original.id}`} to={`/game/${row.original.id}`} /> },
  { id: "map", header: "Map", accessorFn: (row) => row.map },
];
const gameKey = (game: IGame) => String(game.id);

/** The server's games, changed by a test while the page is away */
let served: IGame[];
/** Whether the server is still to answer */
let loading: boolean;

const Games = ({ kept }: { kept: boolean }) => (kept ? <KeptGames /> : <GamesTable />);
const KeptGames = () => <GamesTable memory={useTableMemory("games")} />;
const GamesTable = ({ memory }: { memory?: ReturnType<typeof useTableMemory> }) => {
  const [data, setData] = useState<IGame[]>(loading ? [] : served);
  return (
    <IxigoTable
      columns={COLUMNS}
      data={data}
      state={loading ? QueryStatus.loading : QueryStatus.success}
      sorting={[{ id: "id", desc: true }]}
      columnPinning={{ left: ["id"], right: [] }}
      enableGrouping
      enableColumnFilters
      refetch={() => setData([...served])}
      refreshMsg="refresh"
      memory={memory}
      rowKey={gameKey}
      renderDetailPanel={({ row }) => <p>{`details of ${row.original.id}`}</p>}
    />
  );
};
const Game = () => {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>back</button>;
};
/** What the page wrote into its history entry */
const Entry = () => <output data-testid="entry">{JSON.stringify(useLocation().state)}</output>;
const Tabs = () => {
  const navigate = useNavigate();
  return <button onClick={() => navigate("/")}>new visit</button>;
};
const open = (kept = true, state?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: "/", state }]}>
      <Tabs />
      <Routes>
        <Route path="/" element={<PageMemory key="games"><Games kept={kept} /><Entry /></PageMemory>} />
        <Route path="/game/:id" element={<Game />} />
      </Routes>
    </MemoryRouter>
  );

const shown = () => screen.getAllByRole("link").map((link) => Number(link.textContent?.replace("game ", "")));
const rowOf = (id: number) => screen.getByRole("row", { name: new RegExp(`game ${id} `) });
const nextPage = () => fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
const sortBy = (column: string) => fireEvent.click(within(screen.getByRole("columnheader", { name: new RegExp(column) })).getAllByRole("button")[0]);
const leaveBy = (id: number) => fireEvent.click(screen.getByRole("link", { name: `game ${id}` }));
const back = () => fireEvent.click(screen.getByText("back"));
const refresh = () => fireEvent.click(screen.getByRole("button", { name: "refresh" }));
/** A press anywhere, as every click and tap of a person starts */
const press = () => act(() => void window.dispatchEvent(new Event("pointerdown")));
const answer = () => {
  loading = false;
  refresh();
};
const setRowsPerPage = (rows: number) => {
  fireEvent.mouseDown(screen.getByRole("button", { name: /^Rows per page/ }));
  fireEvent.click(screen.getByRole("option", { name: String(rows) }));
};
/** Time for the library's own timers: the search field opens in steps, and waits for the typing to stop */
const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
const search = async (text: string) => {
  if (!screen.queryByPlaceholderText("Search")) {
    fireEvent.click(screen.getByRole("button", { name: "Show/Hide search" }));
    await wait(50);
  }
  fireEvent.input(screen.getByPlaceholderText("Search"), { target: { value: text } });
  await wait(300);
};

describe("IxigoTable", () => {
  beforeEach(() => {
    served = games(45);
    loading = false;
    window.scrollBy = jest.fn();
  });

  it("opens on its first page and sort without a memory", () => {
    open(false);
    expect(shown()).toEqual([45, 44, 43, 42, 41, 40, 39, 38, 37, 36]);
    expect(rowOf(45)).not.toHaveAttribute("data-row-key");
  });

  it("goes to the first page for a sort of the person", () => {
    open(false);
    nextPage();
    expect(shown()[0]).toBe(35);
    sortBy("Map");
    // The first ten of the fifteen de_dust2; the second page starts with five more of them
    expect(shown()).toEqual([3, 6, 9, 12, 15, 18, 21, 24, 27, 30]);
  });

  it("stays on the page shown when new data comes, and on the last one when it is gone", () => {
    open(false);
    nextPage();
    nextPage();
    served = games(46);
    refresh();
    expect(shown()[0]).toBe(26);
    served = games(12);
    refresh();
    expect(shown()).toEqual([2, 1]);
  });

  it("comes back on the page it was left on, the used row marked", () => {
    open();
    nextPage();
    nextPage();
    leaveBy(21);
    back();
    expect(shown()).toEqual([25, 24, 23, 22, 21, 20, 19, 18, 17, 16]);
    expect(rowOf(21)).toHaveAttribute("aria-current", "true");
    expect(rowOf(20)).not.toHaveAttribute("aria-current");
  });

  it("comes back with its open rows, the used row marked and not its details", () => {
    open();
    fireEvent.click(within(rowOf(43)).getByRole("button", { name: "Expand" }));
    expect(screen.getByText("details of 43")).toBeInTheDocument();
    leaveBy(43);
    back();
    expect(screen.getByText("details of 43")).toBeInTheDocument();
    expect(screen.queryByText("details of 42")).not.toBeInTheDocument();
    const marked = screen.getAllByRole("row").filter((row) => row.hasAttribute("aria-current"));
    expect(marked).toEqual([rowOf(43)]);
  });

  it("opens a search typed after coming back on its first page", async () => {
    open();
    nextPage();
    nextPage();
    nextPage();
    // On the second page of the search too, where it would hold the table
    leaveBy(13);
    back();
    await search("de_nuke");
    expect(shown()).toEqual([43, 40, 37, 34, 31, 28, 25, 22, 19, 16]);
  });

  it("comes back with its search, sort and page", async () => {
    open();
    await search("de_nuke");
    expect(shown()[0]).toBe(43);
    sortBy("Id");
    nextPage();
    const left = shown();
    leaveBy(left[2]);
    back();
    expect(shown()).toEqual(left);
    expect(screen.getByPlaceholderText("Search")).toHaveValue("de_nuke");
  });

  it("follows the used row to the page it moved to, until the person moves", () => {
    open();
    nextPage();
    leaveBy(26);
    served = games(46);
    back();
    expect(shown()).toEqual([26, 25, 24, 23, 22, 21, 20, 19, 18, 17]);
    // Ten more games: the row is on the next page, and the table stays on the one shown
    press();
    served = games(56);
    refresh();
    expect(shown()).toEqual([36, 35, 34, 33, 32, 31, 30, 29, 28, 27]);
  });

  it("lets the person change page after coming back", () => {
    open();
    nextPage();
    leaveBy(30);
    back();
    press();
    nextPage();
    expect(shown()).toEqual([25, 24, 23, 22, 21, 20, 19, 18, 17, 16]);
  });

  it("takes a click with no pointer or key before it, as a screen reader's, for the person's", () => {
    open();
    nextPage();
    leaveBy(30);
    back();
    nextPage();
    expect(shown()).toEqual([25, 24, 23, 22, 21, 20, 19, 18, 17, 16]);
  });

  it("takes a click alone on a column's sort for the person's, though the library stops it on its way up", () => {
    open();
    nextPage();
    // On the second page of the sort too, where it would hold the table
    leaveBy(31);
    back();
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Map/ })).getByRole("button", { name: "Unsorted" }));
    expect(shown()).toEqual([3, 6, 9, 12, 15, 18, 21, 24, 27, 30]);
  });

  it("no longer puts the used row back once a row is opened by a click alone", () => {
    // What the browser says when a table above the row, or a row's details, takes more room
    let grown = () => {};
    window.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        grown = () => callback([], this);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    };
    try {
      open();
      nextPage();
      leaveBy(30);
      back();
      grown();
      expect(window.scrollBy).toHaveBeenCalledTimes(1);
      fireEvent.click(within(rowOf(33)).getByRole("button", { name: "Expand" }));
      expect(screen.getByText("details of 33")).toBeInTheDocument();
      grown();
      expect(window.scrollBy).toHaveBeenCalledTimes(1);
    } finally {
      delete (window as Partial<Window & typeof globalThis>).ResizeObserver;
    }
  });

  it("opens a search on its first page when its text comes with no key and no click", async () => {
    open();
    await search("de_");
    nextPage();
    nextPage();
    nextPage();
    // On the second page of the search too, where it would hold the table
    leaveBy(13);
    back();
    await search("de_nuke");
    expect(shown()).toEqual([43, 40, 37, 34, 31, 28, 25, 22, 19, 16]);
  });

  it("keeps the table on the screen whatever a kept filter's value is", () => {
    for (const value of ["de_nuke", 3, true, null, undefined, "", ["de_nuke", "x"], [null, undefined], [], { a: 1 }, [{ a: 1 }]]) {
      for (const mode of ["contains", "between", "fuzzy", "equals"]) {
        const view = { columnFilters: [{ id: "map", value }], columnFilterFns: { map: mode }, showColumnFilters: true };
        const { unmount } = open(true, { tables: { games: view }, place: null });
        expect(screen.getByRole("table")).toBeInTheDocument();
        unmount();
      }
    }
  });

  it("shows rows being loaded, not an empty table, while the page it was left on is asked again", () => {
    open();
    nextPage();
    nextPage();
    leaveBy(21);
    loading = true;
    back();
    // The header, then ten placeholder rows, each with its closed details
    expect(screen.getAllByRole("row")).toHaveLength(1 + 10 * 2);
    expect(screen.queryByText("No records to display")).not.toBeInTheDocument();
    answer();
    expect(shown()).toEqual([25, 24, 23, 22, 21, 20, 19, 18, 17, 16]);
  });

  it("says that a table is empty once it is known", () => {
    served = [];
    open(false);
    expect(screen.getByText("No records to display")).toBeInTheDocument();
  });

  it("takes the rows per page chosen while the rows are being loaded", () => {
    loading = true;
    open(false);
    setRowsPerPage(25);
    answer();
    expect(shown()).toHaveLength(25);
  });

  it("keeps the pinned columns only once the person changed them", async () => {
    open();
    leaveBy(45);
    back();
    expect(screen.getByTestId("entry")).toHaveTextContent('"games"');
    expect(screen.getByTestId("entry")).not.toHaveTextContent("columnPinning");
    fireEvent.click(within(screen.getByRole("columnheader", { name: /Map/ })).getByRole("button", { name: "Column Actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Pin to left" }));
    await wait(300);
    leaveBy(45);
    back();
    expect(screen.getByTestId("entry")).toHaveTextContent('"columnPinning":{"left":["id","map"],"right":[]}');
  });

  it("starts afresh on a new visit", () => {
    open();
    nextPage();
    leaveBy(35);
    fireEvent.click(screen.getByText("new visit"));
    expect(shown()[0]).toBe(45);
    expect(rowOf(45)).not.toHaveAttribute("aria-current");
  });

  it("keeps nothing for a link opened in a new tab", () => {
    open();
    nextPage();
    fireEvent.click(screen.getByRole("link", { name: "game 30" }), { ctrlKey: true });
    expect(shown()[0]).toBe(35);
    expect(screen.getByTestId("entry")).toHaveTextContent("null");
  });
});
