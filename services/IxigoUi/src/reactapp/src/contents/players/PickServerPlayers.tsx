import { Button } from "@mui/material";
import GroupsIcon from "@mui/icons-material/Groups";
import { useSnackbar } from "notistack";
import { useMutation } from "react-query";
import { useTranslation } from "react-i18next";
import { NotistackVariant, SERVICES_URLS } from "../../lib/constants";
import { performPost, useCheckErrorsInResponse } from "../../lib/http-requests/httpRequests";
import { IRconRequest, IRconResponse } from "../../services";
import { useRconContentProvider } from "../rcon/useRconContentProvider";
import { pickPlayers, PLAYERS_COMMAND, readServerPlayers } from "./serverPlayers";

const TEXTS = "page.players.server";

interface IPickServerPlayersProps {
  /** The Steam IDs of the page's list: only these can be picked */
  inList: string[];
  /** The fewest players teams are made of */
  least: number;
  onPicked: (steamIds: string[]) => void;
}

/** Picks who is on the CS2 server, as the server says, in place of ticking them one by one (IX-080) */
const PickServerPlayers: React.FC<IPickServerPlayersProps> = ({ inList, least, onPicked }) => {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();
  const { password } = useRconContentProvider();
  const { checkResp } = useCheckErrorsInResponse<IRconResponse>();

  const pick = useMutation(() => performPost<IRconResponse, IRconRequest>(SERVICES_URLS["rcon-api"]["post-command"], { rcon_command: PLAYERS_COMMAND, rcon_passw: password }), {
    // The UI's own host did not answer
    onError: () => {
      enqueueSnackbar(t("error.generic.message"), { variant: NotistackVariant.error });
    },
    onSuccess: (response) => {
      if (checkResp(response).isError) {
        return;
      }
      // A 200 with no answer is not rcon-api's: it is not running
      const answer = response.data?.rcon_response;
      if (typeof answer !== "string") {
        enqueueSnackbar(t("page.rcon.noAnswer"), { variant: NotistackVariant.error });
        return;
      }
      const onServer = readServerPlayers(answer);
      if (!onServer) {
        enqueueSnackbar(t(`${TEXTS}.cannotSay`), { variant: NotistackVariant.error });
        return;
      }
      const { isAnybodyPlaying, picked, unknown } = pickPlayers(onServer, inList);
      if (unknown.length > 0) {
        // The names as they are: React escapes them
        const names = unknown.map((p) => p.user_name).join(", ");
        enqueueSnackbar(t(`${TEXTS}.unknown`, { names, interpolation: { escapeValue: false } }), { variant: NotistackVariant.waring });
      }
      if (picked.length === 0) {
        enqueueSnackbar(t(`${TEXTS}.${isAnybodyPlaying ? "nobody" : "nobodyPlaying"}`), { variant: NotistackVariant.info });
        return;
      }
      const areEnough = picked.length >= least;
      enqueueSnackbar(t(`${TEXTS}.${areEnough ? "picked" : "tooFew"}`, { number: picked.length, least }), { variant: areEnough ? NotistackVariant.success : NotistackVariant.info });
      onPicked(picked.map((p) => p.steam_id));
    },
  });

  return (
    <Button data-testid="teams-pick" variant="outlined" startIcon={<GroupsIcon />} disabled={!password || pick.isLoading} onClick={() => pick.mutate()} sx={{ height: 56 }} fullWidth>
      {t(`${TEXTS}.pick`)}
    </Button>
  );
};

export default PickServerPlayers;
