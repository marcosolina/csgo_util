import { useMemo } from "react";
import { demoFilesOf } from "./matchDemos";
import { MATCH_STATS_REQUEST } from "./requests";
import { useGetStats } from "./useStats";

/**
 * The demo file of every match, or of one match, by match id (IX-038, IX-039): the statistics' MATCH_RESULTS has no
 * file name, MATCH_STATS has it. Empty until it answers, and when it fails (the pages then show no Watch button).
 */
export const useMatchDemoFiles = (matchId?: number): { files: Map<number, string>; refetch: () => void } => {
  const { data, refetch } = useGetStats(matchId === undefined ? MATCH_STATS_REQUEST : { ...MATCH_STATS_REQUEST, queryParams: { match_id: matchId } });
  const rows = data?.data?.view_data;
  const files = useMemo(() => demoFilesOf(rows), [rows]);
  return { files, refetch };
};
