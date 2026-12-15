import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  List,
  ListItem,
  ListItemButton,
  listItemButtonClasses,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import Case from "../../common/switch-case/Case";
import Switch from "../../common/switch-case/Switch";
import { QueryStatus } from "../../lib/http-requests";
import { useGetDemFiles } from "../../services";
import Loading from "./Loading";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useEffect, useMemo, useState } from "react";
import { IGamingNight } from "./interfaces";
import DownloadDemFileButton from "./DownloadDemFileButton";
import { useSnackbar } from "notistack";
import { INotificationType } from "../../lib/constants";
import { useTranslation } from "react-i18next";
import Error from "./Error";
import { WatchReplayButton } from "../replay";
import { isCs2DemFileName } from "../replay/WatchReplayButton";

const DemFilesContent = () => {
  const { t } = useTranslation();
  const [isError, setIsError] = useState<boolean>(false);
  const [nights, setNights] = useState<IGamingNight[]>([]);
  const { status, data } = useGetDemFiles();
  const { enqueueSnackbar } = useSnackbar();
  const files = useMemo(() => data?.data?.files, [data?.data?.files]);

  useEffect(() => {
    if (status === QueryStatus.success && !!files) {
      const arr: IGamingNight[] = [];
      Object.keys(files).forEach(function (key, index) {
        arr.push({
          date: key,
          mapsPlayed: files[key],
        });
      });
      arr.sort((a, b) => a.date.localeCompare(b.date) * -1);
      setNights(arr);
    }

    setIsError(status === QueryStatus.error || data?.isError === true);
  }, [status, files, data?.isError]);

  useEffect(() => {
    if (isError) {
      enqueueSnackbar(t("page.demFiles.errors.loading"), { variant: INotificationType.error });
    }
  }, [isError, enqueueSnackbar, t]);

  return (
    <Switch value={status}>
      <Case case={QueryStatus.loading}>
        <Loading />
      </Case>
      <Case case={QueryStatus.success}>
        {nights.map((n) => (
          <Accordion key={n.date}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls="panel1a-content" id="panel1a-header">
              <Typography>{n.date}</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <List>
                {n.mapsPlayed.map((m, index) => (
                  <ListItem
                    disablePadding
                    key={index}
                    // Room for the icons (MUI keeps 48 px), so a long name does not run under them
                    sx={{ [`& > .${listItemButtonClasses.root}`]: { pr: isCs2DemFileName(m.name) ? 16 : 10 } }}
                    secondaryAction={
                      <Stack direction="row" alignItems="center">
                        {isCs2DemFileName(m.name) && <WatchReplayButton fileName={m.name} />}
                        <DownloadDemFileButton fileName={m.name} />
                      </Stack>
                    }
                  >
                    <ListItemButton>
                      <ListItemText primary={m.map_name} secondary={m.size} primaryTypographyProps={{ sx: { overflowWrap: "anywhere" } }} secondaryTypographyProps={{ sx: { overflowWrap: "anywhere" } }} />
                    </ListItemButton>
                  </ListItem>
                ))}
              </List>
            </AccordionDetails>
          </Accordion>
        ))}
      </Case>
      <Case case={QueryStatus.error}>
        <Error />
      </Case>
    </Switch>
  );
};

export default DemFilesContent;
