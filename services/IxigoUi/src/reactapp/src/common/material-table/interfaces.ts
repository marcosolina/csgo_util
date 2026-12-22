import { MaterialReactTableProps, MRT_ColumnDef, MRT_Row, MRT_TableInstance, MRT_TableState } from "material-react-table";
import { ReactNode } from "react";
import { QueryStatus } from "react-query";
import { ITableMemory, ITableView } from "./page-memory/interfaces";

export interface ColumnSort {
  id: string;
  desc: boolean;
}

export interface ColumnPinningState {
  left?: string[];
  right?: string[];
}

export interface PaginationState {
  pageIndex: number;
  pageSize: number;
}

export interface IxigoTableProps<T extends Record<string, any>> {
  state: QueryStatus;
  columns: MRT_ColumnDef<T>[];
  data: T[];
  sorting: ColumnSort[];
  columnPinning?: ColumnPinningState;

  pagination?: PaginationState;

  enableColumnActions?: boolean;
  enableColumnFilters?: boolean;
  enablePagination?: boolean;
  enableSorting?: boolean;
  enableBottomToolbar?: boolean;
  enableTopToolbar?: boolean;
  enableGlobalFilter?: boolean;
  enableFullScreenToggle?: boolean;
  enableHiding?: boolean;
  muiTableBodyRowProps?: boolean;
  enableTableHead?: boolean;
  enableColumnOrdering?: boolean;
  expanded?: true | Record<string, boolean>;

  grouping?: string[];

  renderTopToolbarCustomActions?: (props: { table: MRT_TableInstance<T> }) => ReactNode;
  refetch?: () => void;
  title?: string;
  errorMsg?: string;
  refreshMsg?: string;

  enableGrouping?: boolean;
  enableFilterMatchHighlighting?: boolean;

  columnVisibility?: Record<string, boolean>;

  renderDetailPanel?: (props: { row: MRT_Row<T>; table: MRT_TableInstance<T> }) => ReactNode;

  /** Keeps the table as it was left when the page comes back (`useTableMemory`); the table starts afresh without it */
  memory?: ITableMemory;
  /** What tells a row from the others for good, a deploy included: the memory finds the row the page was left from by it */
  rowKey?: (row: T) => string;
}

export interface IUseTableViewRequest<T extends Record<string, any>> extends Pick<IxigoTableProps<T>, "columns" | "data" | "enablePagination" | "memory" | "rowKey"> {
  /** How the table starts on a new visit */
  start: Pick<IxigoTableProps<T>, "sorting" | "grouping" | "pagination" | "columnPinning">;
}

export interface IUseTableViewResult<T extends Record<string, any>> {
  /** The view the table comes back with, for what the library itself holds; empty on a new visit */
  kept: Partial<ITableView>;
  tableProps: Pick<
    MaterialReactTableProps<T>,
    | "tableInstanceRef"
    | "autoResetPageIndex"
    | "onPaginationChange"
    | "onSortingChange"
    | "onGroupingChange"
    | "onColumnFiltersChange"
    | "onGlobalFilterChange"
    | "onColumnFilterFnsChange"
  >;
  /** A row's address, and the mark on the row the page was left from; undefined without a memory */
  rowProps: Extract<MaterialReactTableProps<T>["muiTableBodyRowProps"], Function> | undefined;
  state: Partial<MRT_TableState<T>>;
}
