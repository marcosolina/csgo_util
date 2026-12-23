/** A name to place: the middle of its foot on the canvas, where it would like to be, and its size */
export interface IPlacedLabel {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The room between two names, in CSS pixels */
const GAP = 3;

/** Moves each foot, in that order, past those already placed that it would cover: up, or down */
const placeAll = (labels: IPlacedLabel[], feet: number[], isUp: boolean): number[] => {
  const out = feet.slice();
  const order = labels.map((_, i) => i).sort((a, b) => (isUp ? feet[b] - feet[a] : feet[a] - feet[b]) || labels[a].x - labels[b].x);
  const placed: number[] = [];
  for (const i of order) {
    const { x, width, height } = labels[i];
    // Only those beside it matter, from the first on its way: past one, it can meet only those farther on
    const beside = placed.filter((j) => Math.abs(labels[j].x - x) < (labels[j].width + width) / 2 + GAP);
    beside.sort((a, b) => (isUp ? out[b] - out[a] : out[a] - out[b]));
    for (const j of beside) {
      const isApart = out[i] - height >= out[j] + GAP || out[i] <= out[j] - labels[j].height - GAP;
      if (!isApart) out[i] = isUp ? out[j] - labels[j].height - GAP : out[j] + height + GAP;
    }
    placed.push(i);
  }
  return out;
};

/**
 * How far up each name goes so that none lies over another: the lowest on the canvas, the nearest player's, keeps its
 * place, and the others go up past those they would cover. Where they would leave the canvas (its top is at 0), a crowd
 * at the map's far edge, they come down again together: some then go less than 0 up, over their players.
 */
export const pushedUp = (labels: IPlacedLabel[]): number[] => {
  let feet = placeAll(labels, labels.map((label) => label.y), true);
  if (labels.some(({ height }, i) => feet[i] < height)) {
    feet = placeAll(labels, feet.map((foot, i) => Math.max(foot, labels[i].height)), false);
  }
  return labels.map((label, i) => label.y - feet[i]);
};
