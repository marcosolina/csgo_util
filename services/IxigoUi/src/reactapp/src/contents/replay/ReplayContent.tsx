import { Alert, AppBar, Box, Button, CircularProgress, Stack, Toolbar, Typography } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { UI_CONTEXT_PATH } from "../../lib/constants/paths";
import { MAIN_TABS } from "../../lib/constants/parameters";
import { LANG_BASE_PATH } from "./constants";
import { BACK_LABEL, originOf } from "./navigation";
import ReplayViewer from "./ReplayViewer";
import { useReplayContent } from "./useReplayContent";
import { useSideways } from "./useSideways";
import { useWide } from "./useWide";

/** The replay page, /replay/<DEM file name>: preparing, the viewer, or why there is no replay */
const ReplayContent = () => {
  const { t, ready } = useTranslation();
  const navigate = useNavigate();
  const { fileName } = useParams();
  const location = useLocation();
  // The page the replay was opened from: back there through the history, else (a link, a new tab) to the Dem files
  const from = originOf(location.state);
  const back = t(`${LANG_BASE_PATH}.${BACK_LABEL[from ?? "demFiles"]}`) as string;
  const { state, replay, radar, radarKey, radarImage, floors, floorPictures, radarMismatch, radarLoading, navMesh, navMeshLoading, realMapName, retry } = useReplayContent(fileName);
  const sideways = useSideways();
  const isWide = useWide();
  // Where the viewer puts the score and the clock: in the header, so they take nothing of the map's height
  const [scoreSlot, setScoreSlot] = useState<HTMLElement | null>(null);
  const goBack = () => (from ? navigate(-1) : navigate(`${UI_CONTEXT_PATH}/${MAIN_TABS.DEMFILES}`));
  // On a phone held sideways the replay's column takes the header's way back and title, so the map has the height
  // (IX-062); while there is no replay to show, the header stays
  const shown = state === "ready" && replay !== null;
  const header = !(sideways && shown);

  if (!ready) {
    // The texts are still on their way: a spinner, rather than their keys for a moment
    return (
      <Stack data-testid="replay-texts-loading" alignItems="center" sx={{ pt: 16 }}>
        <CircularProgress />
      </Stack>
    );
  }

  return (
    // The page is exactly the window's height: the map takes what the header and the controls leave
    // (dvh on phones, whose browser bars are inside 100vh), and it never scrolls sideways
    <Box sx={{ height: "100vh", "@supports (height: 100dvh)": { height: "100dvh" }, display: "flex", flexDirection: "column", overflowX: "hidden" }}>
      {header && (
        <AppBar position="static" color="default">
          {/* The score in the middle of a PC's window, however long the file's name; at the end of the line on a phone */}
          <Toolbar variant="dense" sx={{ display: "grid", gridTemplateColumns: `minmax(0, 1fr) auto${isWide ? " minmax(0, 1fr)" : ""}`, columnGap: 1 }}>
            <Box sx={{ display: "flex", alignItems: "center", minWidth: 0 }}>
              <Button
                data-testid="replay-back"
                startIcon={<ArrowBackIcon />}
                aria-label={back}
                onClick={goBack}
                sx={{ minWidth: 0, flexShrink: 0 }}
              >
                {/* On a phone the arrow alone, so the title keeps the line */}
                <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                  {back}
                </Box>
              </Button>
              <Typography data-testid="replay-title" sx={{ ml: { xs: 0, sm: 2 } }} noWrap>
                {replay ? `${replay.demo.map} · ${fileName}` : fileName}
              </Typography>
            </Box>
            <Box ref={setScoreSlot} sx={{ display: "flex" }} />
          </Toolbar>
        </AppBar>
      )}
      <Box sx={{ p: sideways ? 1 : { xs: 1, sm: 2 }, flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
        {(state === "loading" || state === "building") && (
          <Stack data-testid={`replay-${state}`} alignItems="center" spacing={2} sx={{ mt: 8 }}>
            <CircularProgress />
            <Typography>{t(`${LANG_BASE_PATH}.${state === "building" ? "preparing" : "loading"}`)}</Typography>
          </Stack>
        )}
        {state === "ready" && replay && (
          <ReplayViewer
            replay={replay}
            radar={radar}
            radarKey={radarKey}
            radarImage={radarImage}
            floors={floors}
            floorPictures={floorPictures}
            radarMismatch={radarMismatch}
            radarLoading={radarLoading}
            navMesh={navMesh}
            navMeshLoading={navMeshLoading}
            realMapName={realMapName}
            search={location.search}
            sideways={sideways}
            back={{ label: back, onClick: goBack }}
            scoreSlot={scoreSlot}
          />
        )}
        {(state === "notFound" || state === "notCs2" || state === "buildFailed" || state === "failed" || state === "outdated") && (
          <Alert
            data-testid={`replay-error-${state}`}
            severity={state === "notCs2" || state === "outdated" ? "info" : "error"}
            sx={{ mt: 4, maxWidth: 700, mx: "auto" }}
            action={
              state === "failed" || state === "buildFailed" ? (
                <Button color="inherit" size="small" onClick={retry}>
                  {t(`${LANG_BASE_PATH}.retry`)}
                </Button>
              ) : state === "outdated" ? (
                <Button color="inherit" size="small" onClick={() => window.location.reload()}>
                  {t(`${LANG_BASE_PATH}.reload`)}
                </Button>
              ) : undefined
            }
          >
            {t(`${LANG_BASE_PATH}.errors.${state}`)}
          </Alert>
        )}
      </Box>
    </Box>
  );
};

export default ReplayContent;
