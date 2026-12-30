import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { IxigoPossibleValue } from "../../common";
import { useCheckErrorsInResponse } from "../../lib/http-requests/httpRequests";
import { combineQueryStatuses } from "../../lib/queries";
import { useGetCsgoPlayers } from "../../services";
import {
  useGetDiscordBotConfigAll,
  useGetDiscordChannelMembers,
  useGetDiscordMappedPlayers,
  usePutDiscordBotConfig,
  usePutMappedDiscordPlayers,
} from "../../services/discord-bot";
import { botStateOf } from "./botAnswers";
import { IDiscordBotContentResult } from "./interfaces";
import { QueryStatus } from "../../lib/http-requests";

// The same lists on every render: the page copies them in an effect, and new empty ones made it render without end
// until the bot's settings had answered
const NO_CONFIGS: IDiscordBotContentResult["bot_config"] = [];
const NO_PLAYERS: IDiscordBotContentResult["mapped_players"] = [];

export const useDiscordBotContent = (): IDiscordBotContentResult => {
  const { t } = useTranslation();
  const qAllConfigs = useGetDiscordBotConfigAll();
  const qMapping = useGetDiscordMappedPlayers();
  const qMembers = useGetDiscordChannelMembers();
  const mutateConfig = usePutDiscordBotConfig();
  const mutateMapping = usePutMappedDiscordPlayers();
  const qCsgoPlayers = useGetCsgoPlayers();

  const { checkResp } = useCheckErrorsInResponse();
  const checkRespFunc = useRef(checkResp);

  const refQAllConfig = useRef(qAllConfigs);

  useEffect(() => {
    if (mutateConfig.status === QueryStatus.success && mutateConfig.response) {
      checkRespFunc.current(mutateConfig.response, t("page.discord.notifications.configSaved") as string);
      refQAllConfig.current.refetch();
    }
  }, [mutateConfig.status, mutateConfig.response, t, refQAllConfig]);

  useEffect(() => {
    if (mutateMapping.status === QueryStatus.success && mutateMapping.response) {
      checkRespFunc.current(mutateMapping.response, t("page.discord.notifications.configSaved") as string);
    }
  }, [mutateMapping.status, mutateMapping.response, t]);

  const steamUsers = useMemo((): IxigoPossibleValue[] => {
    if (!qCsgoPlayers.data?.data?.users) {
      return [];
    }

    const arr: IxigoPossibleValue[] = qCsgoPlayers.data?.data?.users.map((u) => ({
      value: u.steam_id,
      label: u.user_name,
    }));
    arr.sort((o1, o2) => o1.label.toLowerCase().localeCompare(o2.label.toLowerCase()));
    return arr;
  }, [qCsgoPlayers.data?.data?.users]);

  const members = qMembers.data?.data?.members;
  const possibleDiscordMembers = useMemo((): IxigoPossibleValue[] => {
    if (!members) {
      return [];
    }
    const arr: IxigoPossibleValue[] = members.map((m) => ({
      label: m.discord_name,
      value: m.discord_id,
    }));
    arr.sort((a, b) => a.label.localeCompare(b.label));
    return arr;
  }, [members]);

  const botState = botStateOf([
    { ...qAllConfigs, list: qAllConfigs.data?.data?.configs },
    { ...qMapping, list: qMapping.data?.data?.players },
    { ...qMembers, list: members },
  ]);
  const combinedState = combineQueryStatuses([qMapping, qMembers, qCsgoPlayers]);

  useEffect(() => {
    if (qMapping.data) {
      checkRespFunc.current(qMapping.data);
    }
    if (qMembers.data) {
      checkRespFunc.current(qMembers.data);
    }
    if (qCsgoPlayers.data) {
      checkRespFunc.current(qCsgoPlayers.data);
    }
  }, [combinedState, qMapping.data, qMembers.data, qCsgoPlayers.data]);

  return {
    state: botState === "asked" ? QueryStatus.loading : combinedState,
    isSilent: botState === "silent",
    askAgain: () => [qAllConfigs, qMapping, qMembers].forEach((query) => query.refetch()),
    steam_users: steamUsers,
    discord_channel_members: possibleDiscordMembers,
    bot_config: qAllConfigs.data?.data?.configs || NO_CONFIGS,
    mapped_players: qMapping.data?.data?.players || NO_PLAYERS,
    updateConfig: mutateConfig.saveConfig,
    updateConfigStatus: mutateConfig.status,
    updateMapping: mutateMapping.saveMapping,
    updateMappingStatus: mutateMapping.status,
  };
};
