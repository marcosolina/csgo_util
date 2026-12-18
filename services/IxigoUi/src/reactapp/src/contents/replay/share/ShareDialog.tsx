import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import ShareIcon from "@mui/icons-material/Share";
import { useSnackbar } from "notistack";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { INotificationType } from "../../../lib/constants";
import { LANG_BASE_PATH, REPLAY_TOAST_ANCHOR } from "../constants";
import { canShare, copyText } from "./copyText";

/** A link the dialog offers: the replay's, or the moment's */
export interface IShareLink {
  key: "replay" | "moment";
  label: string;
  url: string;
}

interface IShareDialogProps {
  open: boolean;
  onClose: () => void;
  /** The shared page's title, for the share panel */
  title: string;
  links: IShareLink[];
}

const COPIED_MS = 2000;

/** One link: shown in a read-only field, with Copy and, where the browser has its own share panel, Share */
const ShareLinkRow: React.FC<{ link: IShareLink; title: string }> = ({ link, title }) => {
  const { t } = useTranslation();
  const { enqueueSnackbar } = useSnackbar();
  const field = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    if (await copyText(link.url, field.current)) setCopied(true);
    else enqueueSnackbar(t(`${LANG_BASE_PATH}.share.copyFailed`), { variant: INotificationType.error, anchorOrigin: REPLAY_TOAST_ANCHOR });
  };

  const share = async () => {
    try {
      await navigator.share({ title, url: link.url });
    } catch (error) {
      // The person closing the share panel is no error
      if ((error as Error)?.name !== "AbortError") {
        enqueueSnackbar(t(`${LANG_BASE_PATH}.share.shareFailed`), { variant: INotificationType.error, anchorOrigin: REPLAY_TOAST_ANCHOR });
      }
    }
  };

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">{link.label}</Typography>
      <TextField
        size="small"
        fullWidth
        value={link.url}
        inputRef={field}
        inputProps={{ readOnly: true, "data-testid": `share-link-${link.key}`, "aria-label": link.label }}
        onFocus={(event) => event.target.select()}
      />
      <Stack direction="row" spacing={1}>
        <Button data-testid={`share-copy-${link.key}`} variant="outlined" size="small" startIcon={<ContentCopyIcon />} onClick={copy}>
          {t(`${LANG_BASE_PATH}.share.${copied ? "copied" : "copy"}`)}
        </Button>
        {canShare() && (
          <Button data-testid={`share-send-${link.key}`} variant="outlined" size="small" startIcon={<ShareIcon />} onClick={share}>
            {t(`${LANG_BASE_PATH}.share.send`)}
          </Button>
        )}
      </Stack>
    </Stack>
  );
};

/** The Share dialog (IX-048): the replay's link and the moment's, each to copy or to share; Escape and a click outside close it */
const ShareDialog: React.FC<IShareDialogProps> = ({ open, onClose, title, links }) => {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="replay-share-title" data-testid="replay-share-dialog">
      <DialogTitle id="replay-share-title">{t(`${LANG_BASE_PATH}.share.title`)}</DialogTitle>
      <DialogContent>
        <Stack spacing={3} sx={{ pt: 1 }}>
          {links.map((link) => (
            <ShareLinkRow key={link.key} link={link} title={title} />
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button data-testid="replay-share-close" onClick={onClose}>
          {t(`${LANG_BASE_PATH}.share.close`)}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ShareDialog;
