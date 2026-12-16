import { Alert, Box, CircularProgress, Grid, Typography } from "@mui/material";
import RconCommand from "../rcon/RconCommand";
import { useCs2ServerContent } from "./useCs2ServerContent";
import { RESPONSIVE_SPACING } from "../../lib/constants";
import DefaultCommands from "../rcon/DefaultCommands";
import { useTranslation } from "react-i18next";
import { mapCommand, mapPicture } from "./cs2Maps";

const LNG_PREFIX = "page.rcon.commands.groups.maps";

const XS = 12;
const SM = 6;
const MD = 4;
const LG = 4;
const XL = 3;

const Cs2ServerContent = () => {
  const { t } = useTranslation();
  const { maps, isLoading, isError } = useCs2ServerContent();

  return (
    <>
      <DefaultCommands isCs2={true} />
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
            <RconCommand isCs2={true} cmd={mapCommand(map)} image={mapPicture(map)} label={map.name} />
          </Grid>
        ))}
      </Grid>
    </>
  );
};

export default Cs2ServerContent;
