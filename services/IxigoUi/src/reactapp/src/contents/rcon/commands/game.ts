import { IRconCmdsGroup } from "./interfaces";

export const RCON_GAME: IRconCmdsGroup = {
  languagePrefix: "page.rcon.commands.groups.game",
  cmds: [
    {
      cmd: "status",
      cmdKey: "status",
    },
    {
      cmd: "mp_restartgame 5",
      cmdKey: "mp_restartgame",
    },
    {
      cmd: "mp_pause_match",
      cmdKey: "pause",
    },
    {
      cmd: "mp_unpause_match",
      cmdKey: "unpause",
    },
    {
      cmd: "exit",
      cmdKey: "exit",
    },
  ],
};
