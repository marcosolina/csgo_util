/**
 * The columns a table keeps pinned on a phone: pinning three columns (a name, the matches, a rating)
 * fills a phone's width and leaves the others no room to scroll. The first pinned column stays, and
 * the one after it too when the first is only a picture (a weapon's image beside its name).
 */
export const phonePinnedColumns = (left: string[] | undefined): string[] => {
  if (!left || left.length === 0) return [];
  return left[0].endsWith("_img") ? left.slice(0, 2) : left.slice(0, 1);
};
