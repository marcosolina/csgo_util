import { useEffect, useMemo, useState } from "react";
import { REPLAY_FORMAT_UNKNOWN, ReplayError, useGetReplay } from "../../services/dem-manager";
import { RADARS_BASE_PATH, useGetRadars } from "../../services/radars";
import { useGetNavMesh, useGetNavMeshIndex } from "./floor/useNavMesh";
import { IUseReplayContentResult, ReplayPageState } from "./interfaces";

/** dem-manager stops a build after 2 minutes: past this, waiting longer will not help */
const GIVE_UP_AFTER_MS = 3 * 60 * 1000;

/** The DEM error codes of dem-manager the page tells apart */
const UNKNOWN_FORMAT = "DEM0008";
const NOT_FOUND = "DEM0009";
const INVALID_NAME = "DEM0010";
const NOT_CS2 = "DEM0011";
const BUILD_FAILED = "DEM0012";

/**
 * Everything the replay page needs: the replay (asking again while dem-manager builds it), the map's
 * radar when the UI has one, and its picture loaded, and the map's navigation mesh when the UI has one
 * (without it, or with a broken file, smokes and fires are drawn as discs).
 */
export const useReplayContent = (fileName: string | undefined): IUseReplayContentResult => {
  const [gaveUp, setGaveUp] = useState(false);
  const replayQuery = useGetReplay(fileName, !gaveUp);
  const radarsQuery = useGetRadars();
  const replay = replayQuery.data?.status === "ready" ? replayQuery.data.replay : null;
  const radar = useMemo(() => (replay && radarsQuery.data ? radarsQuery.data[replay.demo.map] ?? null : null), [replay, radarsQuery.data]);
  const navMeshIndex = useGetNavMeshIndex();
  const navMeshEntry = replay && navMeshIndex.data ? navMeshIndex.data[replay.demo.map] : undefined;
  const navMeshQuery = useGetNavMesh(navMeshEntry);
  const navMeshLoading = navMeshIndex.isLoading || (navMeshEntry !== undefined && navMeshQuery.isLoading);
  const [radarImage, setRadarImage] = useState<HTMLImageElement | null>(null);
  const [radarImageDone, setRadarImageDone] = useState(false);
  // After Try again the error stays on the query until an answer comes: show the spinner meanwhile
  const showError = replayQuery.isError && !replayQuery.isFetching;
  const building = !showError && replayQuery.data?.status === "building";

  // Counted from the first "preparing" answer, and again from a retry
  useEffect(() => {
    if (!building || gaveUp) return;
    const timer = window.setTimeout(() => setGaveUp(true), GIVE_UP_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [building, gaveUp]);

  useEffect(() => {
    setRadarImage(null);
    setRadarImageDone(false);
    if (!radar) {
      setRadarImageDone(true);
      return;
    }
    let current = true;
    const image = new Image();
    image.onload = () => {
      if (!current) return;
      setRadarImage(image);
      setRadarImageDone(true);
    };
    // Without its picture the radar is useless: the walked area takes its place
    image.onerror = () => current && setRadarImageDone(true);
    image.src = `${RADARS_BASE_PATH}/${radar.image}`;
    return () => {
      current = false;
    };
  }, [radar]);

  const state: ReplayPageState = useMemo(() => {
    if (showError) return errorState(replayQuery.error);
    if (building && gaveUp) return "failed";
    if (building) return "building";
    if (!replay || radarsQuery.isLoading || !radarImageDone || navMeshLoading) return "loading";
    return "ready";
  }, [showError, replayQuery.error, building, gaveUp, replay, radarsQuery.isLoading, radarImageDone, navMeshLoading]);

  return {
    state,
    replay,
    radar: radar && radarImage ? radar : null,
    radarImage,
    navMesh: navMeshQuery.data ?? null,
    retry: () => {
      setGaveUp(false);
      replayQuery.refetch();
    },
  };
};

function errorState(error: ReplayError | null): ReplayPageState {
  switch (error?.errorCode) {
    case NOT_FOUND:
    case INVALID_NAME:
      return "notFound";
    case NOT_CS2:
      return "notCs2";
    case BUILD_FAILED:
    case UNKNOWN_FORMAT:
      return "buildFailed";
    case REPLAY_FORMAT_UNKNOWN:
      return "outdated";
    default:
      return error?.httpStatus === 404 || error?.httpStatus === 400 ? "notFound" : "failed";
  }
}
