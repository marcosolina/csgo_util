import { QueryStatus } from "react-query";
import { IxigoResponse } from "../../lib/http-requests";

/**
 * A console command for the game server, with the RCON password rcon-api asks of every caller (401 RCON00012 without
 * the right one); rcon-api sends it to the game server of its own settings.
 */
export interface IRconRequest {
  rcon_command: string;
  rcon_passw?: string;
}

export interface ISendRconCommand {
  sendCommand: (request: IRconRequest) => void;
  status: QueryStatus;
  response?: IxigoResponse<IRconResponse>;
}

export interface IRconResponse {
  rcon_response: string;
}
