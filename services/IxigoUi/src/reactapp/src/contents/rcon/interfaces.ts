import { SvgIconTypeMap } from "@mui/material";
import { OverridableComponent } from "@mui/material/OverridableComponent";
import { QueryStatus } from "react-query";
import { NotistackVariant } from "../../lib/constants";
import { IRconRequest, IRconResponse } from "../../services";

export interface IRconMessage {
  message: string;
  variant: NotistackVariant;
}

export interface IUseRconContentResult {
  /** `tell` makes the message of the game server's answer, in place of "the game server ran the command" */
  sendCommand: (request: IRconRequest, tell?: (answer: string) => IRconMessage) => void;
  errorFields: string[];
  request: IRconRequest;
  setRequest: (request: IRconRequest) => void;
  rconResponse?: IRconResponse;
  queryState: QueryStatus;
  /** The RCON password typed on the page, kept for this tab only; sent with every command */
  password: string;
  setPassword: (password: string) => void;
}

export interface IRconCommand {
  cmd: string;
  cmdKey: string;
  image?: string;
  icon?: () => React.ReactNode;
}

export interface IRconCommandProps {
  cmd: string;
  label: string;
  image?: string;
  icon?: OverridableComponent<SvgIconTypeMap<{}, "svg">> & { muiName: string };
}
