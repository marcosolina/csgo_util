/**
 * The command that sets the teams on the CS2 server: our plugin's `ixigo_move` (plugins/IxigoPlugin) puts the listed
 * players (64-bit Steam IDs, comma separated) on T and everybody else who plays on CT, spectators left alone, then
 * restarts the game. "-" is a team of nobody. The Discord bot sends both teams.
 */
export const moveCommand = (terroristSteamIds: string[]): string => `ixigo_move ${terroristSteamIds.join(",") || "-"}`;

/**
 * How many players the plugin moved, a line "ixigo_move N" in its answer. Undefined when it does not say: the game does not
 * have the plugin loaded, or has one from before iteration 19.
 */
export const readMoved = (answer: string): number | undefined => {
  const found = /^ixigo_move (\d+)\s*$/m.exec(answer);
  return found ? Number(found[1]) : undefined;
};
