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
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import DownloadDemFileButton from "./DownloadDemFileButton";
import { useSnackbar } from "notistack";
import { INotificationType } from "../../lib/constants";
import { useTranslation } from "react-i18next";
import Error from "./Error";
import { WatchReplayButton } from "../replay";
import { isCs2DemFileName } from "../replay/WatchReplayButton";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { NIGHT_PARAM, nightsOf, returnStateOf } from "./returnState";
import { IDemFilesReturnState } from "./interfaces";

/**
 * The game nights and their demos. The open night is in the address (`?night=<date>`), one at a time; before a
 * replay opens, the page writes into its own history entry which demo was watched and where its row was on the
 * screen, so coming back (the replay's button or the browser's back) shows the row there again, marked (IX-047).
 */
const DemFilesContent = () => {
  const { t } = useTranslation();
  const { status, data } = useGetDemFiles();
  const { enqueueSnackbar } = useSnackbar();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const openNight = searchParams.get(NIGHT_PARAM);
  // Read once: toggling a night later replaces the entry without it, and the mark stays while the page is shown
  const [returned] = useState<IDemFilesReturnState | null>(() => returnStateOf(location.state));
  const watchedRow = useRef<HTMLLIElement | null>(null);
  // Until the person scrolls, clicks, taps or types, the watched row stays where it was on the screen
  const personMoved = useRef(false);
  const nights = useMemo(() => nightsOf(data?.data?.files), [data?.data?.files]);
  const isError = status === QueryStatus.error || data?.isError === true;

  useEffect(() => {
    if (isError) {
      enqueueSnackbar(t("page.demFiles.errors.loading"), { variant: INotificationType.error });
    }
  }, [isError, enqueueSnackbar, t]);

  useEffect(() => {
    if (!returned) return;
    const moved = () => {
      personMoved.current = true;
    };
    const events = ["wheel", "touchstart", "pointerdown", "keydown"];
    events.forEach((name) => window.addEventListener(name, moved, { passive: true }));
    return () => events.forEach((name) => window.removeEventListener(name, moved));
  }, [returned]);

  // Once the watched row is on the page (its night opens at its full height at once), put it where it was on the
  // screen, before the browser paints; and again when the list changes before the person moves (the list shown from
  // the cache, then its fresh answer with a game added above). Measured from where the row is, so doing it twice is
  // harmless (React's StrictMode does).
  useLayoutEffect(() => {
    if (personMoved.current || !returned || !watchedRow.current) return;
    window.scrollBy(0, watchedRow.current.getBoundingClientRect().top - returned.top);
  }, [nights, returned]);

  const toggleNight = useCallback(
    (date: string, expanded: boolean) =>
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (expanded) next.set(NIGHT_PARAM, date);
          else next.delete(NIGHT_PARAM);
          return next;
        },
        // In place: the browser's back leaves the page rather than stepping through the nights
        { replace: true }
      ),
    [setSearchParams]
  );

  const rememberRow = (fileName: string, button: HTMLElement) => {
    const row = button.closest("li") ?? button;
    const state: IDemFilesReturnState = { watched: fileName, top: row.getBoundingClientRect().top };
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state });
  };

  return (
    <Switch value={status}>
      <Case case={QueryStatus.loading}>
        <Loading />
      </Case>
      <Case case={QueryStatus.success}>
        {nights.map((n) => (
          <Accordion key={n.date} expanded={openNight === n.date} onChange={(_, expanded) => toggleNight(n.date, expanded)}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls={`night-${n.date}-content`} id={`night-${n.date}-header`}>
              <Typography>{n.date}</Typography>
            </AccordionSummary>
            {/* MUI gives the region around it the id named by aria-controls */}
            <AccordionDetails>
              <List>
                {n.mapsPlayed.map((m) => {
                  const watched = m.name === returned?.watched;
                  return (
                    <ListItem
                      disablePadding
                      key={m.name}
                      ref={watched ? watchedRow : undefined}
                      data-testid="dem-file"
                      data-file={m.name}
                      // Room for the icons (MUI keeps 48 px), so a long name does not run under them
                      sx={{ [`& > .${listItemButtonClasses.root}`]: { pr: isCs2DemFileName(m.name) ? 16 : 10 } }}
                      secondaryAction={
                        <Stack direction="row" alignItems="center">
                          {isCs2DemFileName(m.name) && <WatchReplayButton fileName={m.name} from="demFiles" onOpen={(button) => rememberRow(m.name, button)} />}
                          <DownloadDemFileButton fileName={m.name} />
                        </Stack>
                      }
                    >
                      <ListItemButton selected={watched} aria-current={watched ? "true" : undefined}>
                        <ListItemText primary={m.map_name} secondary={m.size} primaryTypographyProps={{ sx: { overflowWrap: "anywhere" } }} secondaryTypographyProps={{ sx: { overflowWrap: "anywhere" } }} />
                      </ListItemButton>
                    </ListItem>
                  );
                })}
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
