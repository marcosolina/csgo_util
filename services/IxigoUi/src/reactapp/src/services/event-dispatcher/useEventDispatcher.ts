import { useMutation } from "react-query";
import { ISendEventCommand, ISendEventRequest } from "./interfaces";
import { performPost, useCheckErrorsInResponse } from "../../lib/http-requests/httpRequests";
import { SERVICES_URLS } from "../../lib/constants";
import { useTranslation } from "react-i18next";

const TRANSLATIONS_BASE_PATH = "services.discordbot.messages";

export const useSendEventCommand = (): ISendEventCommand => {
  const { checkResp } = useCheckErrorsInResponse<void>();
  const { t } = useTranslation();

  const mutation = useMutation(
    async (evtReq: ISendEventRequest) => {
      return await performPost<void, ISendEventRequest>(SERVICES_URLS["event-dispatcher"]["post-event"], evtReq);
    },
    {
      onSuccess: (resp) => {
        checkResp(resp, t(`${TRANSLATIONS_BASE_PATH}.sendEvent.success`) as string);
      },
    }
  );

  return {
    sendEvent: mutation.mutate,
    status: mutation.status,
    response: mutation.data,
  };
};
