/**
 * The command that sets the teams on the CS2 server: our plugin's `ixigo_move` (plugins/IxigoPlugin) puts the listed
 * players (64-bit Steam IDs, comma separated) on T and every other human on CT, then restarts the game. The Discord
 * bot's balance sends the same.
 */
export const moveCommand = (terroristSteamIds: string[]): string => `ixigo_move ${terroristSteamIds.join(",")}`;
