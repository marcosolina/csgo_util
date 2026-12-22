/** Where a row was on the screen as its page was left */
export interface IScreenPlace {
  /** Its distance from the top of the window, in CSS pixels */
  top: number;
  /** The window's height then, in CSS pixels: a phone may be turned before the person comes back */
  windowHeight: number;
}

export const screenPlaceOf = (row: Element): IScreenPlace => ({ top: row.getBoundingClientRect().top, windowHeight: window.innerHeight });

/**
 * Scrolls the page so that a row is where it was on the screen when the page was left, cut by the window's edge if it
 * was. In a window now shorter (a phone turned meanwhile) that place may be below it: then the row is whole at the
 * lower edge. Measured from where the row is, so doing it again is harmless.
 */
export const putRowBack = (row: Element, left: IScreenPlace): void => {
  const now = row.getBoundingClientRect();
  const isShorter = window.innerHeight < left.windowHeight;
  window.scrollBy(0, now.top - (isShorter ? Math.min(left.top, window.innerHeight - now.height) : left.top));
};
