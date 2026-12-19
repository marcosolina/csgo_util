import { QueryStatus } from "react-query";
import { IxigoResponse } from "../../lib/http-requests";

/** A console command for the game server: rcon-api sends it to the game server, with the password, of its own settings. */
export interface IRconRequest {
  rcon_command: string;
}

export interface ISendRconCommand {
  sendCommand: (request: IRconRequest) => void;
  status: QueryStatus;
  response?: IxigoResponse<IRconResponse>;
}

export interface IRconResponse {
  rcon_response: string;
}
