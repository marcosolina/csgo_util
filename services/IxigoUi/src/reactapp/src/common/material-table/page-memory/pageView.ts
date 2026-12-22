import { IPageView, IRowPlace, ITableView } from "./interfaces";

type Shape = Record<string, unknown>;

const isObject = (value: unknown): value is Shape => typeof value === "object" && value !== null && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isStrings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
const isRecordOf = (value: unknown, type: "string" | "boolean"): boolean => isObject(value) && Object.values(value).every((item) => typeof item === type);
const isListOf = (value: unknown, check: (item: Shape) => boolean): boolean => Array.isArray(value) && value.every((item) => isObject(item) && check(item));

const isPlain = (value: unknown): boolean => ["string", "number", "boolean"].includes(typeof value);
/** What a filter can hold: a text, a number, a checkbox, or a range, whose ends may be empty; the library fails on others */
const isFilterValue = (value: unknown): boolean => isPlain(value) || (Array.isArray(value) && value.every((end) => end === undefined || isPlain(end)));

/** What each part of a view must look like to be given to the table; the table's own start takes the others' place */
const CHECKS: Record<keyof ITableView, (value: unknown) => boolean> = {
  pagination: (value) =>
    isObject(value) && Number.isInteger(value.pageIndex) && Number(value.pageIndex) >= 0 && Number.isInteger(value.pageSize) && Number(value.pageSize) > 0,
  sorting: (value) => isListOf(value, (sort) => typeof sort.id === "string" && typeof sort.desc === "boolean"),
  grouping: isStrings,
  columnFilters: (value) => isListOf(value, (filter) => typeof filter.id === "string" && isFilterValue(filter.value)),
  columnFilterFns: (value) => isRecordOf(value, "string"),
  globalFilter: (value) => typeof value === "string",
  showColumnFilters: (value) => typeof value === "boolean",
  showGlobalFilter: (value) => typeof value === "boolean",
  columnVisibility: (value) => isRecordOf(value, "boolean"),
  columnPinning: (value) => isObject(value) && [value.left, value.right].every((side) => side === undefined || isStrings(side)),
  columnOrder: isStrings,
  expanded: (value) => value === true || isRecordOf(value, "boolean"),
};

/**
 * A table's view as it was left, only the parts that still make sense. A group by a column the table no longer has
 * (after a deploy) is dropped, since the library fails on one; it ignores an unknown column everywhere else, and must
 * be let: a table whose columns come with its data does not have them yet when its view is read.
 */
export const tableViewOf = (kept: unknown, columns: string[]): Partial<ITableView> => {
  if (!isObject(kept)) return {};
  const view = Object.fromEntries(Object.entries(CHECKS).filter(([part, check]) => check(kept[part])).map(([part]) => [part, kept[part]])) as Partial<ITableView>;
  return view.grouping ? { ...view, grouping: view.grouping.filter((column) => columns.includes(column)) } : view;
};

const placeOf = (value: unknown): IRowPlace | null =>
  isObject(value) && typeof value.row === "string" && isFiniteNumber(value.top) && isFiniteNumber(value.windowHeight) && isFiniteNumber(value.left)
    ? { row: value.row, top: value.top, windowHeight: value.windowHeight, left: value.left }
    : null;

/** What a page wrote into its history entry as it was left, if it is that; null otherwise */
export const pageViewOf = (state: unknown): IPageView | null =>
  isObject(state) && isObject(state.tables) ? { tables: state.tables, place: placeOf(state.place) } : null;

/** A row's address on a page of several tables */
export const rowAddress = (table: string, key: string): string => `${table}:${key}`;

/** The page a table must open on: the used row's while it is held (it may have moved), else never past the last one */
export const pageToShow = (pageIndex: number, pageSize: number, rows: number, usedRowAt: number): number =>
  usedRowAt >= 0 ? Math.floor(usedRowAt / pageSize) : Math.min(pageIndex, Math.max(0, Math.ceil(rows / pageSize) - 1));
