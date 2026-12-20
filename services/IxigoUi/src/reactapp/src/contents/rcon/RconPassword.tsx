import { TextField } from "@mui/material";
import { useTranslation } from "react-i18next";
import { useRconContentProvider } from "./useRconContentProvider";

/**
 * The RCON password, asked before any command is sent to the game server (Marco, 2026-12-20): rcon-api runs only the
 * commands of callers who give it. Kept for this browser tab only (the provider's sessionStorage), never sent elsewhere.
 */
const RconPassword = () => {
  const { t } = useTranslation();
  const { password, setPassword } = useRconContentProvider();
  return (
    <TextField
      type="password"
      label={t("page.rcon.password.label")}
      helperText={t(password ? "page.rcon.password.helper" : "page.rcon.password.needed")}
      value={password}
      onChange={(e) => setPassword(e.target.value)}
      autoComplete="off" // not offered to the browser's password manager: kept in this tab only
      fullWidth
      inputProps={{ "data-testid": "rcon-password" }}
    />
  );
};

export default RconPassword;
