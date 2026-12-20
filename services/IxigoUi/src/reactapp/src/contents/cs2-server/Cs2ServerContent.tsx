import { Alert, Box, CircularProgress, Grid, Typography } from "@mui/material";
import RconCommand from "../rcon/RconCommand";
import { useCs2ServerContent } from "./useCs2ServerContent";
import { RESPONSIVE_SPACING } from "../../lib/constants";
import DefaultCommands from "../rcon/DefaultCommands";
import { useTranslation } from "react-i18next";
import { isMapCommand, mapCommand, mapPicture } from "./cs2Maps";
import { useEffect, useRef, useState } from "react";
import { useSnackbar } from "notistack";
import IxigoDialog from "../../common/dialog/IxigoDialog";
import IxigoText from "../../common/input/IxigoText";
import { IxigoTextState, IxigoTextType } from "../../common/input";
import { NotistackVariant } from "../../lib/constants";
import { QueryStatus } from "../../lib/http-requests";
import { useRconContentProvider } from "../rcon/useRconContentProvider";
import RconPassword from "../rcon/RconPassword";

const LNG_PREFIX = "page.rcon.commands.groups.maps";

const XS = 12;
const SM = 6;
const MD = 4;
const LG = 4;
const XL = 3;

const Cs2ServerContent = () => {
  const { t } = useTranslation();
  const { maps, isLoading, isError } = useCs2ServerContent();
  const { enqueueSnackbar } = useSnackbar();
  const { rconResponse, queryState, request } = useRconContentProvider();
  const [dialogOpen, setDialogOpen] = useState<boolean>(false);

  // The server's answer opens in a dialog when it has text to read (the list players tile's status): only a new
  // answer, not one present when the page opened (the provider is shared with the Teams page), nor one already shown,
  // nor on a failure (the provider clears it then), nor a map change's (its success message says enough)
  const answerShown = useRef(rconResponse);
  useEffect(() => {
    if (rconResponse && rconResponse !== answerShown.current && rconResponse.rcon_response?.trim() && !isMapCommand(request?.rcon_command)) {
      setDialogOpen(true);
    }
    answerShown.current = rconResponse;
  }, [rconResponse, request]);

  useEffect(() => {
    if (queryState === QueryStatus.error) {
      enqueueSnackbar(t("error.generic.message"), { variant: NotistackVariant.error });
    }
  }, [queryState, t, enqueueSnackbar]);

  const closeDialog = () => setDialogOpen(false);

  return (
    <>
      <Box px={RESPONSIVE_SPACING} pt={RESPONSIVE_SPACING} maxWidth={480} data-testid="cs2-password">
        <RconPassword />
      </Box>
      <DefaultCommands />
      <Grid container spacing={RESPONSIVE_SPACING} padding={RESPONSIVE_SPACING} data-testid="cs2-maps">
        <Grid item xs={12} textAlign={"center"}>
          <Typography variant="h3">{t(`${LNG_PREFIX}.title`)}</Typography>
        </Grid>
        {isLoading && (
          <Grid item xs={12}>
            <Box display="flex" justifyContent="center" p={4}>
              <CircularProgress aria-label={t(`${LNG_PREFIX}.loading`) as string} />
            </Box>
          </Grid>
        )}
        {isError && (
          <Grid item xs={12}>
            <Alert severity="error">{t(`${LNG_PREFIX}.error`)}</Alert>
          </Grid>
        )}
        {maps.map((map) => (
          <Grid key={map.workshop_id ?? map.map} item xs={XS} sm={SM} md={MD} lg={LG} xl={XL}>
            <RconCommand cmd={mapCommand(map)} image={mapPicture(map)} label={map.name} />
          </Grid>
        ))}
      </Grid>
      {/* Room below the last tile, so that it can be scrolled clear of the messages, which lie at the window's bottom
          (on a phone an error and the leaving "Sending" message stand one above the other for half a second) */}
      <Box sx={{ height: { xs: 280, sm: 96 } }} aria-hidden data-testid="cs2-messages-room" />
      <IxigoDialog isOpen={dialogOpen} onClose={closeDialog} onContinue={closeDialog} title={""}>
        <br />
        <IxigoText
          label={t("page.rcon.inputs.labels.serverResp") as string}
          value={rconResponse?.rcon_response}
          state={IxigoTextState.readonly}
          type={IxigoTextType.text}
          rows={10}
        />
      </IxigoDialog>
    </>
  );
};

export default Cs2ServerContent;
