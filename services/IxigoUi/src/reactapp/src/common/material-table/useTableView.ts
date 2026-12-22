import { MRT_Row, MRT_TableInstance, MRT_TableState, MRT_Updater, MaterialReactTableProps } from "material-react-table";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ColumnPinningState, IUseTableViewRequest, IUseTableViewResult, PaginationState } from "./interfaces";
import { ITableView, pageToShow, ROW_ATTRIBUTE, rowAddress, tableViewOf } from "./page-memory";

const FIRST_PAGE: PaginationState = { pageIndex: 0, pageSize: 10 };

const resolve = <TValue>(updater: MRT_Updater<TValue>, previous: TValue): TValue =>
  updater instanceof Function ? updater(previous) : updater;

/**
 * Something the person chooses on the table (a sort, a search...). `onChange` runs only when the choice is another
 * one: the library sets some of them again with the same value. Compared as text, because it also changes a range
 * filter's value in place.
 */
const useChoice = <TValue>(initial: TValue, onChange: () => void): [TValue, (updater: MRT_Updater<TValue>) => void] => {
  const [value, setValue] = useState(initial);
  const latest = useRef(value);
  const text = useRef(JSON.stringify(value));
  const choose = useCallback(
    (updater: MRT_Updater<TValue>) => {
      latest.current = resolve(updater, latest.current);
      setValue(latest.current);
      const chosen = JSON.stringify(latest.current);
      if (chosen !== text.current) {
        text.current = chosen;
        onChange();
      }
    },
    [onChange]
  );
  return [value, choose];
};

const isSame = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

const viewOf = <T extends object>(state: MRT_TableState<T>, startPinning: ColumnPinningState | undefined): ITableView => ({
  pagination: state.pagination,
  sorting: state.sorting,
  grouping: state.grouping,
  columnFilters: state.columnFilters,
  columnFilterFns: state.columnFilterFns,
  globalFilter: state.globalFilter ?? "",
  showColumnFilters: state.showColumnFilters,
  showGlobalFilter: state.showGlobalFilter,
  columnVisibility: state.columnVisibility,
  columnOrder: state.columnOrder,
  expanded: state.expanded,
  ...(!isSame(state.columnPinning, startPinning) && { columnPinning: state.columnPinning }),
});

/**
 * What a table shows of its data: the page, the sort, the groups, the filters and the search are held here rather than
 * by the library, which goes back to the page the table started on whenever the data or a filter changes (a table
 * that came back on page 3 then opened every search on page 3). Here a choice of the person goes to the first page,
 * and new data stays on the page shown. With `memory`, the table starts as it was left and is kept again as the page
 * is left (IX-073).
 */
export const useTableView = <T extends object>(request: IUseTableViewRequest<T>): IUseTableViewResult<T> => {
  const { columns, data, enablePagination, start, memory, rowKey } = request;
  const table = useRef<MRT_TableInstance<T> | null>(null);
  const [kept] = useState(() => tableViewOf(memory?.view, columns.map((column) => String(column.id ?? column.accessorKey))));

  const [pagination, setPagination] = useState<PaginationState>(kept.pagination ?? start.pagination ?? FIRST_PAGE);
  const toFirstPage = useCallback(() => setPagination((shown) => (shown.pageIndex === 0 ? shown : { ...shown, pageIndex: 0 })), []);
  const [sorting, onSortingChange] = useChoice(kept.sorting ?? start.sorting ?? [], toFirstPage);
  const [grouping, onGroupingChange] = useChoice(kept.grouping ?? start.grouping ?? [], toFirstPage);
  const [columnFilters, onColumnFiltersChange] = useChoice(kept.columnFilters ?? [], toFirstPage);
  const [globalFilter, onGlobalFilterChange] = useChoice<string | undefined>(kept.globalFilter || undefined, toFirstPage);
  // The library works out each column's mode as the table starts: held here only once one was chosen
  const [columnFilterFns, setColumnFilterFns] = useState<MRT_TableState<T>["columnFilterFns"] | undefined>(kept.columnFilterFns as MRT_TableState<T>["columnFilterFns"]);

  // As the table opened: turning the phone later changes what a new table would pin, not what this one does
  const [startPinning] = useState(start.columnPinning);

  const rowCount = data?.length ?? 0;

  useEffect(() => memory?.register(() => viewOf(table.current!.getState(), startPinning)), [memory, startPinning]);

  const addressOf = useCallback(
    (row: MRT_Row<T>): string | undefined => memory && rowKey && rowAddress(memory.name, row.getIsGrouped() ? row.id : rowKey(row.original)),
    [memory, rowKey]
  );

  // After every change of what is shown: the page may have to change with it, since the used row moved while the person
  // was away or the last page is gone; then the used row goes back to its place on the screen
  useLayoutEffect(() => {
    if (table.current && rowCount > 0 && enablePagination !== false) {
      const rows = table.current.getPrePaginationRowModel().rows;
      const usedRowAt = memory?.usedRow && memory.isHeld() ? rows.findIndex((row) => addressOf(row) === memory.usedRow) : -1;
      const pageIndex = pageToShow(pagination.pageIndex, pagination.pageSize, rows.length, usedRowAt);
      if (pageIndex !== pagination.pageIndex) {
        setPagination({ ...pagination, pageIndex });
        return;
      }
    }
    memory?.settle();
  }, [data, columns, sorting, grouping, columnFilters, columnFilterFns, globalFilter, pagination, rowCount, enablePagination, memory, addressOf]);

  const tableProps: IUseTableViewResult<T>["tableProps"] = {
    tableInstanceRef: table,
    autoResetPageIndex: false,
    // While the data loads the library asks for the first page, since the shown one is beyond no rows at all: only a
    // choice of the rows per page counts then
    onPaginationChange: (updater) =>
      setPagination((shown) => {
        const asked = resolve(updater, shown);
        return rowCount > 0 || asked.pageSize !== shown.pageSize ? asked : shown;
      }),
    onSortingChange,
    onGroupingChange,
    onColumnFiltersChange,
    onGlobalFilterChange,
    onColumnFilterFnsChange: (updater) => {
      setColumnFilterFns(resolve(updater, table.current!.getState().columnFilterFns));
      toFirstPage();
    },
  };

  const rowProps: MaterialReactTableProps<T>["muiTableBodyRowProps"] | undefined =
    memory && rowKey
      ? ({ row, isDetailPanel }) => {
          // The library asks again for the row that holds the row's detail panel
          if (isDetailPanel) return {};
          const address = addressOf(row);
          const used = address === memory.usedRow;
          return { [ROW_ATTRIBUTE]: address, selected: used, "aria-current": used ? "true" : undefined };
        }
      : undefined;

  return {
    kept,
    tableProps,
    rowProps,
    state: { pagination, sorting, grouping, columnFilters, globalFilter, ...(columnFilterFns && { columnFilterFns }) },
  };
};
