import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SnackbarKey, useSnackbar } from "notistack";
import { useCheckErrorsInResponse } from "../../lib/http-requests/httpRequests";
import { NotistackVariant } from "../../lib/constants";
import { IRconRequest, IRconResponse, useSendRconCommand } from "../../services";
import { IRconMessage, IUseRconContentResult } from "./interfaces";

const DEFAULT_STATE: IRconRequest = {
  rcon_command: "",
};

/** The tab's own storage: the password goes when the tab closes, and no other tab or visit sees it */
const PASSWORD_KEY = "ixigo.rcon.password";
const storedPassword = (): string => {
  try {
    return window.sessionStorage.getItem(PASSWORD_KEY) ?? "";
  } catch {
    return "";
  }
};

/**
 * The game server's console, shared by the pages that send it commands (the CS2 server page, the Teams page): every
 * command goes to rcon-api with the RCON password typed on the page (rcon-api refuses a command without the right one,
 * RCON00012), and rcon-api sends it to the game server of its own settings. Sending shows a message and clears the
 * previous answer; a command that ran shows a message (the sender's own reading of the answer, if it has one), a failure
 * shows rcon-api's error; the CS2 server page also shows an answer with text. A 200 with no answer is not rcon-api's (it
 * always answers one): a failure too.
 */
export const useRconContent = (): IUseRconContentResult => {
  const { t } = useTranslation();
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();
  const rconHook = useSendRconCommand();
  const { checkResp } = useCheckErrorsInResponse();
  const checkRespFunc = useRef(checkResp);
  const send = rconHook.sendCommand;

  const [errorFields, setErrorFields] = useState<string[]>([]);
  const [rconResponse, setRconResponse] = useState<IRconResponse>();

  const [request, setRequest] = useState<IRconRequest>(DEFAULT_STATE);
  const [password, setPasswordState] = useState<string>(storedPassword);
  const setPassword = useCallback((value: string) => {
    setPasswordState(value);
    try {
      if (value) {
        window.sessionStorage.setItem(PASSWORD_KEY, value);
      } else {
        window.sessionStorage.removeItem(PASSWORD_KEY);
      }
    } catch {
      // a browser without storage keeps it in the page only
    }
  }, []);

  // "Sending..." stays until the answer comes, then gives way to the outcome: one message per command
  const sending = useRef<SnackbarKey>();
  const stopSending = useCallback(() => {
    if (sending.current !== undefined) {
      closeSnackbar(sending.current);
      sending.current = undefined;
    }
  }, [closeSnackbar]);

  const tellAnswer = useRef<(answer: string) => IRconMessage>();
  const sendCommand = useCallback(
    (command: IRconRequest, tell?: (answer: string) => IRconMessage) => {
      tellAnswer.current = tell;
      setRconResponse(undefined);
      stopSending();
      sending.current = enqueueSnackbar(t("page.rcon.sendingCommand"), { variant: NotistackVariant.info, persist: true });
      send({ ...command, rcon_passw: password });
    },
    [send, enqueueSnackbar, stopSending, t, password]
  );

  useEffect(() => {
    if (rconHook.status === "error") {
      stopSending();
    }
  }, [rconHook.status, stopSending]);

  // Each answer handled once, whatever else makes this effect run again
  const handled = useRef<unknown>();
  useEffect(() => {
    if (!rconHook.response || rconHook.response === handled.current) {
      return;
    }
    handled.current = rconHook.response;
    stopSending();
    const checkOutput = checkRespFunc.current(rconHook.response);
    setErrorFields(checkOutput.errorFields);
    if (checkOutput.isError) {
      setRconResponse(undefined);
      return;
    }
    const answer = rconHook.response.data?.rcon_response;
    if (typeof answer !== "string") {
      setRconResponse(undefined);
      enqueueSnackbar(t("page.rcon.noAnswer"), { variant: NotistackVariant.error });
      return;
    }
    setRconResponse(rconHook.response.data);
    const { message, variant } = tellAnswer.current?.(answer) ?? { message: t("page.rcon.successRcon"), variant: NotistackVariant.success };
    enqueueSnackbar(message, { variant });
  }, [rconHook.response, enqueueSnackbar, stopSending, t]);

  return {
    sendCommand,
    errorFields,
    request,
    setRequest,
    rconResponse,
    queryState: rconHook.status,
    password,
    setPassword,
  };
};
