import { IScreenPlace } from "../../../lib/scroll";
import { ColumnPinningState, ColumnSort, PaginationState } from "../interfaces";

export interface IKeptFilter {
  id: string;
  value: unknown;
}

/** What a person can set on a table, as it is kept while they are on another page */
export interface ITableView {
  pagination: PaginationState;
  sorting: ColumnSort[];
  grouping: string[];
  columnFilters: IKeptFilter[];
  /** Each column's filter mode (contains, starts with...) */
  columnFilterFns: Record<string, string>;
  globalFilter: string;
  showColumnFilters: boolean;
  showGlobalFilter: boolean;
  columnVisibility: Record<string, boolean>;
  /** Only when the person changed it: a table pins fewer columns by itself on a phone held upright */
  columnPinning?: ColumnPinningState;
  columnOrder: string[];
  /** The open groups and the open rows; `true` for all of them */
  expanded: true | Record<string, boolean>;
}

/** The row a page was left from, and where it was */
export interface IRowPlace extends IScreenPlace {
  /** The row's address, `<table>:<row key>` */
  row: string;
  /** How far its table was scrolled sideways, in CSS pixels */
  left: number;
}

/** Written into a page's history entry as the page is left, read once when it comes back */
export interface IPageView {
  /** Each table's view by the table's name, not checked yet: see `tableViewOf` */
  tables: Record<string, unknown>;
  place: IRowPlace | null;
}

export interface IPageMemory {
  /** The page as it was left; null on a new visit */
  kept: IPageView | null;
  /** Adds a table to what the page keeps; the answer takes it out again */
  register: (table: string, view: () => ITableView) => () => void;
  /** Writes the page into its history entry; to call just before leaving, with the button or link used */
  remember: (used: Element) => void;
  /** Whether the used row is still to be kept in its place: until the person scrolls, clicks, taps or types */
  isHeld: () => boolean;
  /** Puts the used row where it was on the screen, while it is held */
  settle: () => void;
}

/** One table's side of the page's memory */
export interface ITableMemory extends Pick<IPageMemory, "isHeld" | "settle"> {
  name: string;
  /** The table's view as it was left, not checked yet; undefined on a new visit */
  view: unknown;
  /** The address of the row the page was left from, when it is one of this table's; else null */
  usedRow: string | null;
  register: (view: () => ITableView) => () => void;
}
