import Case from "../../common/switch-case/Case";
import Switch from "../../common/switch-case/Switch";
import { QueryStatus } from "../../lib/http-requests";
import { useGetDemFiles } from "../../services";
import Loading from "./Loading";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSnackbar } from "notistack";
import { INotificationType } from "../../lib/constants";
import { useTranslation } from "react-i18next";
import Error from "./Error";
import { GameNight, OpenNightStyles } from "./GameNight";
import { DownloadsProvider, useDownloadsValue } from "./downloads";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { putRowBack, screenPlaceOf, usePersonMoved } from "../../lib/scroll";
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
  const [searchParams] = useSearchParams();
  const openNight = searchParams.get(NIGHT_PARAM);
  // The night shown open: the one before stays so until the rows of the one just tapped are ready, and the two slide
  // together (IX-104). With none in the address, none is open
  const [shownNight, setShownNight] = useState(openNight);
  useEffect(() => {
    if (openNight === null) setShownNight(null);
  }, [openNight]);
  // Read once: toggling a night later replaces the entry without it, and the mark stays while the page is shown
  const [returned] = useState<IDemFilesReturnState | null>(() => returnStateOf(location.state));
  const watchedRow = useRef<HTMLLIElement | null>(null);
  // Until the person scrolls, clicks, taps or types, the watched row stays where it was on the screen
  const personMoved = usePersonMoved(returned !== null);
  const nights = useMemo(() => nightsOf(data?.data?.files), [data?.data?.files]);
  const isError = status === QueryStatus.error || data?.isError === true;
  const downloads = useDownloadsValue();

  useEffect(() => {
    if (isError) {
      enqueueSnackbar(t("page.demFiles.errors.loading"), { variant: INotificationType.error });
    }
  }, [isError, enqueueSnackbar, t]);

  // Once the watched row is on the page (its night opens at its full height at once), put it where it was on the
  // screen, before the browser paints; and again when the list changes before the person moves (the list shown from
  // the cache, then its fresh answer with a game added above).
  useLayoutEffect(() => {
    if (personMoved.current || !returned || !watchedRow.current) return;
    putRowBack(watchedRow.current, returned);
  }, [nights, returned, personMoved]);

  // The two callbacks stay the same for as long as the page is shown, so that a tap draws again only the nights it
  // opens and closes (IX-104): they read the address and the router as they are when called
  const router = useRef({ location, navigate });
  router.current = { location, navigate };

  const toggleNight = useCallback((date: string, expanded: boolean) => {
    const { location: here, navigate: go } = router.current;
    const next = new URLSearchParams(here.search);
    if (expanded) next.set(NIGHT_PARAM, date);
    else next.delete(NIGHT_PARAM);
    // In place: the browser's back leaves the page rather than stepping through the nights
    go({ pathname: here.pathname, search: next.toString() }, { replace: true });
  }, []);

  const rememberRow = useCallback((fileName: string, button: HTMLElement) => {
    const { location: here, navigate: go } = router.current;
    const row = button.closest("li") ?? button;
    const state: IDemFilesReturnState = { watched: fileName, ...screenPlaceOf(row) };
    go({ pathname: here.pathname, search: here.search }, { replace: true, state });
  }, []);

  return (
    <Switch value={status}>
      <Case case={QueryStatus.loading}>
        <Loading />
      </Case>
      <Case case={QueryStatus.success}>
        <DownloadsProvider value={downloads}>
          <OpenNightStyles />
          {nights.map((n) => (
            <GameNight
              key={n.date}
              night={n}
              expanded={openNight !== null && (n.date === openNight || n.date === shownNight)}
              watched={returned && n.mapsPlayed.some((m) => m.name === returned.watched) ? returned.watched : null}
              watchedRow={watchedRow}
              onToggle={toggleNight}
              onOpen={setShownNight}
              onWatch={rememberRow}
            />
          ))}
        </DownloadsProvider>
      </Case>
      <Case case={QueryStatus.error}>
        <Error />
      </Case>
    </Switch>
  );
};

export default DemFilesContent;
