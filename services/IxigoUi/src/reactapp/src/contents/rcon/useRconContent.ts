import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SnackbarKey, useSnackbar } from "notistack";
import { useCheckErrorsInResponse } from "../../lib/http-requests/httpRequests";
import { NotistackVariant } from "../../lib/constants";
import { IRconRequest, IRconResponse, useSendRconCommand } from "../../services";
import { IUseRconContentResult } from "./interfaces";

const DEFAULT_STATE: IRconRequest = {
  rcon_command: "",
};

/**
 * The game server's console, shared by the pages that send it commands (the CS2 server page, the Teams page): every
 * command goes to rcon-api, which sends it to the game server by RCON with the address and the password of its own
 * settings. Sending shows a message and clears the previous answer; a command that ran shows a message, a failure
 * shows rcon-api's error; the CS2 server page also shows an answer with text. A 200 with no answer is
 * not rcon-api's (it always answers one): a failure too.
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

  // "Sending..." stays until the answer comes, then gives way to the outcome: one message per command
  const sending = useRef<SnackbarKey>();
  const stopSending = useCallback(() => {
    if (sending.current !== undefined) {
      closeSnackbar(sending.current);
      sending.current = undefined;
    }
  }, [closeSnackbar]);

  const sendCommand = useCallback(
    (command: IRconRequest) => {
      setRconResponse(undefined);
      stopSending();
      sending.current = enqueueSnackbar(t("page.rcon.sendingCommand"), { variant: NotistackVariant.info, persist: true });
      send(command);
    },
    [send, enqueueSnackbar, stopSending, t]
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
    if (typeof rconHook.response.data?.rcon_response !== "string") {
      setRconResponse(undefined);
      enqueueSnackbar(t("page.rcon.noAnswer"), { variant: NotistackVariant.error });
      return;
    }
    setRconResponse(rconHook.response.data);
    enqueueSnackbar(t("page.rcon.successRcon"), { variant: NotistackVariant.success });
  }, [rconHook.response, enqueueSnackbar, stopSending, t]);

  return {
    sendCommand,
    errorFields,
    request,
    setRequest,
    rconResponse,
    queryState: rconHook.status,
  };
};
