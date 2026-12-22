import { useTranslation } from "react-i18next";
import { useMatchContent } from "./useMatchContent";
import IxigoTable from "../../../common/material-table/IxigoTable";
import { useTableMemory } from "../../../common/material-table/page-memory";
import { IMatchResults } from "../../../services";

const STRING_PREFIX = "page.stats.match";

/** A match's date and map: its number changes when a deploy reads every demo again */
const matchKey = (match: IMatchResults) => `${match.match_date}|${match.mapname}`;

const MatchContent = () => {
  const { t } = useTranslation();
  const { columns, data, state, refetch } = useMatchContent();
  const memory = useTableMemory("matches");

  return (
    <IxigoTable
      title={t(`${STRING_PREFIX}.title`) as string}
      columns={columns}
      data={data}
      sorting={[{ id: "match_date", desc: true }]}
      state={state}
      refetch={refetch}
      memory={memory}
      rowKey={matchKey}
      enableGrouping={true}
      enableColumnFilters={true}
      enableFilterMatchHighlighting={false}
      errorMsg={t(`${STRING_PREFIX}.error-loading-data`) as string}
      refreshMsg={t(`${STRING_PREFIX}.refresh-data`) as string}
    />
  );
};

export default MatchContent;
