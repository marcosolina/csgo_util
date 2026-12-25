import { LinearProgress, Paper, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { RealMapState } from "../../../../services/real-maps";
import { LANG_BASE_PATH } from "../../constants";
import { RealNews } from "../Stage";

interface IRealNoteProps {
  /** Where the map stands at dem-manager; null before it has answered */
  state: RealMapState | null;
  /** How it comes along in this page */
  news: RealNews | null;
}

/** While the 3D view waits for the map's real walls, what they wait for; nothing once they are there, or when there are none */
export const RealNote: React.FC<IRealNoteProps> = ({ state, news }) => {
  const { t } = useTranslation();
  if (!state || state.status === "none" || news?.status === "shown") return null;
  const status = state.status === "ready" ? news?.status ?? "loading" : state.status;
  const share = news?.status === "loading" ? news.share : null;
  return (
    <Paper data-testid="replay-real-note" data-status={status} sx={{ px: 1.5, py: 0.75, maxWidth: 300, backgroundColor: "rgba(30, 30, 30, 0.85)", backgroundImage: "none", pointerEvents: "none" }}>
      <Typography variant="caption" component="div">
        {t(`${LANG_BASE_PATH}.real.${status}`)}
      </Typography>
      {status === "loading" && <LinearProgress variant={share === null ? "indeterminate" : "determinate"} value={(share ?? 0) * 100} sx={{ mt: 0.5 }} />}
    </Paper>
  );
};
