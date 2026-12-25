import { useEffect, useMemo, useState } from "react";
import { useGetReplay } from "../../services/dem-manager";
import { useGetRadars } from "../../services/radars";
import { useFloorPictures } from "./floors/useFloorPictures";
import { useGetNavMesh, useGetNavMeshIndex } from "./floor/useNavMesh";
import { IUseReplayContentResult, ReplayPageState } from "./interfaces";
import { chooseMap, realMapName } from "./mapEntry";
import { MAP_WAIT_MS, replayPageState } from "./pageState";
import { useRadarPicture } from "./useRadarPicture";

/** dem-manager stops a build after 2 minutes: past this, waiting longer will not help */
const GIVE_UP_AFTER_MS = 3 * 60 * 1000;

/**
 * Everything the replay page needs: the replay (asking again while dem-manager builds it), the map's
 * radar when the UI has one, and its picture loaded (with those of its other floors, when it has several), and the map's navigation mesh when the UI has one
 * (without it, or with a broken file, smokes and fires are drawn as discs). Both are taken for the demo's
 * Workshop item when the UI has that item's own entry (ADR-006); a radar the players' positions fall
 * outside of is not this game's map, and neither it nor its mesh is used (the walked area and discs).
 * The page waits for the map at most 10 seconds after the replay: then the replay starts on what has
 * loaded, and a radar that comes later takes the walked area's place. The mesh has its own limits
 * (NAVMESH_TIMEOUT_MS): 10 seconds for its answer to start, then 10 more for its body; one that comes within
 * them replaces the discs, a later one never does.
 */
export const useReplayContent = (fileName: string | undefined): IUseReplayContentResult => {
  const [gaveUp, setGaveUp] = useState(false);
  const replayQuery = useGetReplay(fileName, !gaveUp);
  const radarsQuery = useGetRadars();
  const replay = replayQuery.data?.status === "ready" ? replayQuery.data.replay : null;
  const navMeshIndex = useGetNavMeshIndex();
  const { radar, radarKey, radarMismatch, navMeshEntry } = useMemo(
    () => chooseMap(replay, radarsQuery.data, radarsQuery.isLoading, navMeshIndex.data),
    [replay, radarsQuery.data, radarsQuery.isLoading, navMeshIndex.data]
  );
  const navMeshQuery = useGetNavMesh(navMeshEntry);
  const navMeshLoading = navMeshIndex.isLoading || (navMeshEntry !== undefined && navMeshQuery.isLoading);
  const { image: radarImage, done: radarImageDone } = useRadarPicture(radar);
  const { floors, pictures: floorPictures, done: floorsDone } = useFloorPictures(radar);
  // After Try again the error stays on the query until an answer comes: show the spinner meanwhile
  const showError = replayQuery.isError && !replayQuery.isFetching;
  const building = !showError && replayQuery.data?.status === "building";

  // Counted from the replay's arrival: a radar picture or a mesh that hangs does not hold the replay back
  const [mapWaitOver, setMapWaitOver] = useState(false);
  useEffect(() => {
    setMapWaitOver(false);
    if (!replay) return;
    const timer = window.setTimeout(() => setMapWaitOver(true), MAP_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [replay]);
  const mapReady = !radarsQuery.isLoading && radarImageDone && floorsDone && !navMeshLoading;

  // Counted from the first "preparing" answer, and again from a retry
  useEffect(() => {
    if (!building || gaveUp) return;
    const timer = window.setTimeout(() => setGaveUp(true), GIVE_UP_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [building, gaveUp]);

  const state: ReplayPageState = replayPageState({
    showError,
    error: replayQuery.error,
    building,
    gaveUp,
    replayReady: replay !== null,
    mapReady,
    mapWaitOver,
  });

  const radarShown = radar !== null && radarImage !== null;
  return {
    state,
    replay,
    radar: radarShown ? radar : null,
    radarKey: radarShown ? radarKey : null,
    radarImage,
    floors,
    floorPictures: radarShown ? floorPictures : null,
    radarMismatch,
    radarLoading: radarsQuery.isLoading || (radar !== null && !radarImageDone),
    navMesh: navMeshQuery.data ?? null,
    navMeshLoading,
    realMapName: realMapName(replay?.demo, navMeshEntry),
    retry: () => {
      setGaveUp(false);
      replayQuery.refetch();
    },
  };
};
