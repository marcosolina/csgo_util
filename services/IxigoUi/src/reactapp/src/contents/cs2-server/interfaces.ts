import { ICs2Map } from "../../services/cs2-maps";

export interface IUseCs2ServerContentResult {
  maps: ICs2Map[];
  isLoading: boolean;
  isError: boolean;
}
