import axios from "axios";
import { useMutation, useQuery, useQueryClient } from "react-query";
import { UI_CONTEXT_PATH } from "../../lib/constants";
import { ISession } from "./interfaces";
import { NOBODY, readSession, signInAddress } from "./session";

const KEY = ["session"];
const SESSION_PATH = `${UI_CONTEXT_PATH}/session`;

export interface ISessionState {
  session: ISession;
  /** The host has not said yet who is signed in */
  isLoading: boolean;
  signIn: () => void;
  signOut: () => void;
  askAgain: () => void;
}

export const useSession = (): ISessionState => {
  const client = useQueryClient();
  // A host that does not answer refuses nothing by it: the calls themselves say what is refused
  const query = useQuery(KEY, async () => readSession((await axios.get<unknown>(SESSION_PATH)).data), { retry: 1, refetchOnWindowFocus: true });
  const out = useMutation(async () => await axios.post(`${SESSION_PATH}/end`), {
    // What was read as somebody of the group does not stay on the page of who is not
    onSettled: () => client.invalidateQueries(),
  });

  return {
    session: query.data ?? NOBODY,
    isLoading: query.isLoading,
    signIn: () => window.location.assign(signInAddress(UI_CONTEXT_PATH, window.location.pathname, window.location.search)),
    signOut: () => out.mutate(),
    askAgain: () => client.invalidateQueries(KEY),
  };
};
