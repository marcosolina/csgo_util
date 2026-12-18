import { IMatchStats } from "./interfaces";

/** The demo's file name from the path the server stores: its last part */
export const demoFileOf = (path: string): string => path.split(/[\\/]/).pop() ?? path;

/** Each match's demo file name, by match id */
export const demoFilesOf = (rows: IMatchStats[] | undefined): Map<number, string> =>
  new Map((rows ?? []).filter((row) => !!row.match_filename).map((row) => [row.match_id, demoFileOf(row.match_filename)]));
