import { useEffect } from "react";
import { Box, Button, IconButton, Tooltip, Typography } from "@mui/material";
import LoginIcon from "@mui/icons-material/Login";
import LogoutIcon from "@mui/icons-material/Logout";
import { useSnackbar } from "notistack";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { NotistackVariant } from "../../lib/constants";
import { hasFailed, useSession, withoutFailure } from "../../services/session";

/** In the header: "Sign in", or who is signed in and the way out */
const SessionMenu = () => {
  const { t } = useTranslation();
  const { session, isLoading, signIn, signOut } = useSession();
  const { enqueueSnackbar } = useSnackbar();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();

  // Back from Steam without having been signed in: said once, and taken out of the address
  useEffect(() => {
    if (hasFailed(search)) {
      enqueueSnackbar(t("session.failed"), { variant: NotistackVariant.error });
      navigate(pathname + withoutFailure(search), { replace: true });
    }
  }, [search, pathname, navigate, enqueueSnackbar, t]);

  if (isLoading || !session.can_sign_in) return null;
  if (!session.steam_id) {
    return (
      <Button color="inherit" variant="outlined" size="small" startIcon={<LoginIcon />} onClick={signIn} data-testid="sign-in" sx={{ flexShrink: 0 }}>
        {t("session.menu")}
      </Button>
    );
  }
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
      <Typography variant="body2" noWrap data-testid="signed-in-as">
        {session.name || t("session.signedIn")}
      </Typography>
      <Tooltip title={t("session.signOut") || ""}>
        <IconButton color="inherit" size="small" onClick={signOut} aria-label={t("session.signOut") || ""} data-testid="sign-out">
          <LogoutIcon fontSize="small" />
        </IconButton>
      </Tooltip>
    </Box>
  );
};

export default SessionMenu;
