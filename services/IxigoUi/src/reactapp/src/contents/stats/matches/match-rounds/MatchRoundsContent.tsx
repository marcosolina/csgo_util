import { MRT_ColumnDef } from "material-react-table";
import { useMatchRoundsContent } from "./useMatchRoundsContent";
import { IMatchRoundContentRequest, ITableRound } from "./interfaces";
import IxigoTable from "../../../../common/material-table/IxigoTable";
import { useTableMemory } from "../../../../common/material-table/page-memory";

const roundKey = (round: object) => String((round as ITableRound).round);

const MatchRoundsContent: React.FC<IMatchRoundContentRequest> = ({ match_id }) => {
  const { columns, data, state, renderDetailPanel } = useMatchRoundsContent({ match_id });
  const memory = useTableMemory("rounds");

  return (
    <IxigoTable
      state={state}
      columns={columns as MRT_ColumnDef<object>[]}
      data={data}
      enableColumnActions={false}
      enableColumnFilters={false}
      enableTableHead={true}
      enableTopToolbar={false}
      enableBottomToolbar={false}
      enableGlobalFilter={false}
      enableFullScreenToggle={false}
      enableHiding={false}
      enablePagination={false}
      renderDetailPanel={renderDetailPanel}
      memory={memory}
      rowKey={roundKey}
      sorting={[{ id: "round", desc: false }]}
    />
  );
};

export default MatchRoundsContent;
