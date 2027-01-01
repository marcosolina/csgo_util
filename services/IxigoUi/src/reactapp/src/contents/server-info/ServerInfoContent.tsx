import { Box, Button, Card, CardContent, CardMedia, Grid, ImageList, ImageListItem, ImageListItemBar, Link, Typography } from "@mui/material";
import PlayCircleOutlineIcon from "@mui/icons-material/PlayCircleOutline";
import { useTranslation } from "react-i18next";
import { MAIN_TABS, QUERY_PARAMS, UI_CONTEXT_PATH } from "../../lib/constants";
import { useParams, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import IxigoDialog from "../../common/dialog/IxigoDialog";

const IMG_INFO_PREFIX = `${UI_CONTEXT_PATH}/jointheserver`;

const TRANSLATIONS_BASE_PATH = "page.serverInfo";
const TRANSLATIONS_BASE_PATH_PICTURES = `${TRANSLATIONS_BASE_PATH}.pictures`;
const ARR = ["ixigo-logo", "discord-logo", "telegram-logo"];
/** The video Marco chose (2026-12-19) showing how to turn on CS2's developer console. */
const CONSOLE_VIDEO = "brTsP8qcIcM";
/** How to join the CS2 server from the game's console, Marco's screenshots of 2026-12-19 (no password in them). */
const CS2_STEPS = [
  { key: "password", picture: "cs2-1-password.jpg" },
  { key: "connect", picture: "cs2-2-connect.jpg" },
];

const ServerInfoContent = () => {
  const { t } = useTranslation();
  const { tabid } = useParams();
  const [searchParams] = useSearchParams();
  const [popupBlocked, setPopupBlocked] = useState<boolean>(false);
  // The video loads only when asked for: nothing reaches YouTube (nor sets its cookies) just by opening the page
  const [videoOn, setVideoOn] = useState<boolean>(false);

  const clickHandler = (name: string) => {
    let url;
    switch (name) {
      case "ixigo-logo":
        url = "steam://connect/ixigo.selfip.net";
        break;
      case "discord-logo":
        url = "https://discord.gg/hDwjnYMjCH";
        break;
      case "telegram-logo":
        url = "https://t.me/+pCBbGwP78UkwZDI0";
        break;
    }

    if (url) {
      const newWindow = window.open(url, "_blank");
      setPopupBlocked(!newWindow);
    }
  };

  const dialogButtonHandler = () => setPopupBlocked(false);

  useEffect(() => {
    if (tabid === MAIN_TABS.JOINUS && searchParams.get(QUERY_PARAMS.JOIN_IXIGO) === "true") {
      clickHandler("ixigo-logo");
    }
  }, [tabid, searchParams]);

  return (
    <>
      <ImageList
        gap={8}
        sx={{
          gridTemplateColumns: {
            xs: "repeat(1, 1fr) !important",
            sm: "repeat(2, 1fr) !important",
            md: "repeat(3, 1fr) !important",
            lg: "repeat(3, 1fr) !important",
            xl: "repeat(3, 1fr) !important",
          },
        }}
      >
        {ARR.map((name) => (
          <ImageListItem key={name} data-testid={`join-card-${name}`} style={{ cursor: "pointer" }} onClick={() => clickHandler(name)}>
            <img
              src={`${IMG_INFO_PREFIX}/${name}.png`}
              width={"100%"}
              alt=""
              style={{ backgroundColor: "#FFFFFF", borderRadius: "5px" }}
            />
            <ImageListItemBar
              title={t(`${TRANSLATIONS_BASE_PATH_PICTURES}.${name}.title`)}
              subtitle={t(`${TRANSLATIONS_BASE_PATH_PICTURES}.${name}.subtitle`)}
              // On as many lines as it takes: MUI cuts it after one
              sx={{ "& .MuiImageListItemBar-subtitle": { whiteSpace: "normal", lineHeight: 1.3 } }}
            />
          </ImageListItem>
        ))}
      </ImageList>
      <Typography variant="h5" sx={{ mt: 3, mb: 2 }}>
        {t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.title`)}
      </Typography>
      <Grid container spacing={2} data-testid="join-steps">
        <Grid item xs={12} md={6} lg={4}>
          <Card data-testid="join-step-console">
            <Box sx={{ position: "relative", aspectRatio: "16 / 9", bgcolor: "black" }}>
              {videoOn ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${CONSOLE_VIDEO}?autoplay=1`}
                  title={t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.console.title`) as string}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
                />
              ) : (
                <Button
                  onClick={() => setVideoOn(true)}
                  startIcon={<PlayCircleOutlineIcon sx={{ fontSize: "48px !important" }} />}
                  sx={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
                >
                  {t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.console.play`)}
                </Button>
              )}
            </Box>
            <CardContent>
              <Typography variant="subtitle1">1. {t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.console.title`)}</Typography>
              <Typography variant="body2" color="text.secondary">
                {t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.console.subtitle`)}{" "}
                <Link href={`https://www.youtube.com/watch?v=${CONSOLE_VIDEO}`} target="_blank" rel="noopener noreferrer">
                  {t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.console.onYoutube`)}
                </Link>
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        {CS2_STEPS.map((step, i) => (
          <Grid key={step.key} item xs={12} md={6} lg={4}>
            <Card data-testid={`join-step-${step.key}`}>
              <CardMedia
                component="img"
                image={`${IMG_INFO_PREFIX}/${step.picture}`}
                alt={t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.${step.key}.title`) as string}
              />
              <CardContent>
                <Typography variant="subtitle1">
                  {i + 2}. {t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.${step.key}.title`)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {t(`${TRANSLATIONS_BASE_PATH}.cs2Steps.${step.key}.subtitle`)}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
      {/* Padding and not a margin, which the page's scrolling does not count under its last line */}
      <Typography variant="body1" sx={{ py: 3 }} data-testid="join-sounds">
        {t(`${TRANSLATIONS_BASE_PATH}.sounds`)}
      </Typography>
      <IxigoDialog
        isOpen={popupBlocked}
        onClose={dialogButtonHandler}
        onContinue={dialogButtonHandler}
        title={t(`${TRANSLATIONS_BASE_PATH}.modalPopup.title`)}
      >
        <br />
        <img
          src={`${IMG_INFO_PREFIX}/popup-blocked.png`}
          width={"100%"}
          alt=""
          style={{ backgroundColor: "#FFFFFF", borderRadius: "5px" }}
        />
      </IxigoDialog>
    </>
  );
};

export default ServerInfoContent;
