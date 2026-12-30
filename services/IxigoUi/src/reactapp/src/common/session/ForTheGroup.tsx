import { ReactNode } from "react";
import { Box, Button, CircularProgress } from "@mui/material";
import LoginIcon from "@mui/icons-material/Login";
import RefreshIcon from "@mui/icons-material/Refresh";
import { useTranslation } from "react-i18next";
import { accessOf, GroupAccess, useSession } from "../../services/session";
import { Notice } from "../notice";

/**
 * What only our group may see or do: the children for who is in it, for the others what to do about it. The host refuses
 * the calls whatever the page shows; this is so that nobody meets only their errors.
 */
const ForTheGroup = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();
  const { session, isLoading, signIn, askAgain } = useSession();
  const access = accessOf(session);

  if (isLoading) {
    return (
      <Box sx={{ textAlign: "center" }}>
        <CircularProgress />
      </Box>
    );
  }
  if (access === GroupAccess.granted) return <>{children}</>;
  return (
    <Notice
      title={t(`session.${access}.title`)}
      text={t(`session.${access}.text`, { id: session.steam_id })}
      testId={`group-${access}`}
    >
      {access === GroupAccess.signIn && (
        <Button variant="contained" startIcon={<LoginIcon />} onClick={signIn}>
          {t("session.signInWithSteam")}
        </Button>
      )}
      {access === GroupAccess.unknown && (
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={askAgain}>
          {t("session.tryAgain")}
        </Button>
      )}
    </Notice>
  );
};

export default ForTheGroup;
