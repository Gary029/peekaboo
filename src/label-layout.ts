// Keeps labels on the map from covering each other.
export type LabelBox = { left: number; right: number; top: number; bottom: number };

/** Keep earlier labels when their screen-space boxes overlap. */
export function visibleLabels(boxes: LabelBox[]): boolean[] {
  const kept: LabelBox[] = [];
  return boxes.map((box) => {
    if (kept.some((other) => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top
      < box.bottom)) return false;
    kept.push(box);
    return true;
  });
}

export const covers = (a: LabelBox, b: LabelBox) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top
  < a.bottom;

/** Moves a label up (1) or down (-1), half a line at a time, until it covers no other. Gives the lines moved, or null when there is no room. */
export function freeLine(box: LabelBox, taken: LabelBox[], way: 1 | -1, tries = 5): number | null {
  const high = box.bottom - box.top;
  for (let n = 0; n < tries; n++) {
    const d = (n * way * high) / 2;
    if (!taken.some((t) => covers({ ...box, top: box.top + d, bottom: box.bottom + d }, t))) return (n * way) / 2;
  }
  return null;
}
