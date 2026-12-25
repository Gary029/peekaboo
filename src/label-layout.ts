export type LabelBox = { left: number; right: number; top: number; bottom: number };

/** Keep earlier labels when their screen-space boxes overlap. */
export function visibleLabels(boxes: LabelBox[]): boolean[] {
  const kept: LabelBox[] = [];
  return boxes.map((box) => {
    if (kept.some((other) => box.left < other.right && other.left < box.right && box.top < other.bottom && other.top < box.bottom)) return false;
    kept.push(box);
    return true;
  });
}