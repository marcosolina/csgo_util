import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { createProvider } from "../../../lib/providers";
import { putRowBack, screenPlaceOf, usePersonMoved } from "../../../lib/scroll";
import { IPageMemory, IPageView, ITableMemory, ITableView } from "./interfaces";
import { pageViewOf, rowAddress } from "./pageView";

const pageMemory = createProvider<IPageMemory>("PageMemory");

/** For what is also used on pages that keep nothing: the tables' links, the Watch buttons */
export const useOptionalPageMemory = pageMemory.useOptional;

/** The attribute that carries a row's address */
export const ROW_ATTRIBUTE = "data-row-key";

const scrollBoxOf = (row: Element) => row.closest(".MuiTableContainer-root");

/**
 * Around a page's tables: keeps how they were left (IX-073). Leaving by a Watch button or a table's link writes every
 * table's view and the used row's place on the screen into the page's own history entry; the browser gives it back
 * with that entry (back, forward, a reload), so a new visit or a shared link starts fresh. The used row then stays
 * where it was while the tables fill in, until the person moves.
 *
 * Give each route's PageMemory its own `key`: React Router keeps a component that two routes have at the same place.
 */
export const PageMemory: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  // Read once: leaving the page writes the entry again
  const [kept] = useState<IPageView | null>(() => pageViewOf(state));
  const place = kept?.place ?? null;
  const personMoved = usePersonMoved(place !== null);
  const views = useRef(new Map<string, () => ITableView>());
  const content = useRef<HTMLDivElement>(null);

  const register = useCallback((table: string, view: () => ITableView) => {
    views.current.set(table, view);
    return () => {
      views.current.delete(table);
    };
  }, []);

  const remember = useCallback(
    (used: Element) => {
      const row = used.closest(`[${ROW_ATTRIBUTE}]`);
      const tables: IPageView["tables"] = {};
      views.current.forEach((view, table) => {
        tables[table] = view();
      });
      const left: IPageView = {
        tables,
        place: row && { row: row.getAttribute(ROW_ATTRIBUTE) ?? "", ...screenPlaceOf(row), left: scrollBoxOf(row)?.scrollLeft ?? 0 },
      };
      navigate({ pathname, search, hash }, { replace: true, state: left });
    },
    [navigate, pathname, search, hash]
  );

  const isHeld = useCallback(() => place !== null && !personMoved.current, [place, personMoved]);

  const settle = useCallback(() => {
    if (!place || personMoved.current) return;
    const rows = Array.from(content.current?.querySelectorAll(`[${ROW_ATTRIBUTE}]`) ?? []);
    const row = rows.find((candidate) => candidate.getAttribute(ROW_ATTRIBUTE) === place.row);
    if (!row) return;
    const box = scrollBoxOf(row);
    if (box) box.scrollLeft = place.left;
    putRowBack(row, place);
  }, [place, personMoved]);

  // The tables above the row fill in on their own time and push it down: put it back before the browser paints. The
  // content's own box is watched, since the page's body is always as tall as the window (index.css).
  useEffect(() => {
    if (!place || !content.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(settle);
    observer.observe(content.current);
    return () => observer.disconnect();
  }, [place, settle]);

  const memory = useMemo<IPageMemory>(() => ({ kept, register, remember, isHeld, settle }), [kept, register, remember, isHeld, settle]);

  return (
    <pageMemory.Provider value={memory}>
      <div ref={content}>{children}</div>
    </pageMemory.Provider>
  );
};

/** One table's side of the page's memory, to give to `IxigoTable`; the table must be inside a `PageMemory` */
export const useTableMemory = (name: string): ITableMemory => {
  const { kept, register, isHeld, settle } = pageMemory.useStrict();
  return useMemo(
    () => ({
      name,
      view: kept?.tables[name],
      usedRow: kept?.place?.row.startsWith(rowAddress(name, "")) ? kept.place.row : null,
      register: (view) => register(name, view),
      isHeld,
      settle,
    }),
    [name, kept, register, isHeld, settle]
  );
};
