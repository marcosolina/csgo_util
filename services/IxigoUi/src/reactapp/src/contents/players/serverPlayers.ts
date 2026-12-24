/** Our CS2 plugin's command that lists the humans on the server (plugins/IxigoPlugin); the Discord bot reads the same answer */
export const PLAYERS_COMMAND = "ixigo_players";

export interface IServerPlayer {
  steam_id: string;
  team: "T" | "CT" | "SPECTATOR" | "NONE";
  user_name: string;
}

/**
 * The players in the command's answer: a line "ixigo_players N", then a JSON object a line for each, the game's own
 * lines between them. Null when it is not the whole list: a plugin without the command.
 */
export const readServerPlayers = (answer: string): IServerPlayer[] | null => {
  const lines = answer.split(/\r?\n/).map((line) => line.trim());
  const count = lines.map((line) => /^ixigo_players (\d+)$/.exec(line)).find((found) => found);
  const players = lines.filter((line) => line.startsWith("{")).flatMap((line) => readPlayer(line) ?? []);
  return count && players.length === Number(count[1]) ? players : null;
};

const readPlayer = (line: string): IServerPlayer | null => {
  try {
    const player = JSON.parse(line) as IServerPlayer;
    return /^\d+$/.test(player.steam_id) && typeof player.user_name === "string" ? player : null;
  } catch {
    return null;
  }
};

/**
 * Whom the button picks: who plays or is still choosing a side, spectators left out as the Discord bot does. `unknown`
 * are those the statistics do not have, so not in the page's list: the teams cannot be made with them. `isAnybodyPlaying`
 * is false on an empty server and on one with spectators alone.
 */
export const pickPlayers = (onServer: IServerPlayer[], inList: string[]) => {
  const playing = onServer.filter((player) => player.team !== "SPECTATOR");
  return {
    isAnybodyPlaying: playing.length > 0,
    picked: playing.filter((player) => inList.includes(player.steam_id)),
    unknown: playing.filter((player) => !inList.includes(player.steam_id)),
  };
};
