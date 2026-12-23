/**
 * When the browser's graphics process ends (a driver's fault, a phone short of memory), every canvas loses what was drawn
 * on it, also the small pictures the page keeps to draw from: the map's without its edge, the weapons, the outlines, the
 * textures of the fires. The page is told by a canvas on the screen (`contextrestored`, ReplayCanvas.tsx): whoever keeps
 * such pictures for all replays forgets them here, and makes them again when they are next asked for.
 */
const keepers: (() => void)[] = [];

/** Has pictures kept on canvases forgotten when they are lost */
export const forgetWhenLost = (forget: () => void) => {
  keepers.push(forget);
};

export const canvasesAreLost = () => keepers.forEach((forget) => forget());
