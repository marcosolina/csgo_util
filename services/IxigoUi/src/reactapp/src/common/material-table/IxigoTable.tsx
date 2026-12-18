import { Box, IconButton, Tooltip, Typography, useMediaQuery, useTheme } from "@mui/material";
import { IxigoTableProps } from ".";
import RefreshIcon from "@mui/icons-material/Refresh";
import MaterialReactTable from "material-react-table";
import { QueryStatus } from "../../lib/http-requests";
import { useTranslation } from "react-i18next";
import { phonePinnedColumns } from "./phonePinning";

const IxigoTable = <T extends object>(props: IxigoTableProps<T>) => {
  const { t } = useTranslation();
  const {
    columns,
    data,
    state,
    refetch,
    title,
    errorMsg,
    refreshMsg,
    sorting,
    columnPinning,
    enableGrouping,
    enableColumnFilters,
    enableFilterMatchHighlighting,
    columnVisibility,

    enableColumnActions,
    enablePagination,
    enableSorting,
    enableBottomToolbar,
    enableTopToolbar,
    enableGlobalFilter,
    enableFullScreenToggle,
    enableHiding,
    enableTableHead,
    enableColumnOrdering,
    muiTableBodyRowProps,
    pagination,
    renderTopToolbarCustomActions,
    renderDetailPanel,
    grouping,
    expanded,
  } = props;

  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down("sm"), { noSsr: true });
  const pinning = columnPinning || { left: [], right: [] };
  const initialPinning = phone ? { left: phonePinnedColumns(pinning.left), right: [] } : pinning;

  let bodyProps;
  if (muiTableBodyRowProps) {
    bodyProps = { hover: false };
  }

  const customAction = !!refetch
    ? () => (
        <Tooltip arrow title={refreshMsg || t(`generic-info.reload`)}>
          <IconButton onClick={refetch}>
            <RefreshIcon />
          </IconButton>
        </Tooltip>
      )
    : undefined;

  return (
    <>
      {title && (
        <Box textAlign="center">
          <Typography variant="h5">{title}</Typography>
        </Box>
      )}
      <MaterialReactTable
        columns={columns}
        data={data}
        initialState={{
          showColumnFilters: false,
          // Never undefined: the column menu reads it, and without it the page went blank as the menu opened
          columnVisibility: columnVisibility || {},
          density: "compact",
          expanded: expanded || {},
          pagination: pagination || { pageIndex: 0, pageSize: 10 },
          sorting: sorting,
          columnPinning: initialPinning,
          grouping: grouping || [],
        }}
        enableGrouping={enableGrouping}
        enableColumnFilters={enableColumnFilters}
        enableFilterMatchHighlighting={enableFilterMatchHighlighting}
        enableColumnFilterModes
        enableDensityToggle={false}
        enablePinning={enableHiding !== false}
        enableMultiSort
        enableColumnDragging={false}
        enableColumnOrdering={enableColumnOrdering}
        enableFullScreenToggle={enableFullScreenToggle}
        enablePagination={enablePagination}
        enableHiding={enableHiding}
        enableTableHead={enableTableHead}
        renderDetailPanel={renderDetailPanel}
        enableColumnActions={enableColumnActions}
        enableSorting={enableSorting}
        enableBottomToolbar={enableBottomToolbar}
        enableTopToolbar={enableTopToolbar}
        muiTableBodyRowProps={bodyProps}
        enableGlobalFilter={enableGlobalFilter !== undefined ? enableGlobalFilter : true}
        muiToolbarAlertBannerProps={
          state === QueryStatus.error
            ? {
                color: "error",
                children: errorMsg || t(`error.generic.message`),
              }
            : undefined
        }
        renderTopToolbarCustomActions={renderTopToolbarCustomActions || customAction}
        rowCount={data?.length ?? 0}
        state={{
          isLoading: state === QueryStatus.loading,
          showAlertBanner: state === QueryStatus.error,
          showProgressBars: state === QueryStatus.loading,
        }}
      />
    </>
  );
};

export default IxigoTable;
