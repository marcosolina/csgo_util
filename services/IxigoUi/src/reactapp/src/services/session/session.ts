import { ISession } from "./interfaces";

/** Nobody is signed in and nothing is asked: what the page goes by when the host does not say */
export const NOBODY: ISession = { can_sign_in: false, is_asked: false, steam_id: null, name: null, in_group: null };

/** What somebody may do with what is for the group */
export enum GroupAccess {
  granted = "granted",
  signIn = "signIn",
  notInGroup = "notInGroup",
  unknown = "unknown",
}

export const accessOf = (session: ISession): GroupAccess => {
  if (!session.is_asked || session.in_group) return GroupAccess.granted;
  if (!session.steam_id) return GroupAccess.signIn;
  return session.in_group === null ? GroupAccess.unknown : GroupAccess.notInGroup;
};

/** The host's answer; the dev server answers with a page of its own, which is not one */
export const readSession = (answer: unknown): ISession =>
  typeof answer === "object" && answer !== null && "can_sign_in" in answer ? (answer as ISession) : NOBODY;

const FAILED = "signin";

/** Whether the address says that a sign-in did not go well (?signin=failed) */
export const hasFailed = (search: string): boolean => new URLSearchParams(search).get(FAILED) === "failed";

/** The address without it */
export const withoutFailure = (search: string): string => {
  const rest = new URLSearchParams(search);
  rest.delete(FAILED);
  const text = rest.toString();
  return text ? `?${text}` : "";
};

/** Where a click on "Sign in" goes; Steam sends the browser back to the page it began on */
export const signInAddress = (contextPath: string, pathname: string, search: string): string =>
  `${contextPath}/session/steam?from=${encodeURIComponent(pathname + withoutFailure(search))}`;
